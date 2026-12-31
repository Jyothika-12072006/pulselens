"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Check,
  Database,
  LineChart,
  Lock,
  Play,
  Shield,
  Sparkles,
  Upload,
  Wand2,
  X,
  Zap,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ThemeToggle } from "./ThemeToggle";
import { getDemoAnalyses } from "@/lib/demo-data";
import { buildTimeSeries, computeOverview } from "@/lib/analytics";
import { useTheme } from "./ThemeProvider";

const FEATURES = [
  {
    icon: Upload,
    title: "Drag, drop, done",
    body: "Upload CSV or paste raw reviews. PulseLens auto-detects columns and maps them for you.",
  },
  {
    icon: Wand2,
    title: "One-click auto-clean",
    body: "Exact duplicates, missing ratings, blank text and messy whitespace are detected and cleaned instantly.",
  },
  {
    icon: BarChart3,
    title: "Zero-key analytics",
    body: "A pure TypeScript sentiment and phrase engine generates insights with no external AI API keys.",
  },
  {
    icon: LineChart,
    title: "Interactive charts",
    body: "Volume, ratings, category and sentiment visuals with click-to-cross-filter everything.",
  },
  {
    icon: Lock,
    title: "Private executive briefs",
    body: "Share a read-only link with an optional 4-digit PIN. Zero signup required for your CEO.",
  },
  {
    icon: Shield,
    title: "Row-level isolation",
    body: "Supabase RLS guarantees Company A can never see Company B's data — or your personal tracker.",
  },
];

const STEPS = [
  {
    step: "01",
    title: "Upload your data",
    body: "Drop a CSV of app reviews, support tickets or a personal expense log.",
  },
  {
    step: "02",
    title: "Clean & analyze",
    body: "Review the data health score, then clean and enrich every row locally.",
  },
  {
    step: "03",
    title: "Share the brief",
    body: "Flip on the private link and send an executive-ready insight brief.",
  },
];

