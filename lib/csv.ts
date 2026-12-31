import type {
  ColumnRole,
  DataHealth,
  DatasetType,
  ParsedCSV,
  RawRecord,
  Sentiment,
} from "./types";
import { analyzeSentiment, extractKeywords } from "./sentiment";
import { categorizeReview, GENERAL_TOPIC } from "./topics";

/* ------------------------------------------------------------------ */
/* CSV parsing                                                         */
/* ------------------------------------------------------------------ */

/** Minimal, dependency-free CSV parser that honours quotes and newlines. */
export function parseCSV(text: string): ParsedCSV {
  const rows: string[][] = [];
  let field = "";
  let row: string[] = [];
  let inQuotes = false;
  const src = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");

  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n") {
      row.push(field);
      field = "";
      rows.push(row);
      row = [];
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  const cleaned = rows.filter((r) => r.some((c) => c.trim() !== ""));
  if (cleaned.length === 0) return { headers: [], rows: [] };

  const headers = cleaned[0].map((h, idx) => h.trim() || `Column ${idx + 1}`);
  const body = cleaned.slice(1);
  const width = headers.length;
  const normalized = body.map((r) => {
    const out = r.slice(0, width);
    while (out.length < width) out.push("");
    return out;
  });
  return { headers, rows: normalized };
}

export function parseCSVFile(file: File): Promise<ParsedCSV> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(parseCSV(String(reader.result || "")));
    reader.onerror = () => reject(new Error("Could not read the file."));
    reader.readAsText(file);
  });
}

/* ------------------------------------------------------------------ */
/* Column detection + mapping                                          */
/* ------------------------------------------------------------------ */

const ROLE_PATTERNS: Array<{ role: ColumnRole; pattern: RegExp }> = [
  { role: "date", pattern: /(date|day|time|timestamp|created|posted)/i },
  { role: "value", pattern: /(rating|score|amount|price|cost|spend|value|star|revenue|total)/i },
  { role: "platform", pattern: /(platform|source|channel|store|method|medium|via|outlet)/i },
  { role: "category", pattern: /(category|cat|type|tag|segment|department|group|bucket)/i },
  { role: "text", pattern: /(text|review|comment|feedback|note|body|message|description|content|title)/i },
];

export function detectColumnRoles(headers: string[], rows: string[][]): ColumnRole[] {
  const roles: ColumnRole[] = headers.map((header, idx) => {
    for (const { role, pattern } of ROLE_PATTERNS) {
      if (pattern.test(header)) return role;
    }
    // Heuristic: a column whose values are mostly numeric becomes the value column.
    const sample = rows.slice(0, 40).map((r) => r[idx] ?? "");
    const numeric = sample.filter((v) => v.trim() !== "" && !Number.isNaN(Number(v))).length;
    if (sample.length > 0 && numeric / sample.length > 0.8) return "value";
    // Heuristic: a long free-text column becomes the text column.
    const avgLen = sample.reduce((s, v) => s + v.length, 0) / Math.max(sample.length, 1);
    if (avgLen > 35) return "text";
    return "ignore";
  });

  // Guarantee at least one text and one value column when possible.
  if (!roles.includes("text")) {
    let best = -1;
    let bestLen = 0;
    headers.forEach((_, idx) => {
      if (roles[idx] !== "ignore") return;
      const avg = rows.slice(0, 40).reduce((s, r) => s + (r[idx]?.length || 0), 0) / 40;
      if (avg > bestLen) {
        bestLen = avg;
        best = idx;
      }
    });
    if (best >= 0) roles[best] = "text";
  }
  if (!roles.includes("value")) {
    const idx = roles.findIndex((r) => r === "ignore");
    if (idx >= 0) roles[idx] = "value";
  }
  return roles;
}

/** Whitespace-normalised join of every cell in a row, used for exact-duplicate checks. */
function rowKeyOf(cells: string[]): string {
  return cells.map((c) => c.trim().replace(/\s+/g, " ")).join("\u001f");
}

export function mapRows(
  parsed: ParsedCSV,
  roles: ColumnRole[]
): RawRecord[] {
  const idx = (role: ColumnRole) => roles.indexOf(role);
  const textIdx = idx("text");
  const valueIdx = idx("value");
  const dateIdx = idx("date");
  const platformIdx = idx("platform");
  const categoryIdx = idx("category");

  return parsed.rows.map((r) => {
    const rawValue = valueIdx >= 0 ? (r[valueIdx] ?? "").trim() : "";
    const value = rawValue === "" ? null : Number(rawValue.replace(/[₹$,]/g, ""));
    const rawDate = dateIdx >= 0 ? (r[dateIdx] ?? "").trim() : "";
    return {
      date: normalizeDate(rawDate),
      rawDate,
      value: value !== null && Number.isNaN(value) ? null : value,
      platform: platformIdx >= 0 ? (r[platformIdx] ?? "").trim() : "",
      // Left empty when no Category column is mapped. cleanRecords assigns a topic.
      category: categoryIdx >= 0 ? (r[categoryIdx] ?? "").trim() : "",
      text: textIdx >= 0 ? (r[textIdx] ?? "").trim() : "",
      rowKey: rowKeyOf(r),
    };
  });
}

