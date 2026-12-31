import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  Analysis,
  AnalysisRow,
  DatasetType,
  PublicBrief,
  QualitySummary,
} from "./types";
import { makeShareToken } from "./format";
import { toRowPayload, type CleanRecord } from "./csv";

export async function listAnalyses(sb: SupabaseClient): Promise<Analysis[]> {
  const { data, error } = await sb
    .from("analyses")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data as Analysis[]) ?? [];
}

export async function getAnalysis(
  sb: SupabaseClient,
  id: string
): Promise<Analysis> {
  const { data, error } = await sb
    .from("analyses")
    .select("*")
    .eq("id", id)
    .single();
  if (error) throw error;
  return data as Analysis;
}

export async function getAnalysisRows(
  sb: SupabaseClient,
  analysisId: string
): Promise<AnalysisRow[]> {
  const { data, error } = await sb
    .from("analysis_rows")
    .select("*")
    .eq("analysis_id", analysisId)
    .order("record_date", { ascending: true, nullsFirst: false });
  if (error) throw error;
  return (data as AnalysisRow[]) ?? [];
}

export interface CreateAnalysisInput {
  title: string;
  company_name: string;
  dataset_type: DatasetType;
  analyst_note?: string;
  access_pin?: string | null;
  is_shared?: boolean;
  quality_summary?: QualitySummary;
  rows: CleanRecord[];
}

export async function createAnalysis(
  sb: SupabaseClient,
  input: CreateAnalysisInput
): Promise<Analysis> {
  const { data, error } = await sb
    .from("analyses")
    .insert({
      title: input.title,
      company_name: input.company_name || "",
      dataset_type: input.dataset_type,
      analyst_note: input.analyst_note ?? "",
      share_token: makeShareToken(),
      is_shared: input.is_shared ?? false,
      access_pin: input.access_pin ?? null,
      quality_summary: input.quality_summary ?? {},
    })
    .select()
    .single();
  if (error) throw error;
  const analysis = data as Analysis;

  if (input.rows.length > 0) {
    const payload = toRowPayload(analysis.id, input.rows);
    const { error: rowError } = await sb.from("analysis_rows").insert(payload);
    if (rowError) throw rowError;
  }
  return analysis;
}

export async function updateAnalysis(
  sb: SupabaseClient,
  id: string,
  patch: Partial<
    Pick<
      Analysis,
      | "title"
      | "company_name"
      | "analyst_note"
      | "is_shared"
      | "access_pin"
      | "quality_summary"
    >
  >
): Promise<void> {
  const { error } = await sb
    .from("analyses")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw error;
}

export async function deleteAnalysis(
  sb: SupabaseClient,
  id: string
): Promise<void> {
  const { error } = await sb.from("analyses").delete().eq("id", id);
  if (error) throw error;
}

export async function fetchPublicBrief(
  sb: SupabaseClient,
  token: string,
  pin?: string | null
): Promise<PublicBrief> {
  const { data, error } = await sb.rpc("get_public_brief", {
    p_token: token,
    p_pin: pin ?? null,
  });
  if (error) throw error;
  return (data as PublicBrief) ?? { found: false };
}

export async function seedSampleDatasets(
  sb: SupabaseClient,
  reviews: CleanRecord[],
  expenses: CleanRecord[],
  reviewMeta: { title: string; company_name: string; analyst_note: string },
  expenseMeta: { title: string; company_name: string; analyst_note: string }
): Promise<{ review: Analysis; expense: Analysis }> {
  const review = await createAnalysis(sb, {
    title: reviewMeta.title,
    company_name: reviewMeta.company_name,
    dataset_type: "reviews",
    analyst_note: reviewMeta.analyst_note,
    rows: reviews,
  });
  const expense = await createAnalysis(sb, {
    title: expenseMeta.title,
    company_name: expenseMeta.company_name,
    dataset_type: "personal",
    analyst_note: expenseMeta.analyst_note,
    rows: expenses,
  });
  return { review, expense };
}
