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
  /** When true, visitors must give a name and work email before the brief opens. */
  require_checkin: boolean;
  /** Up to three numbered recommendations written by the analyst. */
  analyst_recommendations: string[];
  view_count: number;
  last_viewed_at: string | null;
  quality_summary: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export type ChangeCategory =
  | "Data Update"
  | "Filter / Scope"
  | "Note Correction"
  | "Add New Dataset";

export type ChangeStatus = "pending" | "approved" | "rejected";

/** One visitor who unlocked a brief (admin-only table). */
export interface BriefView {
  id: string;
  analysis_id: string;
  viewer_name: string;
  viewer_email: string;
  viewer_company: string;
  device_type: string;
  viewed_at: string;
}

/** A viewer's proposed change to a shared brief (admin-only table). */
export interface ChangeRequest {
  id: string;
  analysis_id: string;
  requester_name: string;
  requester_email: string;
  request_category: ChangeCategory;
  requested_change: string;
  status: ChangeStatus;
  admin_response: string;
  created_at: string;
  reviewed_at: string | null;
}

/** The subset of a change request that viewers are allowed to see. */
export type ViewerChangeRequest = Pick<
  ChangeRequest,
  "id" | "request_category" | "requested_change" | "status" | "admin_response" | "created_at" | "reviewed_at"
>;

/** Payload returned by the get_public_brief RPC. */
export interface PublicBrief {
  found: boolean;
  requires_checkin?: boolean;
  requires_pin?: boolean;
  requires_identity?: boolean;
  pin_invalid?: boolean;
  company_name?: string;
  title?: string;
  analysis?: Analysis;
  rows?: AnalysisRow[];
  change_requests?: ViewerChangeRequest[];
  viewer?: { name: string; email: string };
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
  /** The date cell exactly as it appeared in the CSV, before it was truncated to a day. */
  rawDate?: string;
  value: number | null;
  platform: string;
  /** Empty when the CSV has no mapped Category column; cleaning fills it in. */
  category: string;
  text: string;
  /** Every cell of the source row joined together. Two rows are duplicates only when this matches. */
  rowKey?: string;
}

export interface ColumnDetection {
  role: ColumnRole;
  confidence: number;
}

export interface DataHealth {
  score: number;
  totalRows: number;
  /** Rows with a duplicate, missing value, blank text, or broken whitespace (each row counted once). */
  affectedRows: number;
  duplicates: number;
  missingValues: number;
  blankText: number;
  messyWhitespace: number;
  /** ALL-CAPS rows. A minor warning that is not part of the score. */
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