const pad2 = (n: number) => String(n).padStart(2, "0");

function isRealDate(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1) return false;
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return day <= lastDay;
}

/**
 * Normalises a date cell to ISO `YYYY-MM-DD`. Accepts ISO, day-first
 * `DD-MM-YYYY` / `DD/MM/YYYY`, two-digit years, and an optional trailing time
 * (`15-10-2026 04:55`, `15/10/2026 4:55:12 PM`). Returns null when the value
 * cannot be read as a real calendar date.
 */
export function normalizeDate(input: string): string | null {
  const raw = input.trim();
  if (!raw) return null;

  // Drop a trailing time: "15-10-2026 04:55", "2026-10-15T04:55:00Z", "15/10/2026 4:55:12 PM".
  const datePart = raw
    .replace(
      /[T\s]+\d{1,2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:\s*[ap]\.?m\.?)?(?:\s*(?:z|[+-]\d{2}:?\d{2}))?$/i,
      ""
    )
    .trim();

  // YYYY-MM-DD or YYYY/MM/DD
  const iso = datePart.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (iso) {
    const year = Number(iso[1]);
    const month = Number(iso[2]);
    const day = Number(iso[3]);
    return isRealDate(year, month, day) ? `${year}-${pad2(month)}-${pad2(day)}` : null;
  }

  // DD-MM-YYYY or DD/MM/YYYY, day first. If the first part cannot be a day
  // but the second can be (10/15/2026), read it as MM/DD/YYYY instead.
  const dmy = datePart.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})$/);
  if (dmy) {
    let day = Number(dmy[1]);
    let month = Number(dmy[2]);
    const year = dmy[3].length === 2 ? 2000 + Number(dmy[3]) : Number(dmy[3]);
    if (month > 12 && day <= 12) [day, month] = [month, day];
    return isRealDate(year, month, day) ? `${year}-${pad2(month)}-${pad2(day)}` : null;
  }

  // Named months and other formats. Use local calendar parts, because
  // toISOString would shift an IST midnight back to the previous UTC day.
  const parsed = new Date(raw);
  if (!Number.isNaN(parsed.getTime())) {
    return `${parsed.getFullYear()}-${pad2(parsed.getMonth() + 1)}-${pad2(parsed.getDate())}`;
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Data health audit                                                   */
/* ------------------------------------------------------------------ */

const collapse = (s: string) => s.replace(/\s+/g, " ").trim();

/** Truly broken whitespace: tabs, non-breaking or zero-width characters, or runs of 3+ spaces. */
const BROKEN_WHITESPACE = /[\t\u00a0\u200b-\u200d\ufeff]|[ ]{3,}/;

export function hasBrokenWhitespace(text: string): boolean {
  return BROKEN_WHITESPACE.test(text);
}

/** ALL-CAPS shouting: at least 6 letters, more than 85% of them uppercase. */
export function isAllCapsShouting(text: string): boolean {
  const letters = text.replace(/[^a-zA-Z]/g, "");
  if (letters.length < 6) return false;
  const upper = letters.replace(/[^A-Z]/g, "").length;
  return upper / letters.length > 0.85;
}

/**
 * Exact-duplicate key. Two rows are duplicates only when every CSV cell matches,
 * including the original timestamp. Different customers who leave the same short
 * review on the same day therefore stay separate.
 */
function dedupeKey(r: RawRecord): string {
  if (r.rowKey !== undefined) return r.rowKey;
  // Records without a source row (for example generated samples) use every field they have.
  return [r.rawDate ?? r.date ?? "", r.value ?? "", collapse(r.text), r.platform, r.category].join("\u001f");
}

export function auditHealth(raw: RawRecord[]): DataHealth {
  let duplicates = 0;
  let missingValues = 0;
  let blankText = 0;
  let messyWhitespace = 0;
  let messyCasing = 0;
  let affectedRows = 0;
  const seen = new Set<string>();

  for (const r of raw) {
    const text = r.text.trim();
    const key = dedupeKey(r);
    const isDuplicate = seen.has(key);
    seen.add(key);

    const missing = r.value === null;
    const blank = text === "";
    const whitespace = !blank && hasBrokenWhitespace(text);
    const shouting = !blank && isAllCapsShouting(text);

    if (isDuplicate) duplicates++;
    if (missing) missingValues++;
    if (blank) blankText++;
    if (whitespace) messyWhitespace++;
    if (shouting) messyCasing++;

    // Casing is a minor warning and is not part of the score.
    if (isDuplicate || missing || blank || whitespace) affectedRows++;
  }

  const totalRows = raw.length;
  const score =
    totalRows === 0
      ? 100
      : Math.max(0, Math.round(((totalRows - affectedRows) / totalRows) * 100));

  const plural = (n: number) => (n > 1 ? "s" : "");
  const issues: string[] = [];
  if (duplicates) issues.push(`${duplicates} exact duplicate row${plural(duplicates)} (identical in every column)`);
  if (missingValues) issues.push(`${missingValues} row${plural(missingValues)} missing a rating/amount value`);
  if (blankText) issues.push(`${blankText} row${plural(blankText)} with blank text`);
  if (messyWhitespace) issues.push(`${messyWhitespace} row${plural(messyWhitespace)} with broken whitespace (tabs or 3+ spaces)`);
  if (messyCasing) issues.push(`${messyCasing} row${plural(messyCasing)} in ALL CAPS (minor warning, not scored)`);
  if (issues.length === 0) issues.push("No issues detected — this dataset looks clean.");

  return {
    score,
    totalRows,
    affectedRows,
    duplicates,
    missingValues,
    blankText,
    messyWhitespace,
    messyCasing,
    issues,
  };
}

/* ------------------------------------------------------------------ */
/* Cleaning + enrichment                                               */
/* ------------------------------------------------------------------ */

export interface CleanRecord extends RawRecord {
  sentiment: Sentiment;
  keywords: string[];
  is_cleaned: boolean;
}

function normalizeText(text: string): string {
  let t = collapse(text);
  if (!t) return t;
  t = t.replace(/\s+([,.!?;:])/g, "$1");
  // Sentence-case the first alphabetic character.
  const firstLetter = t.search(/[a-zA-Z]/);
  if (firstLetter >= 0) {
    t = t.slice(0, firstLetter) + t[firstLetter].toUpperCase() + t.slice(firstLetter + 1);
  }
  return t;
}

/** Star rating → sentiment, used when the lexicon finds no signal in a review. */
function sentimentFromRating(rating: number): Sentiment {
  if (rating >= 4) return "positive";
  if (rating <= 2) return "negative";
  return "neutral";
}

/**
 * Cleans and enriches raw rows. For `reviews` datasets:
 * - Rows with no Category column are assigned a topic by keyword rules.
 * - A review with a zero lexicon score takes its sentiment from the star rating.
 */
export function cleanRecords(
  raw: RawRecord[],
  datasetType: DatasetType = "reviews"
): {
  records: CleanRecord[];
  health: DataHealth;
} {
  const health = auditHealth(raw);
  const seen = new Set<string>();
  const records: CleanRecord[] = [];
  const isReviews = datasetType === "reviews";

  for (const r of raw) {
    const text = normalizeText(r.text);
    const platform = collapse(r.platform) || "Unknown";
    const value = r.value;

    // Drop unusable rows: blank text or a missing numeric value.
    if (!text || value === null) continue;

    const key = dedupeKey(r);
    if (seen.has(key)) continue;
    seen.add(key);

    const lexicon = analyzeSentiment(text);
    const sentiment: Sentiment =
      isReviews && lexicon.score === 0 ? sentimentFromRating(value) : lexicon.sentiment;

    const category =
      collapse(r.category) || (isReviews ? categorizeReview(text) : GENERAL_TOPIC);

    records.push({
      date: r.date,
      value,
      platform,
      category,
      text,
      sentiment,
      keywords: extractKeywords(text),
      is_cleaned: true,
    });
  }

  return { records, health };
}

/** Convert cleaned records into DB-ready analysis_rows payloads. */
export function toRowPayload(
  analysisId: string,
  records: CleanRecord[]
): Array<Record<string, unknown>> {
  return records.map((r) => ({
    analysis_id: analysisId,
    record_date: r.date,
    rating_or_amount: r.value,
    platform_or_method: r.platform,
    category: r.category,
    body_text: r.text,
    sentiment: r.sentiment,
    keywords: r.keywords,
    is_cleaned: r.is_cleaned,
  }));
}

export function toCSV(rows: CleanRecord[]): string {
  const escape = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const header = ["Date", "Rating/Amount", "Platform/Method", "Category", "Sentiment", "Keywords", "Text"];
  const lines = rows.map((r) =>
    [
      r.date ?? "",
      r.value === null ? "" : String(r.value),
      escape(r.platform),
      escape(r.category),
      r.sentiment,
      escape(r.keywords.join(", ")),
      escape(r.text),
    ].join(",")
  );
  return [header.join(","), ...lines].join("\n");
}
