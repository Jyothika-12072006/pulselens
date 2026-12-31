import type {
  ColumnRole,
  DataHealth,
  ParsedCSV,
  RawRecord,
  Sentiment,
} from "./types";
import { analyzeSentiment, extractKeywords, tokenize } from "./sentiment";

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
    return {
      date: dateIdx >= 0 ? normalizeDate(r[dateIdx] ?? "") : null,
      value: value !== null && Number.isNaN(value) ? null : value,
      platform: platformIdx >= 0 ? (r[platformIdx] ?? "").trim() : "",
      category: categoryIdx >= 0 ? (r[categoryIdx] ?? "").trim() || "General" : "General",
      text: textIdx >= 0 ? (r[textIdx] ?? "").trim() : "",
    };
  });
}

export function normalizeDate(input: string): string | null {
  const raw = input.trim();
  if (!raw) return null;
  // YYYY-MM-DD or YYYY/MM/DD
  const iso = raw.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (iso) {
    return `${iso[1]}-${iso[2].padStart(2, "0")}-${iso[3].padStart(2, "0")}`;
  }
  // DD/MM/YYYY or MM/DD/YYYY (assume DD/MM when first part > 12)
  const dmy = raw.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmy) {
    let a = Number(dmy[1]);
    let b = Number(dmy[2]);
    if (a > 12 && b <= 12) [a, b] = [b, a];
    return `${dmy[3]}-${String(b).padStart(2, "0")}-${String(a).padStart(2, "0")}`;
  }
  const d = new Date(raw);
  if (!Number.isNaN(d.getTime())) {
    return d.toISOString().slice(0, 10);
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Data health audit                                                   */
/* ------------------------------------------------------------------ */

const collapse = (s: string) => s.replace(/\s+/g, " ").trim();

function isMessyCasing(text: string): boolean {
  const letters = text.replace(/[^a-zA-Z]/g, "");
  if (letters.length < 6) return false;
  const upper = letters.replace(/[^A-Z]/g, "").length / letters.length;
  const lower = letters.replace(/[^a-z]/g, "").length / letters.length;
  return upper > 0.85 || lower > 0.98;
}

export function auditHealth(raw: RawRecord[]): DataHealth {
  let duplicates = 0;
  let missingValues = 0;
  let blankText = 0;
  let messyWhitespace = 0;
  let messyCasing = 0;
  const seen = new Set<string>();

  for (const r of raw) {
    if (r.value === null) missingValues++;
    if (!r.text) blankText++;
    if (r.text && r.text !== collapse(r.text)) messyWhitespace++;
    if (r.text && isMessyCasing(r.text)) messyCasing++;

    const key = [
      r.date ?? "",
      r.value ?? "",
      collapse(r.text).toLowerCase(),
      r.platform.toLowerCase(),
      r.category.toLowerCase(),
    ].join("|");
    if (seen.has(key)) duplicates++;
    else seen.add(key);
  }

  const total = Math.max(raw.length, 1);
  const penalty =
    duplicates * 6 +
    missingValues * 8 +
    blankText * 10 +
    messyWhitespace * 2 +
    messyCasing * 1;
  const score = Math.max(0, Math.round(100 - (penalty / total) * 100));

  const issues: string[] = [];
  if (duplicates) issues.push(`${duplicates} exact duplicate row${duplicates > 1 ? "s" : ""} detected`);
  if (missingValues) issues.push(`${missingValues} row${missingValues > 1 ? "s" : ""} missing a rating/amount value`);
  if (blankText) issues.push(`${blankText} row${blankText > 1 ? "s" : ""} with blank text`);
  if (messyWhitespace) issues.push(`${messyWhitespace} row${messyWhitespace > 1 ? "s" : ""} with messy whitespace`);
  if (messyCasing) issues.push(`${messyCasing} row${messyCasing > 1 ? "s" : ""} with inconsistent casing`);
  if (issues.length === 0) issues.push("No issues detected — this dataset looks clean.");

  return {
    score,
    totalRows: raw.length,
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

export function cleanRecords(raw: RawRecord[]): {
  records: CleanRecord[];
  health: DataHealth;
} {
  const health = auditHealth(raw);
  const seen = new Set<string>();
  const records: CleanRecord[] = [];

  for (const r of raw) {
    const text = normalizeText(r.text);
    const platform = collapse(r.platform) || "Unknown";
    const category = collapse(r.category) || "General";
    const value = r.value;

    // Drop unusable rows: blank text or a missing numeric value.
    if (!text || value === null) continue;

    const key = [r.date ?? "", value, text.toLowerCase(), platform.toLowerCase(), category.toLowerCase()].join("|");
    if (seen.has(key)) continue;
    seen.add(key);

    const result = analyzeSentiment(text);
    records.push({
      date: r.date,
      value,
      platform,
      category,
      text,
      sentiment: result.sentiment,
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

export function highlightKeywords(text: string, keywords: string[]): string {
  if (!keywords.length) return text;
  const escaped = keywords
    .filter((k) => k.length > 2)
    .map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .sort((a, b) => b.length - a.length);
  if (!escaped.length) return text;
  const re = new RegExp(`\\b(${escaped.join("|")})\\b`, "gi");
  return text.replace(re, "«$1»");
}

export function tokenizeText(text: string): string[] {
  return tokenize(text);
}
