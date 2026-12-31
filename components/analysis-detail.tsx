"use client";

import { useEffect, useState } from "react";
import {
  Check,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Clock,
  Link2,
  Loader2,
  Lock,
  RefreshCw,
  Save,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import type { Analysis, AnalysisRow } from "@/lib/types";
import { getSupabase, isSupabaseConfigured } from "@/lib/supabase";
import * as api from "@/lib/api";
import { formatDateTime, timeAgo } from "@/lib/format";
import { InsightBoard } from "./insight-board";
import { WhoViewed } from "./who-viewed";

const RECOMMENDATION_PLACEHOLDERS = [
  "1. e.g. Fix the sync failures behind most one-star reviews (owner: Engineering, by Q1)",
  "2. e.g. Add a guided setup step in the first session to lift week-one activation",
  "3. e.g. Review pricing complaints with Sales before the next plan change",
];

/** Always three editable slots, so the numbering stays stable. */
function padRecommendations(list: string[] | null | undefined): string[] {
  const out = [...(list ?? [])].slice(0, 3);
  while (out.length < 3) out.push("");
  return out;
}

export function AnalysisDetail({
  analysis,
  rows,
  loadingRows,
  onRefresh,
  onRowsRefresh,
  onDelete,
}: {
  analysis: Analysis;
  rows: AnalysisRow[];
  loadingRows: boolean;
  onRefresh: () => void;
  onRowsRefresh: () => void;
  onDelete: () => void;
}) {
  const [title, setTitle] = useState(analysis.title);
  const [company, setCompany] = useState(analysis.company_name);
  const [note, setNote] = useState(analysis.analyst_note ?? "");
  const [isShared, setIsShared] = useState(analysis.is_shared);
  const [pin, setPin] = useState(analysis.access_pin ?? "");
  const [requireCheckin, setRequireCheckin] = useState(analysis.require_checkin ?? false);
  const [recs, setRecs] = useState<string[]>(() => padRecommendations(analysis.analyst_recommendations));
  const [saving, setSaving] = useState<null | "meta" | "share">(null);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [origin, setOrigin] = useState("");

  const demo = !isSupabaseConfigured;
  const briefPath = `/brief/${analysis.share_token}`;
  const briefUrl = `${origin}${briefPath}`;
  const cleanRecs = recs.map((r) => r.trim()).filter(Boolean);
  const savedRecs = (analysis.analyst_recommendations ?? []).join("\n");
  const dirtyMeta =
    title !== analysis.title ||
    company !== analysis.company_name ||
    note !== (analysis.analyst_note ?? "") ||
    cleanRecs.join("\n") !== savedRecs;
  const pinValid = pin === "" || /^\d{4}$/.test(pin);

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  // Reset local state when a different analysis is selected or refreshed.
  useEffect(() => {
    setTitle(analysis.title);
    setCompany(analysis.company_name);
    setNote(analysis.analyst_note ?? "");
    setIsShared(analysis.is_shared);
    setPin(analysis.access_pin ?? "");
    setRequireCheckin(analysis.require_checkin ?? false);
    setRecs(padRecommendations(analysis.analyst_recommendations));
  }, [analysis]);

  async function saveMeta() {
    const sb = getSupabase();
    if (!sb) return;
    setSaving("meta");
    setError(null);
    try {
      await api.updateAnalysis(sb, analysis.id, {
        title: title.trim() || analysis.title,
        company_name: company.trim(),
        analyst_note: note.trim(),
        analyst_recommendations: cleanRecs.slice(0, 3),
      });
      setSavedAt(Date.now());
      onRefresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save details.");
    } finally {
      setSaving(null);
    }
  }

  async function saveShare(next: { is_shared?: boolean; access_pin?: string | null; require_checkin?: boolean }) {
    const sb = getSupabase();
    if (!sb) return;
    setSaving("share");
    setError(null);
    try {
      await api.updateAnalysis(sb, analysis.id, next);
      setSavedAt(Date.now());
      onRefresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update sharing settings.");
    } finally {
      setSaving(null);
    }
  }

  async function toggleShared() {
    const next = !isShared;
    setIsShared(next);
    await saveShare({ is_shared: next });
  }

  async function toggleCheckin() {
    const next = !requireCheckin;
    setRequireCheckin(next);
    await saveShare({ require_checkin: next });
  }

  async function savePin() {
    if (!pinValid) return;
    await saveShare({ access_pin: pin === "" ? null : pin });
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(briefUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("Clipboard unavailable. Copy the link manually: " + briefUrl);
    }
  }

  const health = Number((analysis.quality_summary as { healthScore?: number })?.healthScore ?? 100);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`pill ${analysis.dataset_type === "reviews" ? "bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300" : "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"}`}>
              {analysis.dataset_type === "reviews" ? "Company Brief" : "Personal Tracker"}
            </span>
            <span className="pill bg-gray-100 text-gray-600 dark:bg-slate-800 dark:text-slate-300">
              <ShieldCheck className="h-3 w-3" /> Data health {health}%
            </span>
            {isShared && (
              <span className="pill bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                <span className="h-1.5 w-1.5 animate-pulse-dot rounded-full bg-emerald-500" /> Live link
              </span>
            )}
          </div>
          <h1 className="mt-2 truncate text-2xl font-semibold tracking-tight text-gray-900 sm:text-3xl dark:text-white">
            {analysis.title}
          </h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-slate-400">
            {analysis.company_name || "Personal"} · Created {formatDateTime(analysis.created_at)} · {rows.length} records
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button onClick={onRowsRefresh} className="btn-secondary" disabled={loadingRows}>
            {loadingRows ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
            Refresh
          </button>
          {confirmDelete ? (
            <>
              <button onClick={onDelete} className="btn-danger">
                <Trash2 className="h-4 w-4" /> Confirm delete
              </button>
              <button onClick={() => setConfirmDelete(false)} className="btn-ghost">
                Cancel
              </button>
            </>
          ) : (
            <button onClick={() => setConfirmDelete(true)} className="btn-danger" disabled={demo}>
              <Trash2 className="h-4 w-4" /> Delete
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Share & engagement */}
      <section className="card overflow-hidden">
        <div className="flex items-center justify-between border-b border-gray-200 px-5 py-4 dark:border-slate-800">
          <div>
            <h2 className="text-sm font-semibold text-gray-900 dark:text-white">Share &amp; Engagement</h2>
            <p className="text-xs text-gray-500 dark:text-slate-400">Control who can open the executive brief and track how often it is viewed.</p>
          </div>
          {savedAt && (
            <span className="flex items-center gap-1 text-xs text-emerald-600 dark:text-emerald-400">
              <Check className="h-3.5 w-3.5" /> Saved
            </span>
          )}
        </div>

        <div className="grid gap-6 p-5 lg:grid-cols-3">
          {/* Engagement */}
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-gray-50 p-3.5 dark:bg-slate-800/60">
                <div className="text-[11px] font-medium uppercase tracking-wide text-gray-500 dark:text-slate-400">Views</div>
                <div className="mt-1 text-2xl font-semibold tabular-nums text-gray-900 dark:text-white">
                  {analysis.view_count}
                </div>
              </div>
              <div className="rounded-xl bg-gray-50 p-3.5 dark:bg-slate-800/60">
                <div className="text-[11px] font-medium uppercase tracking-wide text-gray-500 dark:text-slate-400">Last opened</div>
                <div className="mt-1 flex items-center gap-1.5 text-sm font-medium text-gray-900 dark:text-white">
                  <Clock className="h-3.5 w-3.5 text-gray-400" />
                  {analysis.last_viewed_at ? timeAgo(analysis.last_viewed_at) : "Not opened yet"}
                </div>
              </div>
            </div>
            <span className="pill bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300">
              <Eye className="h-3 w-3" /> Views: {analysis.view_count}
            </span>
            <p className="text-xs leading-relaxed text-gray-500 dark:text-slate-400">
              Every open counts as a view and updates “last opened”. Counts refresh when you press Refresh.
            </p>
          </div>

          {/* Link controls */}
          <div className="space-y-4">
            <div className="flex items-center justify-between rounded-xl border border-gray-200 px-4 py-3 dark:border-slate-800">
              <div>
                <div className="text-sm font-medium text-gray-900 dark:text-white">Public private link</div>
                <div className="text-xs text-gray-500 dark:text-slate-400">{isShared ? "Anyone with the link can view" : "Link is disabled"}</div>
              </div>
              <button
                role="switch"
                aria-checked={isShared}
                disabled={demo || saving === "share"}
                onClick={toggleShared}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition disabled:opacity-50 ${isShared ? "bg-brand-600" : "bg-gray-300 dark:bg-slate-700"}`}
              >
                <span className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${isShared ? "translate-x-5" : "translate-x-0.5"}`} />
              </button>
            </div>

            <div className="flex items-center justify-between rounded-xl border border-gray-200 px-4 py-3 dark:border-slate-800">
              <div className="pr-3">
                <div className="text-sm font-medium text-gray-900 dark:text-white">Require visitor check-in</div>
                <div className="text-xs text-gray-500 dark:text-slate-400">
                  {requireCheckin ? "Visitors give a name and work email before opening." : "Off: the brief opens in one click."}
                </div>
              </div>
              <button
                role="switch"
                aria-checked={requireCheckin}
                disabled={demo || saving === "share"}
                onClick={toggleCheckin}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition disabled:opacity-50 ${requireCheckin ? "bg-brand-600" : "bg-gray-300 dark:bg-slate-700"}`}
              >
                <span className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${requireCheckin ? "translate-x-5" : "translate-x-0.5"}`} />
              </button>
            </div>

            <div>
              <label className="label" htmlFor="pin">Access PIN (4 digits, optional)</label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
                  <input
                    id="pin"
                    inputMode="numeric"
                    maxLength={4}
                    value={pin}
                    onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
                    placeholder="e.g. 2026"
                    className="input pl-9 font-mono tracking-[0.3em]"
                    disabled={demo}
                  />
                </div>
                <button onClick={savePin} disabled={demo || !pinValid || pin === (analysis.access_pin ?? "")} className="btn-secondary">
                  Save PIN
                </button>
              </div>
              <p className={`mt-1.5 text-xs ${pinValid ? "text-gray-500 dark:text-slate-400" : "text-red-600 dark:text-red-400"}`}>
                {pinValid ? (analysis.access_pin ? "PIN is enabled. Viewers must enter it." : "No PIN set. Link opens directly.") : "PIN must be exactly 4 digits. Leave empty to remove."}
              </p>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">
              <button onClick={copyLink} className="btn-primary flex-1" disabled={!isShared && !demo}>
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                {copied ? "Copied!" : "Copy Private Link"}
              </button>
              <a href={briefPath} target="_blank" rel="noreferrer" className="btn-secondary flex-1">
                <ExternalLink className="h-4 w-4" />
                Open Brief Preview
              </a>
            </div>
            <div className="flex items-center gap-2 truncate rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-500 dark:bg-slate-800/60 dark:text-slate-400">
              <Link2 className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate font-mono">{briefPath}</span>
            </div>
          </div>

          {/* Editable meta */}
          <div className="space-y-4">
            <div>
              <label className="label" htmlFor="title">Analysis title</label>
              <input id="title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} disabled={demo} />
            </div>
            <div>
              <label className="label" htmlFor="company">Company name</label>
              <input id="company" className="input" value={company} onChange={(e) => setCompany(e.target.value)} disabled={demo} placeholder="Shown on the executive brief" />
            </div>
            <div>
              <label className="label" htmlFor="note">Analyst key takeaway</label>
              <textarea id="note" rows={3} className="input" value={note} onChange={(e) => setNote(e.target.value)} disabled={demo} placeholder="In your own words: the one insight the CEO should read first." />
            </div>
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <span className="label mb-0">Your 3 recommendations</span>
                <span className="text-[11px] tabular-nums text-gray-400 dark:text-slate-500">{cleanRecs.length}/3</span>
              </div>
              <ol className="space-y-2">
                {recs.map((r, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="mt-2 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-600 text-xs font-semibold text-white">
                      {i + 1}
                    </span>
                    <input
                      aria-label={`Recommendation ${i + 1}`}
                      className="input"
                      value={r}
                      maxLength={240}
                      disabled={demo}
                      placeholder={RECOMMENDATION_PLACEHOLDERS[i]}
                      onChange={(e) =>
                        setRecs((prev) => prev.map((v, j) => (j === i ? e.target.value : v)))
                      }
                    />
                  </li>
                ))}
              </ol>
              <p className="mt-1.5 text-xs text-gray-500 dark:text-slate-400">
                One actionable step each: what to do, who owns it, and the result you expect. They appear on the brief above the charts.
              </p>
            </div>
            <button onClick={saveMeta} disabled={demo || !dirtyMeta || saving === "meta"} className="btn-primary w-full">
              {saving === "meta" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Save details
            </button>
          </div>
        </div>
        {analysis.is_shared === false && (
          <div className="flex items-center gap-2 border-t border-gray-200 bg-gray-50 px-5 py-3 text-xs text-gray-500 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-400">
            <EyeOff className="h-3.5 w-3.5" /> This brief is private. Turn on the public link to share it.
          </div>
        )}
      </section>

      {/* Who viewed this brief */}
      <WhoViewed analysisId={analysis.id} viewCount={analysis.view_count} requireCheckin={analysis.require_checkin ?? false} />

      {/* Analytics */}
      {loadingRows && rows.length === 0 ? (
        <div className="card flex items-center justify-center gap-2 py-24 text-sm text-gray-500 dark:text-slate-400">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading records…
        </div>
      ) : (
        <InsightBoard
          rows={rows}
          datasetType={analysis.dataset_type}
          mode="admin"
          exportName={`${analysis.title.replace(/[^a-z0-9]+/gi, "-").toLowerCase() || "pulselens"}-cleaned.csv`}
        />
      )}
    </div>
  );
}
