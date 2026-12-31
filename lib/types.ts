export type DatasetType = "reviews" | "personal";
export type Sentiment = "positive" | "neutral" | "negative";

/** A single cleaned record belonging to an analysis. */
export interface AnalysisRow {
  id?: string;
  analysis_id?: string;
  record_date: string | null;
  rating_or_amount: number | null;
  platform_or_method: string;
  category: string;
  body_text: string;
  sentiment: Sentiment;
  keywords: string[];
  is_cleaned: boolean;
}

/** Metadata for one saved analysis. */
export interface Analysis {
  id: string;
  user_id?: string;
  title: string;
  company_name: string;
  dataset_type: DatasetType;
  analyst_note: string;
  share_token: string;
  is_shared: boolean;
  access_pin: string | null;
  view_count: number;
  last_viewed_at: string | null;
  quality_summary: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

/** Payload returned by the get_public_brief RPC. */
export interface PublicBrief {
  found: boolean;
  requires_pin?: boolean;
  company_name?: string;
  title?: string;
  analysis?: Analysis;
  rows?: AnalysisRow[];
}

export interface QualitySummary {
  healthScore: number;
  totalRows: number;
  duplicatesRemoved: number;
  missingValuesFixed: number;
  whitespaceFixed: number;
  blankRowsRemoved: number;
  cleanedRows: number;
}

export type ColumnRole =
  | "date"
  | "value"
  | "platform"
  | "category"
  | "text"
  | "ignore";

export interface ParsedCSV {
  headers: string[];
  rows: string[][];
}

export interface RawRecord {
  date: string | null;
  value: number | null;
  platform: string;
  category: string;
  text: string;
}

export interface ColumnDetection {
  role: ColumnRole;
  confidence: number;
}

export interface DataHealth {
  score: number;
  totalRows: number;
  duplicates: number;
  missingValues: number;
  blankText: number;
  messyWhitespace: number;
  messyCasing: number;
  issues: string[];
}

export interface PhraseCount {
  phrase: string;
  count: number;
  sentiment?: Sentiment;
}

export interface SentimentBreakdown {
  positive: number;
  neutral: number;
  negative: number;
}

export interface TimePoint {
  date: string;
  label: string;
  count: number;
  avg: number;
}

export interface CategoryCount {
  category: string;
  count: number;
  avg: number;
}

export interface RatingBucket {
  rating: string;
  count: number;
}

export interface KeywordMention {
  keyword: string;
  count: number;
  sentiment: Sentiment;
}
