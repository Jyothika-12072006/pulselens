import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  Analysis,
  AnalysisRow,
  BriefView,
  ChangeCategory,
  ChangeRequest,
  ChangeStatus,
  DatasetType,
  PublicBrief,
  QualitySummary,
  ViewerChangeRequest,
} from "./types";
import { makeShareToken } from "./format";
import { toRowPayload, type CleanRecord } from "./csv";

/**
 * Converts a Supabase/PostgREST error into a real Error that keeps the exact
 * database message, detail, and hint, so the UI can show what actually failed.
 */
export function dbError(err: unknown): Error {
  if (err instanceof Error) return err;
  const e = err as { message?: string; details?: string; hint?: string; code?: string } | null;
  const parts = [e?.message || "Unexpected database error."];
  if (e?.details) parts.push(e.details);
  if (e?.hint) parts.push(`Hint: ${e.hint}`);
  const out = new Error(parts.join(" — ")) as Error & { code?: string };
  if (e?.code) out.code = e.code;
  return out;
}

/* ------------------------------------------------------------------ */
/* Admin reads/writes (RLS: admin email + owner only)                  */
/* ------------------------------------------------------------------ */

export async function listAnalyses(sb: SupabaseClient): Promise<Analysis[]> {
  const { data, error } = await sb
    .from("analyses")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) throw dbError(error);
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
  if (error) throw dbError(error);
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
  if (error) throw dbError(error);
  return (data as AnalysisRow[]) ?? [];
}

export interface CreateAnalysisInput {
  title: string;
  company_name: string;
  dataset_type: DatasetType;
  analyst_note?: string;
  analyst_recommendations?: string[];
  access_pin?: string | null;
  require_checkin?: boolean;
  is_shared?: boolean;
  quality_summary?: QualitySummary;
  rows: CleanRecord[];
}

export async function createAnalysis(
  sb: SupabaseClient,
  input: CreateAnalysisInput
): Promise<Analysis> {
  const { data: userData, error: userError } = await sb.auth.getUser();
  if (userError) throw dbError(userError);
  const userId = userData.user?.id;
  if (!userId) {
    throw new Error("Your admin session has expired. Sign in again, then retry the save.");
  }

  const { data, error } = await sb
    .from("analyses")
    .insert({
      user_id: userId,
      title: input.title,
      company_name: input.company_name || "",
      dataset_type: input.dataset_type,
      analyst_note: input.analyst_note ?? "",
      analyst_recommendations: (input.analyst_recommendations ?? []).slice(0, 3),
      share_token: makeShareToken(),
      is_shared: input.is_shared ?? false,
      access_pin: input.access_pin ?? null,
      require_checkin: input.require_checkin ?? false,
      quality_summary: input.quality_summary ?? {},
    })
    .select()
    .single();
  if (error) throw dbError(error);
  const analysis = data as Analysis;

  if (input.rows.length > 0) {
    const payload = toRowPayload(analysis.id, input.rows);
    const { error: rowError } = await sb.from("analysis_rows").insert(payload);
    if (rowError) {
      // Don't leave an empty brief behind when its rows fail to save.
      await sb.from("analyses").delete().eq("id", analysis.id);
      throw dbError(rowError);
    }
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
      | "require_checkin"
      | "analyst_recommendations"
      | "quality_summary"
    >
  >
): Promise<void> {
  const { error } = await sb
    .from("analyses")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw dbError(error);
}

export async function deleteAnalysis(
  sb: SupabaseClient,
  id: string
): Promise<void> {
  const { error } = await sb.from("analyses").delete().eq("id", id);
  if (error) throw dbError(error);
}

/** Every viewer log entry the admin can see (newest first, capped). */
export async function listBriefViews(sb: SupabaseClient): Promise<BriefView[]> {
  const { data, error } = await sb
    .from("brief_views")
    .select("*")
    .order("viewed_at", { ascending: false })
    .limit(2000);
  if (error) throw dbError(error);
  return (data as BriefView[]) ?? [];
}

/** Viewer log for one analysis (newest first). */
export async function listBriefViewsFor(
  sb: SupabaseClient,
  analysisId: string
): Promise<BriefView[]> {
  const { data, error } = await sb
    .from("brief_views")
    .select("*")
    .eq("analysis_id", analysisId)
    .order("viewed_at", { ascending: false })
    .limit(500);
  if (error) throw dbError(error);
  return (data as BriefView[]) ?? [];
}

/** Every change request across all analyses the admin owns. */
export async function listChangeRequests(
  sb: SupabaseClient
): Promise<ChangeRequest[]> {
  const { data, error } = await sb
    .from("change_requests")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(1000);
  if (error) throw dbError(error);
  return (data as ChangeRequest[]) ?? [];
}

export async function reviewChangeRequest(
  sb: SupabaseClient,
  id: string,
  status: Exclude<ChangeStatus, "pending">,
  adminResponse: string
): Promise<void> {
  const { error } = await sb
    .from("change_requests")
    .update({
      status,
      admin_response: adminResponse.trim(),
      reviewed_at: new Date().toISOString(),
    })
    .eq("id", id);
  if (error) throw dbError(error);
}

/* ------------------------------------------------------------------ */
/* Viewer RPCs (anon-safe; validated server-side by token + PIN)        */
/* ------------------------------------------------------------------ */

export interface ViewerDetails {
  name: string;
  email: string;
  company: string;
  device: string;
}

/**
 * Passing null viewer details returns only the check-in prompt and logs nothing.
 * Passing valid details unlocks the brief and records one view.
 */
export async function fetchPublicBrief(
  sb: SupabaseClient,
  token: string,
  pin: string | null,
  viewer: ViewerDetails | null
): Promise<PublicBrief> {
  const { data, error } = await sb.rpc("get_public_brief", {
    p_token: token,
    p_pin: pin ?? null,
    p_viewer_name: viewer?.name ?? null,
    p_viewer_email: viewer?.email ?? null,
    p_viewer_company: viewer?.company ?? null,
    p_device_type: viewer?.device ?? "Desktop",
  });
  if (error) throw dbError(error);
  return (data as PublicBrief) ?? { found: false };
}

export interface SubmitChangeInput {
  token: string;
  pin: string | null;
  name: string;
  email: string;
  category: ChangeCategory;
  change: string;
}

export async function submitChangeRequest(
  sb: SupabaseClient,
  input: SubmitChangeInput
): Promise<ViewerChangeRequest> {
  const { data, error } = await sb.rpc("submit_change_request", {
    p_token: input.token,
    p_pin: input.pin ?? null,
    p_requester_name: input.name,
    p_requester_email: input.email,
    p_request_category: input.category,
    p_requested_change: input.change,
  });
  if (error) throw dbError(error);
  const result = data as { ok: boolean; request: ViewerChangeRequest };
  return result.request;
}

/** Refreshes a viewer's own request statuses without logging another view. */
export async function getViewerChangeRequests(
  sb: SupabaseClient,
  token: string,
  pin: string | null,
  email: string
): Promise<ViewerChangeRequest[]> {
  const { data, error } = await sb.rpc("get_viewer_change_requests", {
    p_token: token,
    p_pin: pin ?? null,
    p_viewer_email: email,
  });
  if (error) throw dbError(error);
  return (data as ViewerChangeRequest[]) ?? [];
}

/* ------------------------------------------------------------------ */
/* Sample data                                                         */
/* ------------------------------------------------------------------ */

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