export function LandingClient() {
  const [previewOpen, setPreviewOpen] = useState(false);
  const { isDark } = useTheme();

  const preview = useMemo(() => {
    const { analysis, rows } = getDemoAnalyses();
    const overview = computeOverview(rows);
    const series = buildTimeSeries(rows, analysis.dataset_type).slice(-14);
    return { overview, series };
  }, []);

  const axisColor = isDark ? "#94a3b8" : "#6b7280";
  const gridColor = isDark ? "#1e293b" : "#e5e7eb";

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-slate-950">
      {/* Nav */}
      <header className="sticky top-0 z-40 border-b border-gray-200/70 bg-white/80 backdrop-blur-xl dark:border-slate-800/70 dark:bg-slate-950/80">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600 text-white shadow-card">
              <ActivityLogo />
            </span>
            <span className="text-lg font-semibold tracking-tight">PulseLens</span>
          </Link>
          <nav className="hidden items-center gap-7 text-sm text-gray-600 md:flex dark:text-slate-300">
            <a href="#features" className="transition hover:text-gray-900 dark:hover:text-white">Features</a>
            <a href="#how" className="transition hover:text-gray-900 dark:hover:text-white">How it works</a>
            <a href="#preview" className="transition hover:text-gray-900 dark:hover:text-white">Live preview</a>
          </nav>
          <div className="flex items-center gap-2">
            <ThemeToggle compact />
            <Link href="/login" className="btn-secondary hidden sm:inline-flex">
              Sign In
            </Link>
            <Link href="/login" className="btn-primary">
              Admin Login
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute inset-0 -z-10">
          <div className="absolute left-1/2 top-[-220px] h-[480px] w-[820px] -translate-x-1/2 rounded-full bg-brand-500/15 blur-3xl dark:bg-brand-500/20" />
          <div className="absolute right-[8%] top-40 h-64 w-64 rounded-full bg-emerald-400/10 blur-3xl" />
        </div>

        <div className="mx-auto max-w-7xl px-4 pb-16 pt-16 text-center sm:px-6 sm:pt-24">
          <div className="mx-auto mb-6 inline-flex items-center gap-2 rounded-full border border-brand-200 bg-brand-50 px-3.5 py-1.5 text-xs font-medium text-brand-700 dark:border-brand-900/60 dark:bg-brand-950/60 dark:text-brand-300">
            <Sparkles className="h-3.5 w-3.5" />
            Instant Data Insight &amp; Customer Review Analyzer
          </div>
          <h1 className="mx-auto max-w-4xl text-4xl font-semibold leading-[1.05] tracking-tight text-gray-900 sm:text-6xl dark:text-white">
            Turn raw reviews into{" "}
            <span className="bg-gradient-to-r from-brand-600 via-brand-500 to-emerald-500 bg-clip-text text-transparent">
              executive-ready insight briefs
            </span>
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-gray-600 sm:text-lg dark:text-slate-400">
            Upload messy CSV, auto-clean it, and generate a live, shareable customer insight
            brief — with sentiment, strengths, pain points and charts. No AI API keys required.
          </p>
          <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link href="/login" className="btn-primary px-5 py-3 text-base">
              Sign In / Admin Login
              <ArrowRight className="h-4 w-4" />
            </Link>
            <button
              onClick={() => setPreviewOpen(true)}
              className="btn-secondary px-5 py-3 text-base"
            >
              <Play className="h-4 w-4 text-brand-600 dark:text-brand-400" />
              Live Interactive Preview
            </button>
          </div>

          <div className="mx-auto mt-12 grid max-w-3xl grid-cols-3 gap-4">
            {[
              { value: "100%", label: "Local analysis" },
              { value: "0", label: "AI API keys" },
              { value: "RLS", label: "Strict isolation" },
            ].map((s) => (
              <div key={s.label} className="card px-3 py-4 text-center sm:py-5">
                <div className="text-xl font-semibold tabular-nums text-gray-900 sm:text-2xl dark:text-white">
                  {s.value}
                </div>
                <div className="mt-1 text-xs text-gray-500 sm:text-sm dark:text-slate-400">
                  {s.label}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="border-t border-gray-200/70 py-20 dark:border-slate-800/70">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="mb-12 max-w-2xl">
            <p className="text-sm font-semibold uppercase tracking-wide text-brand-600 dark:text-brand-400">
              Everything included
            </p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight text-gray-900 sm:text-4xl dark:text-white">
              A full insight pipeline in one workspace
            </h2>
            <p className="mt-3 text-gray-600 dark:text-slate-400">
              From raw upload to a polished, printable brief your CEO can open on their phone.
            </p>
          </div>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => (
              <div
                key={f.title}
                className="card group p-6 transition hover:-translate-y-0.5 hover:shadow-card-lg"
              >
                <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-600 transition group-hover:bg-brand-600 group-hover:text-white dark:bg-brand-950/60 dark:text-brand-400">
                  <f.icon className="h-5 w-5" />
                </div>
                <h3 className="text-base font-semibold text-gray-900 dark:text-white">{f.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-gray-600 dark:text-slate-400">{f.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Preview */}
      <section id="preview" className="border-t border-gray-200/70 py-20 dark:border-slate-800/70">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-2">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wide text-brand-600 dark:text-brand-400">
              Live preview
            </p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight text-gray-900 sm:text-4xl dark:text-white">
              See the analyzer working on real sample data
            </h2>
            <p className="mt-3 text-gray-600 dark:text-slate-400">
              Open the interactive preview to explore KPIs, sentiment trends and the recurring
              phrase engine — the exact experience your referrers get on a shared brief.
            </p>
            <button onClick={() => setPreviewOpen(true)} className="btn-primary mt-6 px-5 py-3">
              <Play className="h-4 w-4" />
              Open Interactive Preview
            </button>
          </div>
          <div className="card overflow-hidden">
            <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-red-400" />
                <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
              </div>
              <span className="text-xs text-gray-500 dark:text-slate-400">pulse-lens preview</span>
            </div>
            <div className="p-4">
              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-lg bg-gray-50 p-3 dark:bg-slate-800/60">
                  <div className="text-xs text-gray-500 dark:text-slate-400">Reviews</div>
                  <div className="mt-1 text-lg font-semibold tabular-nums">{preview.overview.totalRows}</div>
                </div>
                <div className="rounded-lg bg-gray-50 p-3 dark:bg-slate-800/60">
                  <div className="text-xs text-gray-500 dark:text-slate-400">Avg rating</div>
                  <div className="mt-1 text-lg font-semibold tabular-nums">{preview.overview.avgValue.toFixed(1)}★</div>
                </div>
                <div className="rounded-lg bg-gray-50 p-3 dark:bg-slate-800/60">
                  <div className="text-xs text-gray-500 dark:text-slate-400">Positive</div>
                  <div className="mt-1 text-lg font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                    {preview.overview.positivePct}%
                  </div>
                </div>
              </div>
              <div className="mt-4 h-40">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={preview.series} margin={{ top: 6, right: 4, left: -22, bottom: 0 }}>
                    <defs>
                      <linearGradient id="pv" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#3b66f6" stopOpacity={0.35} />
                        <stop offset="100%" stopColor="#3b66f6" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid stroke={gridColor} strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 10, fill: axisColor }} tickLine={false} axisLine={false} />
                    <YAxis tick={{ fontSize: 10, fill: axisColor }} tickLine={false} axisLine={false} />
                    <Tooltip
                      contentStyle={{
                        background: isDark ? "#0f172a" : "#fff",
                        border: `1px solid ${gridColor}`,
                        borderRadius: 10,
                        fontSize: 12,
                      }}
                    />
                    <Area type="monotone" dataKey="avg" stroke="#3b66f6" strokeWidth={2} fill="url(#pv)" name="Avg rating" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="how" className="border-t border-gray-200/70 py-20 dark:border-slate-800/70">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="mb-12 max-w-2xl">
            <p className="text-sm font-semibold uppercase tracking-wide text-brand-600 dark:text-brand-400">
              How it works
            </p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight text-gray-900 sm:text-4xl dark:text-white">
              Three steps to a shareable brief
            </h2>
          </div>
          <div className="grid gap-5 md:grid-cols-3">
            {STEPS.map((s) => (
              <div key={s.step} className="card relative overflow-hidden p-6">
                <span className="absolute -right-3 -top-5 text-7xl font-bold text-gray-100 dark:text-slate-800">
                  {s.step}
                </span>
                <h3 className="relative text-base font-semibold text-gray-900 dark:text-white">{s.title}</h3>
                <p className="relative mt-2 text-sm leading-relaxed text-gray-600 dark:text-slate-400">{s.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="px-4 pb-20 sm:px-6">
        <div className="mx-auto max-w-7xl overflow-hidden rounded-2xl bg-gradient-to-br from-brand-700 via-brand-600 to-brand-500 px-6 py-14 text-center text-white shadow-card-lg sm:px-12">
          <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">
            Ready to see what your customers are really saying?
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-brand-100">
            Create your workspace, load the sample datasets, and share your first private brief in minutes.
          </p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link
              href="/login"
              className="btn bg-white px-5 py-3 text-base font-semibold text-brand-700 hover:bg-brand-50"
            >
              Get started free
              <ArrowUpRight className="h-4 w-4" />
            </Link>
            <button
              onClick={() => setPreviewOpen(true)}
              className="btn border border-white/40 px-5 py-3 text-base text-white hover:bg-white/10"
            >
              <Play className="h-4 w-4" />
              Try the live preview
            </button>
          </div>
        </div>
      </section>

      <footer className="border-t border-gray-200/70 py-8 dark:border-slate-800/70">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-4 text-sm text-gray-500 sm:flex-row sm:px-6 dark:text-slate-400">
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-md bg-brand-600 text-white">
              <ActivityLogo small />
            </span>
            <span>Analyzed &amp; built with PulseLens</span>
          </div>
          <div className="flex items-center gap-5">
            <Link href="/login" className="transition hover:text-gray-900 dark:hover:text-white">Sign in</Link>
            <span className="flex items-center gap-1.5">
              <Database className="h-3.5 w-3.5" /> Supabase RLS secured
            </span>
          </div>
        </div>
      </footer>

      {/* Preview modal */}
      {previewOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/60 p-4 backdrop-blur-sm"
          onClick={() => setPreviewOpen(false)}
        >
          <div
            className="card max-h-[90vh] w-full max-w-3xl overflow-y-auto p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-5 flex items-start justify-between">
              <div>
                <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
                  Live Customer Insight Brief
                </h3>
                <p className="text-sm text-gray-500 dark:text-slate-400">
                  Prepared for Acme SaaS · Sample dataset
                </p>
              </div>
              <button onClick={() => setPreviewOpen(false)} className="btn-ghost -mr-2 -mt-2 p-2">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                { label: "Total reviews", value: String(preview.overview.totalRows) },
                { label: "Avg rating", value: `${preview.overview.avgValue.toFixed(2)}★` },
                { label: "Positive", value: `${preview.overview.positivePct}%`, tone: "text-emerald-600 dark:text-emerald-400" },
                { label: "Categories", value: String(preview.overview.categories) },
              ].map((k) => (
                <div key={k.label} className="rounded-xl border border-gray-200 p-3 dark:border-slate-800">
                  <div className="text-xs text-gray-500 dark:text-slate-400">{k.label}</div>
                  <div className={`mt-1 text-xl font-semibold tabular-nums ${k.tone ?? ""}`}>{k.value}</div>
                </div>
              ))}
            </div>

            <div className="mt-5 h-56">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={preview.series} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                  <defs>
                    <linearGradient id="pmodal" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#3b66f6" stopOpacity={0.35} />
                      <stop offset="100%" stopColor="#3b66f6" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke={gridColor} strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: axisColor }} tickLine={false} axisLine={false} />
                  <YAxis yAxisId="left" tick={{ fontSize: 11, fill: axisColor }} tickLine={false} axisLine={false} />
                  <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11, fill: axisColor }} tickLine={false} axisLine={false} />
                  <Tooltip
                    contentStyle={{
                      background: isDark ? "#0f172a" : "#fff",
                      border: `1px solid ${gridColor}`,
                      borderRadius: 10,
                      fontSize: 12,
                    }}
                  />
                  <Area yAxisId="left" type="monotone" dataKey="count" stroke="#10b981" strokeWidth={2} fill="url(#pmodal)" name="Volume" />
                  <Area yAxisId="right" type="monotone" dataKey="avg" stroke="#3b66f6" strokeWidth={2} fill="none" name="Avg rating" />
                </AreaChart>
              </ResponsiveContainer>
            </div>

            <div className="mt-5 flex items-center gap-2 rounded-xl bg-brand-50 px-4 py-3 text-sm text-brand-800 dark:bg-brand-950/50 dark:text-brand-200">
              <Zap className="h-4 w-4 shrink-0" />
              This preview is generated live from a sample dataset — no AI API keys involved.
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button onClick={() => setPreviewOpen(false)} className="btn-secondary">Close</button>
              <Link href="/login" className="btn-primary">
                Open your workspace
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ActivityLogo({ small = false }: { small?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={small ? "h-3.5 w-3.5" : "h-5 w-5"}
    >
      <path d="M3 12h4l2-6 4 12 2-6h6" />
    </svg>
  );
}

export function CheckItem({ children }: { children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-2 text-sm text-gray-600 dark:text-slate-300">
      <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
      <span>{children}</span>
    </li>
  );
}
