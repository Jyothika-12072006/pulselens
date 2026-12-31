import type { Analysis, AnalysisRow, PublicBrief } from "./types";
import { generateSampleReviews } from "./sample-data";
import { cleanRecords } from "./csv";

/**
 * Graceful local demo fallback used only when the Supabase env vars are absent.
 * It keeps the whole app explorable during builds and static previews.
 */
function buildDemo(): { analysis: Analysis; rows: AnalysisRow[] } {
  const { records } = cleanRecords(generateSampleReviews());
  const analysis: Analysis = {
    id: "demo-analysis",
    user_id: "demo-user",
    title: "Sample SaaS Company Brief (Demo)",
    company_name: "Acme SaaS",
    dataset_type: "reviews",
    analyst_note:
      "Demo mode: connect Supabase to load your real workspace. Product love and onboarding score highly; sync reliability and pricing need attention.",
    share_token: "demotoken000000000000",
    is_shared: true,
    access_pin: null,
    require_checkin: false,
    analyst_recommendations: [],
    view_count: 12,
    last_viewed_at: new Date().toISOString(),
    quality_summary: {},
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
  const rows: AnalysisRow[] = records.map((r, i) => ({
    id: `demo-row-${i}`,
    analysis_id: analysis.id,
    record_date: r.date,
    rating_or_amount: r.value,
    platform_or_method: r.platform,
    category: r.category,
    body_text: r.text,
    sentiment: r.sentiment,
    keywords: r.keywords,
    is_cleaned: r.is_cleaned,
  }));
  return { analysis, rows };
}

let cachedDemo: { analysis: Analysis; rows: AnalysisRow[] } | null = null;

export function getDemoBrief(pin?: string | null): PublicBrief {
  if (!cachedDemo) cachedDemo = buildDemo();
  const { analysis, rows } = cachedDemo;
  if (analysis.access_pin && pin !== analysis.access_pin) {
    return {
      found: true,
      requires_pin: true,
      company_name: analysis.company_name,
      title: analysis.title,
    };
  }
  return { found: true, requires_pin: false, analysis, rows };
}

export function getDemoAnalyses(): { analysis: Analysis; rows: AnalysisRow[] } {
  if (!cachedDemo) cachedDemo = buildDemo();
  return cachedDemo;
}
