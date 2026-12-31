"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BarChart3,
  Building2,
  Clock,
  Database,
  Eye,
  FolderPlus,
  LayoutDashboard,
  Loader2,
  LogOut,
  Plus,
  Sparkles,
  Trash2,
  Wallet,
} from "lucide-react";
import type { Analysis, AnalysisRow, ChangeRequest } from "@/lib/types";
import { getSupabase, isSupabaseConfigured } from "@/lib/supabase";
import * as api from "@/lib/api";
import { getDemoAnalyses } from "@/lib/demo-data";
import { timeAgo } from "@/lib/format";
import { isAdminEmail } from "@/lib/admin";
import { ThemeToggle } from "./ThemeToggle";
import { UploadStudio } from "./upload-studio";
import { AnalysisDetail } from "./analysis-detail";
import { AdminInbox, NotificationBell } from "./admin-inbox";

const INBOX_POLL_MS = 20_000;

export function DashboardClient() {
  const router = useRouter();
  const configured = isSupabaseConfigured;
  const [analyses, setAnalyses] = useState<Analysis[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [rowsByAnalysis, setRowsByAnalysis] = useState<Record<string, AnalysisRow[]>>({});
  const [loadingRows, setLoadingRows] = useState(false);
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [changeRequests, setChangeRequests] = useState<ChangeRequest[]>([]);
  const [inboxOpen, setInboxOpen] = useState(false);

  const loadAnalyses = useCallback(async () => {
    const sb = getSupabase();
    if (!sb) {
      const demo = getDemoAnalyses();
      setAnalyses([demo.analysis]);
      setSelectedId((prev) => prev ?? demo.analysis.id);
      setLoading(false);
      return;
    }
    try {
      const list = await api.listAnalyses(sb);
      setAnalyses(list);
      if (list.length > 0) setSelectedId((prev) => prev ?? list[0].id);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load analyses.");
    } finally {
      setLoading(false);
    }
  }, []);

  const loadRequests = useCallback(async () => {
    const sb = getSupabase();
    if (!sb) return;
    try {
      setChangeRequests(await api.listChangeRequests(sb));
    } catch {
      /* transient: the bell keeps its last known count */
    }
  }, []);

  /** Only the admin may stay on /dashboard. Anyone else is signed out and sent to /login. */
  const expelNonAdmin = useCallback(async () => {
    const sb = getSupabase();
    if (sb) await sb.auth.signOut();
    router.replace("/login");
  }, [router]);

  useEffect(() => {
    const sb = getSupabase();
    if (!sb) {
      loadAnalyses();
      return;
    }
    let active = true;
    sb.auth.getSession().then(({ data }) => {
      if (!active) return;
      if (!data.session || !isAdminEmail(data.session.user.email)) {
        expelNonAdmin();
        return;
      }
      loadAnalyses();
      loadRequests();
    });
    const {
      data: { subscription },
    } = sb.auth.onAuthStateChange((_event, session) => {
      if (!session || !isAdminEmail(session.user.email)) expelNonAdmin();
    });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [loadAnalyses, loadRequests, expelNonAdmin]);

  // Live-ish inbox: refresh the pending count on an interval and when the tab regains focus.
  useEffect(() => {
    if (!isSupabaseConfigured) return;
    const tick = () => {
      if (document.visibilityState === "visible") loadRequests();
    };
    const id = window.setInterval(tick, INBOX_POLL_MS);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [loadRequests]);

  const pendingCount = changeRequests.filter((r) => r.status === "pending").length;
  const bell = isSupabaseConfigured ? (
    <NotificationBell pending={pendingCount} onOpen={() => setInboxOpen(true)} />
  ) : null;

  const selected = useMemo(
    () => analyses.find((a) => a.id === selectedId) ?? null,
    [analyses, selectedId]
  );

  const loadRows = useCallback(async (analysisId: string) => {
    const sb = getSupabase();
    if (!sb) {
      const demo = getDemoAnalyses();
      setRowsByAnalysis((prev) => ({ ...prev, [analysisId]: demo.rows }));
      return;
    }
    setLoadingRows(true);
    try {
      const rows = await api.getAnalysisRows(sb, analysisId);
      setRowsByAnalysis((prev) => ({ ...prev, [analysisId]: rows }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load rows.");
    } finally {
      setLoadingRows(false);
    }
  }, []);

  useEffect(() => {
    if (selectedId && !rowsByAnalysis[selectedId]) loadRows(selectedId);
  }, [selectedId, rowsByAnalysis, loadRows]);

  async function handleSeed() {
    const sb = getSupabase();
    if (!sb) {
      setError("Demo mode: sample datasets are already loaded.");
      return;
    }
    setSeeding(true);
    setError(null);
    try {
      const { generateSampleReviews, generateSampleExpenses, SAMPLE_DATASETS } = await import(
        "@/lib/sample-data"
      );
      const { cleanRecords } = await import("@/lib/csv");
      const reviews = cleanRecords(generateSampleReviews()).records;
      const expenses = cleanRecords(generateSampleExpenses(), "personal").records;
      await api.seedSampleDatasets(
        sb,
        reviews,
        expenses,
        {
          title: `${SAMPLE_DATASETS.reviews.title} (120 App Reviews)`,
          company_name: SAMPLE_DATASETS.reviews.company_name,
          analyst_note: SAMPLE_DATASETS.reviews.analyst_note,
        },
        {
          title: `${SAMPLE_DATASETS.expenses.title} (60 rows)`,
          company_name: SAMPLE_DATASETS.expenses.company_name,
          analyst_note: SAMPLE_DATASETS.expenses.analyst_note,
        }
      );
      await loadAnalyses();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to seed sample datasets.");
    } finally {
      setSeeding(false);
    }
  }

  async function handleSignOut() {
    const sb = getSupabase();
    if (sb) await sb.auth.signOut();
    router.replace("/login");
  }

  async function handleDelete(id: string) {
    const sb = getSupabase();
    if (!sb) return;
    try {
      await api.deleteAnalysis(sb, id);
      setRowsByAnalysis((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      setAnalyses((prev) => prev.filter((a) => a.id !== id));
      if (selectedId === id) setSelectedId(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to delete analysis.");
    }
  }

  const companyBriefs = analyses.filter((a) => a.dataset_type === "reviews");
  const personalTrackers = analyses.filter((a) => a.dataset_type === "personal");

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50 dark:bg-slate-950">
        <div className="flex flex-col items-center gap-3 text-gray-500 dark:text-slate-400">
          <Loader2 className="h-7 w-7 animate-spin text-brand-600" />
          <span className="text-sm">Loading your workspace…</span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-gray-50 dark:bg-slate-950">
      {/* Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-72 flex-col border-r border-gray-200 bg-white lg:flex dark:border-slate-800 dark:bg-slate-900">
        <SidebarContent
          companyBriefs={companyBriefs}
          personalTrackers={personalTrackers}
          selectedId={selectedId}
          onSelect={setSelectedId}
          onNew={() => setUploadOpen(true)}
          onSeed={handleSeed}
          seeding={seeding}
          onSignOut={handleSignOut}
          demo={!configured}
          bell={bell}
        />
      </aside>

      {/* Mobile top bar */}
      <div className="fixed inset-x-0 top-0 z-30 flex items-center justify-between border-b border-gray-200 bg-white px-4 py-3 lg:hidden dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-white">
            <BarChart3 className="h-4 w-4" />
          </span>
          <span className="font-semibold">PulseLens</span>
        </div>
        <div className="flex items-center gap-1">
          <ThemeToggle compact />
          {bell}
          <button onClick={handleSeed} className="btn-ghost p-2" title="Load sample datasets">
            {seeding ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
          </button>
          <button onClick={handleSignOut} className="btn-ghost p-2" title="Sign out">
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Main */}
      <main className="min-w-0 flex-1 px-4 pb-16 pt-20 sm:px-6 lg:ml-72 lg:px-8 lg:pt-8">
        {!configured && (
          <div className="mb-6 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-200">
            <Database className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <span className="font-semibold">Demo mode.</span> Supabase env vars are missing, so
              you are viewing a local sample workspace. Set{" "}
              <code className="rounded bg-amber-100 px-1 dark:bg-amber-900/60">
                NEXT_PUBLIC_SUPABASE_URL
              </code>{" "}
              and{" "}
              <code className="rounded bg-amber-100 px-1 dark:bg-amber-900/60">
                NEXT_PUBLIC_SUPABASE_ANON_KEY
              </code>{" "}
              to unlock auth, saving and sharing.
            </div>
          </div>
        )}

        {error && (
          <div className="mb-6 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
            <Trash2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {selected ? (
          <AnalysisDetail
            key={selected.id}
            analysis={selected}
            rows={rowsByAnalysis[selected.id] ?? []}
            loadingRows={loadingRows}
            onRefresh={loadAnalyses}
            onRowsRefresh={() => loadRows(selected.id)}
            onDelete={() => handleDelete(selected.id)}
          />
        ) : (
          <EmptyState onNew={() => setUploadOpen(true)} onSeed={handleSeed} seeding={seeding} />
        )}
      </main>

      {/* Mobile analyses drawer */}
      <MobileDrawer
        companyBriefs={companyBriefs}
        personalTrackers={personalTrackers}
        selectedId={selectedId}
        onSelect={(id) => {
          setSelectedId(id);
        }}
        onNew={() => setUploadOpen(true)}
      />

      {uploadOpen && (
        <UploadStudio
          onClose={() => setUploadOpen(false)}
          onSaved={(id) => {
            setUploadOpen(false);
            loadAnalyses().then(() => setSelectedId(id));
          }}
        />
      )}

      {isSupabaseConfigured && (
        <AdminInbox
          open={inboxOpen}
          requests={changeRequests}
          analyses={analyses}
          onClose={() => setInboxOpen(false)}
          onChanged={loadRequests}
        />
      )}
    </div>
  );
}

function SidebarContent({
  companyBriefs,
  personalTrackers,
  selectedId,
  onSelect,
  onNew,
  onSeed,
  seeding,
  onSignOut,
  demo,
  bell,
}: {
  companyBriefs: Analysis[];
  personalTrackers: Analysis[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onNew: () => void;
  onSeed: () => void;
  seeding: boolean;
  onSignOut: () => void;
  demo: boolean;
  bell: React.ReactNode;
}) {
  return (
    <>
      <div className="flex items-center justify-between px-5 py-5">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600 text-white">
            <BarChart3 className="h-4 w-4" />
          </span>
          <span className="font-semibold tracking-tight">PulseLens</span>
        </Link>
        <ThemeToggle compact />
      </div>

      <div className="px-4">
        <button onClick={onNew} className="btn-primary w-full">
          <Plus className="h-4 w-4" />
          New Analysis
        </button>
        <button
          onClick={onSeed}
          disabled={seeding}
          className="btn-secondary mt-2 w-full text-xs"
        >
          {seeding ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
          Load Sample Datasets
        </button>
      </div>

      <div className="mt-6 flex-1 overflow-y-auto px-3 pb-4">
        <Group
          icon={<Building2 className="h-3.5 w-3.5" />}
          title="Company Briefs"
          items={companyBriefs}
          selectedId={selectedId}
          onSelect={onSelect}
        />
        <Group
          icon={<Wallet className="h-3.5 w-3.5" />}
          title="Personal Trackers"
          items={personalTrackers}
          selectedId={selectedId}
          onSelect={onSelect}
        />
        {companyBriefs.length === 0 && personalTrackers.length === 0 && (
          <p className="mt-6 px-3 text-center text-xs leading-relaxed text-gray-400 dark:text-slate-500">
            No analyses yet. Create one or load the sample datasets to explore.
          </p>
        )}
      </div>

      <div className="border-t border-gray-200 p-3 dark:border-slate-800">
        {demo && (
          <div className="mb-2 rounded-lg bg-gray-100 px-3 py-2 text-[11px] text-gray-500 dark:bg-slate-800 dark:text-slate-400">
            Demo mode · local data
          </div>
        )}
        <div className="flex items-center gap-2">
          <button onClick={onSignOut} className="btn-ghost flex-1 justify-start">
            <LogOut className="h-4 w-4" />
            Sign Out
          </button>
          {bell}
        </div>
      </div>
    </>
  );
}

function Group({
  icon,
  title,
  items,
  selectedId,
  onSelect,
}: {
  icon: React.ReactNode;
  title: string;
  items: Analysis[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  return (
    <div className="mb-5">
      <div className="mb-1.5 flex items-center gap-1.5 px-2 text-[11px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
        {icon}
        {title}
        <span className="ml-auto rounded-full bg-gray-100 px-1.5 text-[10px] text-gray-500 dark:bg-slate-800 dark:text-slate-400">
          {items.length}
        </span>
      </div>
      <div className="space-y-1">
        {items.map((a) => {
          const active = a.id === selectedId;
          return (
            <button
              key={a.id}
              onClick={() => onSelect(a.id)}
              className={`group w-full rounded-lg border px-3 py-2.5 text-left transition ${
                active
                  ? "border-brand-200 bg-brand-50 dark:border-brand-900/60 dark:bg-brand-950/40"
                  : "border-transparent hover:border-gray-200 hover:bg-gray-50 dark:hover:border-slate-800 dark:hover:bg-slate-800/50"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`truncate text-sm font-medium ${
                    active ? "text-brand-700 dark:text-brand-200" : "text-gray-800 dark:text-slate-200"
                  }`}
                >
                  {a.title}
                </span>
                {a.is_shared ? (
                  <span className="pill bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
                    <Eye className="h-3 w-3" /> Live
                  </span>
                ) : null}
              </div>
              <div className="mt-1 flex items-center gap-2 text-[11px] text-gray-400 dark:text-slate-500">
                <span className="truncate">{a.company_name || "Personal"}</span>
                <span className="shrink-0 tabular-nums">Views {a.view_count}</span>
              </div>
              <div className="mt-0.5 flex items-center gap-1 text-[10px] text-gray-400 dark:text-slate-500">
                <Clock className="h-3 w-3" />
                {timeAgo(a.last_viewed_at)}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function EmptyState({
  onNew,
  onSeed,
  seeding,
}: {
  onNew: () => void;
  onSeed: () => void;
  seeding: boolean;
}) {
  return (
    <div className="mx-auto mt-10 max-w-xl">
      <div className="card flex flex-col items-center px-8 py-14 text-center">
        <span className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 dark:bg-brand-950/60 dark:text-brand-400">
          <LayoutDashboard className="h-7 w-7" />
        </span>
        <h2 className="text-xl font-semibold text-gray-900 dark:text-white">
          Your insight workspace
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-gray-500 dark:text-slate-400">
          Create an analysis from a CSV or paste raw reviews, or load the ready-to-use sample
          datasets to see the full pipeline.
        </p>
        <div className="mt-7 flex flex-col gap-2 sm:flex-row">
          <button onClick={onNew} className="btn-primary">
            <FolderPlus className="h-4 w-4" />
            New Analysis
          </button>
          <button onClick={onSeed} disabled={seeding} className="btn-secondary">
            {seeding ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            Load Sample Datasets
          </button>
        </div>
      </div>
    </div>
  );
}

function MobileDrawer({
  companyBriefs,
  personalTrackers,
  selectedId,
  onSelect,
  onNew,
}: {
  companyBriefs: Analysis[];
  personalTrackers: Analysis[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onNew: () => void;
}) {
  const [open, setOpen] = useState(false);
  const all = [...companyBriefs, ...personalTrackers];
  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="fixed bottom-5 left-5 z-40 flex h-12 w-12 items-center justify-center rounded-full bg-brand-600 text-white shadow-card-lg lg:hidden"
        aria-label="Open analyses"
      >
        <FolderPlus className="h-5 w-5" />
      </button>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-gray-900/50" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-72 overflow-y-auto bg-white p-4 dark:bg-slate-900">
            <div className="mb-4 flex items-center justify-between">
              <span className="font-semibold">Analyses</span>
              <button onClick={() => setOpen(false)} className="btn-ghost p-1.5 text-sm">
                ✕
              </button>
            </div>
            <button
              onClick={() => {
                setOpen(false);
                onNew();
              }}
              className="btn-primary mb-4 w-full"
            >
              <Plus className="h-4 w-4" /> New Analysis
            </button>
            {all.map((a) => (
              <button
                key={a.id}
                onClick={() => {
                  onSelect(a.id);
                  setOpen(false);
                }}
                className={`mb-1.5 w-full rounded-lg px-3 py-2.5 text-left text-sm ${
                  a.id === selectedId
                    ? "bg-brand-50 font-medium text-brand-700 dark:bg-brand-950/50 dark:text-brand-200"
                    : "text-gray-700 hover:bg-gray-50 dark:text-slate-300 dark:hover:bg-slate-800"
                }`}
              >
                <span className="block truncate">{a.title}</span>
                <span className="text-[11px] text-gray-400">
                  {a.dataset_type === "reviews" ? "Company" : "Personal"} · Views {a.view_count}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
