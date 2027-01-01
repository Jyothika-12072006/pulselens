import type {
  AnalysisRow,
  CategoryCount,
  KeywordMention,
  RatingBucket,
  Sentiment,
  SentimentBreakdown,
  TimePoint,
} from "./types";
import { extractPhrases, topPhrasesBySentiment, triggerPolarity } from "./sentiment";

export interface Overview {
  totalRows: number;
  avgValue: number;
  positivePct: number;
  neutralPct: number;
  negativePct: number;
  sentiment: SentimentBreakdown;
  dateRange: { from: string | null; to: string | null };
  platforms: number;
  categories: number;
  healthScore: number;
}

export function computeOverview(
  rows: AnalysisRow[],
  healthScore?: number
): Overview {
  const total = rows.length;
  const values = rows
    .map((r) => r.rating_or_amount)
    .filter((v): v is number => v !== null && v !== undefined);
  const avgValue = values.length
    ? values.reduce((a, b) => a + b, 0) / values.length
    : 0;

  const sentiment: SentimentBreakdown = { positive: 0, neutral: 0, negative: 0 };
  for (const r of rows) sentiment[r.sentiment] = (sentiment[r.sentiment] || 0) + 1;

  const dates = rows
    .map((r) => r.record_date)
    .filter((d): d is string => Boolean(d))
    .sort();

  const platforms = new Set(rows.map((r) => r.platform_or_method).filter(Boolean));
  const categories = new Set(rows.map((r) => r.category).filter(Boolean));

  return {
    totalRows: total,
    avgValue: Math.round(avgValue * 100) / 100,
    positivePct: total ? Math.round((sentiment.positive / total) * 100) : 0,
    neutralPct: total ? Math.round((sentiment.neutral / total) * 100) : 0,
    negativePct: total ? Math.round((sentiment.negative / total) * 100) : 0,
    sentiment,
    dateRange: {
      from: dates[0] ?? null,
      to: dates[dates.length - 1] ?? null,
    },
    platforms: platforms.size,
    categories: categories.size,
    healthScore: healthScore ?? 100,
  };
}

export function buildTimeSeries(rows: AnalysisRow[]): TimePoint[] {
  const bucket = new Map<string, { count: number; sum: number; values: number[] }>();

  for (const r of rows) {
    const key = (r.record_date || "Undated").slice(0, 10);
    const entry = bucket.get(key) || { count: 0, sum: 0, values: [] };
    entry.count++;
    if (r.rating_or_amount !== null && r.rating_or_amount !== undefined) {
      entry.sum += Number(r.rating_or_amount);
      entry.values.push(Number(r.rating_or_amount));
    }
    bucket.set(key, entry);
  }

  let points = [...bucket.entries()]
    .filter(([k]) => k !== "Undated")
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, e]) => ({
      date,
      label: date,
      count: e.count,
      avg: e.values.length ? e.sum / e.values.length : 0,
    }));

  // Collapse to months when there are too many daily points.
  if (points.length > 60) {
    const monthly = new Map<string, { count: number; sum: number; values: number[] }>();
    for (const p of points) {
      const month = p.date.slice(0, 7);
      const e = monthly.get(month) || { count: 0, sum: 0, values: [] };
      e.count += p.count;
      e.sum += p.avg * p.count;
      monthly.set(month, e);
    }
    points = [...monthly.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, e]) => ({
        date: month,
        label: month,
        count: e.count,
        avg: e.count ? e.sum / e.count : 0,
      }));
  }

  const undated = bucket.get("Undated");
  if (undated) {
    points.push({
      date: "Undated",
      label: "Undated",
      count: undated.count,
      avg: undated.values.length ? undated.sum / undated.values.length : 0,
    });
  }
  return points;
}

export function buildCategoryBreakdown(rows: AnalysisRow[]): CategoryCount[] {
  const map = new Map<string, { count: number; sum: number; values: number[] }>();
  for (const r of rows) {
    const cat = r.category || "General";
    const e = map.get(cat) || { count: 0, sum: 0, values: [] };
    e.count++;
    if (r.rating_or_amount !== null && r.rating_or_amount !== undefined) {
      e.sum += Number(r.rating_or_amount);
      e.values.push(Number(r.rating_or_amount));
    }
    map.set(cat, e);
  }
  return [...map.entries()]
    .map(([category, e]) => ({
      category,
      count: e.count,
      avg: e.values.length ? e.sum / e.values.length : 0,
    }))
    .sort((a, b) => b.count - a.count);
}

export function buildRatingDistribution(rows: AnalysisRow[]): RatingBucket[] {
  const buckets = new Map<number, number>();
  for (const r of rows) {
    const v = r.rating_or_amount;
    if (v === null || v === undefined) continue;
    const rounded = Math.max(1, Math.min(5, Math.round(Number(v))));
    buckets.set(rounded, (buckets.get(rounded) || 0) + 1);
  }
  return [1, 2, 3, 4, 5].map((rating) => ({
    rating: `${rating}★`,
    count: buckets.get(rating) || 0,
  }));
}

export function buildTopPhrases(rows: AnalysisRow[], limit = 10) {
  return extractPhrases(
    rows.map((r) => r.body_text),
    limit,
    Math.max(2, Math.floor(rows.length / 25))
  );
}

export interface Insight {
  phrase: string;
  count: number;
}

export function buildStrengths(rows: AnalysisRow[]): Insight[] {
  return topPhrasesBySentiment(
    rows.map((r) => ({ body_text: r.body_text, sentiment: r.sentiment })),
    "positive",
    3
  );
}

/** Pain points come only from reviews rated 3★ or lower that read as negative, so 4–5★ praise never appears. */
export function buildPainPoints(rows: AnalysisRow[]): Insight[] {
  const pool = rows.filter(
    (r) =>
      r.rating_or_amount !== null &&
      Number(r.rating_or_amount) <= 3 &&
      r.sentiment === "negative"
  );
  return topPhrasesBySentiment(
    pool.map((r) => ({ body_text: r.body_text, sentiment: r.sentiment })),
    "negative",
    3
  );
}

/**
 * Trigger keywords: only real sentiment words, each coloured by its own polarity.
 * Generic words stored by older uploads (time, day, every, what) are dropped here.
 */
export function buildKeywordMentions(rows: AnalysisRow[], limit = 12): KeywordMention[] {
  const map = new Map<string, { count: number; sentiment: Sentiment }>();
  for (const r of rows) {
    for (const kw of r.keywords || []) {
      const sentiment = triggerPolarity(kw);
      if (!sentiment) continue;
      const e = map.get(kw) || { count: 0, sentiment };
      e.count++;
      map.set(kw, e);
    }
  }
  return [...map.entries()]
    .map(([keyword, e]) => ({ keyword, count: e.count, sentiment: e.sentiment }))
    .sort((a, b) => b.count - a.count || a.keyword.localeCompare(b.keyword))
    .slice(0, limit);
}

/** Case-insensitive phrase match used by the quote explorer + phrase filters. */
export function rowMatchesPhrase(row: AnalysisRow, phrase: string): boolean {
  if (!phrase) return true;
  return row.body_text.toLowerCase().includes(phrase.toLowerCase());
}

export function searchRows(rows: AnalysisRow[], query: string): AnalysisRow[] {
  const q = query.trim().toLowerCase();
  if (!q) return rows;
  return rows.filter(
    (r) =>
      r.body_text.toLowerCase().includes(q) ||
      r.category.toLowerCase().includes(q) ||
      r.platform_or_method.toLowerCase().includes(q) ||
      (r.keywords || []).some((k) => k.toLowerCase().includes(q))
  );
}
