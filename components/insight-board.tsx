"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Filter,
  Search,
  Star,
  Wallet,
  X,
} from "lucide-react";
import type { AnalysisRow, DatasetType, Sentiment, TimePoint } from "@/lib/types";
import { buildCategoryBreakdown, buildKeywordMentions, buildPainPoints, buildRatingDistribution, buildStrengths, buildTimeSeries, buildTopPhrases, computeOverview, rowMatchesPhrase, searchRows } from "@/lib/analytics";
import { toCSV, type CleanRecord } from "@/lib/csv";
import { formatCurrency, formatDate, formatNumber } from "@/lib/format";
import { triggerPolarity } from "@/lib/sentiment";
import {
  CategoryBarChart,
  RatingDistribution,
  SentimentDonut,
  TopPhrasesChart,
  VolumeValueChart,
} from "./charts";

const PAGE_SIZE = 20;

export interface InsightBoardProps {
  rows: AnalysisRow[];
  datasetType: DatasetType;
  mode: "admin" | "brief";
  exportName?: string;
}

export function InsightBoard({ rows, datasetType, mode, exportName = "pulselens-cleaned.csv" }: InsightBoardProps) {
  const isSpend = datasetType === "personal";
  const [category, setCategory] = useState<string | null>(null);
  const [phrase, setPhrase] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);

  // Category selection only affects the phrase/time views, phrase selection narrows the quote list.
  const categoryRows = useMemo(
    () => (category ? rows.filter((r) => r.category === category) : rows),
    [rows, category]
  );
  const filtered = useMemo(
    () => (phrase ? categoryRows.filter((r) => rowMatchesPhrase(r, phrase)) : categoryRows),
    [categoryRows, phrase]
  );
  const explorerRows = useMemo(() => searchRows(filtered, query), [filtered, query]);

  useEffect(() => {
    setPage(0);
  }, [query, category, phrase]);

  const overview = useMemo(() => computeOverview(filtered), [filtered]);
  const categories = useMemo(() => buildCategoryBreakdown(rows), [rows]);
  const phrases = useMemo(() => buildTopPhrases(categoryRows, 10), [categoryRows]);
  const strengths = useMemo(() => buildStrengths(rows), [rows]);
  const painPoints = useMemo(() => buildPainPoints(rows), [rows]);
  const keywords = useMemo(() => buildKeywordMentions(filtered, 8), [filtered]);
  const ratingDist = useMemo(() => buildRatingDistribution(filtered), [filtered]);

  const series: TimePoint[] = useMemo(() => {
    if (!isSpend) return buildTimeSeries(filtered);
    // Personal trackers: daily spend (sum of amounts per date) with transaction volume.
    const byDate = new Map<string, { count: number; sum: number }>();
    for (const r of filtered) {
      const key = (r.record_date || "Undated").slice(0, 10);
      const e = byDate.get(key) || { count: 0, sum: 0 };
      e.count++;
      e.sum += Number(r.rating_or_amount || 0);
      byDate.set(key, e);
    }
    let points: TimePoint[] = [...byDate.entries()]
      .filter(([k]) => k !== "Undated")
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, e]) => ({ date, label: date.slice(5), count: e.count, avg: Math.round(e.sum) }));
    if (points.length > 60) {
      const monthly = new Map<string, { count: number; sum: number }>();
      for (const p of points) {
        const m = p.date.slice(0, 7);
        const e = monthly.get(m) || { count: 0, sum: 0 };
        e.count += p.count;
        e.sum += p.avg;
        monthly.set(m, e);
      }
      points = [...monthly.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([m, e]) => ({ date: m, label: m, count: e.count, avg: Math.round(e.sum) }));
    }
    return points;
  }, [filtered, isSpend]);

  const totalSpend = useMemo(
    () => filtered.reduce((sum, r) => sum + Number(r.rating_or_amount || 0), 0),
    [filtered]
  );

  const pageCount = Math.max(1, Math.ceil(explorerRows.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const pageRows = explorerRows.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE);

  const hasFilter = Boolean(category || phrase);

  const kpis = isSpend
    ? [
        { label: "Total spend", value: formatCurrency(totalSpend), icon: Wallet, tone: "" },
        { label: "Transactions", value: formatNumber(overview.totalRows), icon: Filter, tone: "" },
        { label: "Avg per transaction", value: formatCurrency(overview.totalRows ? totalSpend / overview.totalRows : 0), icon: Filter, tone: "" },
        { label: "Top category", value: categories[0]?.category ?? "—", icon: Filter, tone: "" },
      ]
    : [
        { label: "Total reviews", value: formatNumber(overview.totalRows), icon: Filter, tone: "" },
        { label: "Avg rating", value: `${overview.avgValue.toFixed(2)} ★`, icon: Star, tone: "" },
        { label: "Positive sentiment", value: `${overview.positivePct}%`, icon: Filter, tone: "text-emerald-600 dark:text-emerald-400" },
        { label: "Negative sentiment", value: `${overview.negativePct}%`, icon: Filter, tone: "text-red-600 dark:text-red-400" },
      ];

  function handleExport() {
    const records: CleanRecord[] = rows.map((r) => ({
      date: r.record_date,
      value: r.rating_or_amount,
      platform: r.platform_or_method,
      category: r.category,
      text: r.body_text,
      sentiment: r.sentiment,
      keywords: r.keywords,
      is_cleaned: r.is_cleaned,
    }));
    const blob = new Blob([toCSV(records)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = exportName;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      {/* Active filters */}
      {hasFilter && (
        <div className="no-print flex flex-wrap items-center gap-2 rounded-xl border border-brand-200 bg-brand-50 px-4 py-2.5 dark:border-brand-900/60 dark:bg-brand-950/40">
          <span className="text-xs font-medium uppercase tracking-wide text-brand-700 dark:text-brand-300">
            Cross-filter
          </span>
          {category && (
            <FilterChip label={`Category: ${category}`} onClear={() => setCategory(null)} />
          )}
          {phrase && <FilterChip label={`Phrase: “${phrase}”`} onClear={() => setPhrase(null)} />}
          <button
            onClick={() => {
              setCategory(null);
              setPhrase(null);
            }}
            className="ml-auto text-xs font-medium text-brand-700 hover:underline dark:text-brand-300"
          >
            Clear all
          </button>
        </div>
      )}

      {/* KPI cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {kpis.map((k) => (
          <div key={k.label} className="card p-4 transition hover:shadow-card-lg">
            <div className="text-xs font-medium text-gray-500 dark:text-slate-400">{k.label}</div>
            <div className={`mt-1.5 truncate text-2xl font-semibold tabular-nums tracking-tight text-gray-900 dark:text-white ${k.tone}`}>
              {k.value}
            </div>
          </div>
        ))}
      </div>

      {/* Strengths & pain points */}
      <div className="grid gap-4 lg:grid-cols-2">
        <InsightList
          title={isSpend ? "Top spending drivers" : "Top 3 Strengths"}
          tone="positive"
          items={isSpend ? categories.slice(0, 3).map((c) => ({ phrase: c.category, count: c.count })) : strengths}
          unit={isSpend ? "transactions" : "mentions"}
          empty="No positive themes detected yet."
        />
        <InsightList
          title={isSpend ? "Watch-outs" : "Top 3 Recurring Pain Points"}
          tone="negative"
          items={isSpend ? [] : painPoints}
          unit="mentions"
          empty={isSpend ? "Spending is tracked per category above." : "No recurring complaints detected yet."}
        />
      </div>

      {/* Charts row 1 */}
      <div className="grid gap-4 lg:grid-cols-3">
        <ChartCard
          className="lg:col-span-2"
          title={isSpend ? "Daily spend & transaction volume" : "Review volume & average rating"}
          subtitle={isSpend ? "Area = transactions · Line = spend (₹)" : "Area = reviews · Line = average rating"}
        >
          <VolumeValueChart data={series} valueLabel={isSpend ? "Spend (₹)" : "Avg rating"} />
        </ChartCard>
        <ChartCard title="Sentiment split" subtitle="Lexicon engine · positive / neutral / negative">
          <SentimentDonut data={overview.sentiment} />
          <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
            <LegendStat label="Positive" value={overview.positivePct} color="text-emerald-600 dark:text-emerald-400" />
            <LegendStat label="Neutral" value={overview.neutralPct} color="text-gray-500 dark:text-slate-400" />
            <LegendStat label="Negative" value={overview.negativePct} color="text-red-600 dark:text-red-400" />
          </div>
        </ChartCard>
      </div>

      {/* Charts row 2 */}
      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard
          title={isSpend ? "Spending by category" : "Breakdown by category"}
          subtitle="Click a bar to cross-filter the dashboard"
        >
          <CategoryBarChart
            data={categories}
            selected={category}
            onSelect={setCategory}
          />
        </ChartCard>
        <ChartCard
          title="Top 10 recurring phrases"
          subtitle="Click a phrase to filter quotes and highlight matches"
        >
          <TopPhrasesChart data={phrases} selected={phrase} onSelect={setPhrase} />
        </ChartCard>
      </div>

      {!isSpend && (
        <div className="grid gap-4 lg:grid-cols-2">
          <ChartCard title="Rating distribution" subtitle="1–5 stars across filtered reviews">
            <RatingDistribution data={ratingDist} />
          </ChartCard>
          <ChartCard title="Trigger keywords" subtitle="Most frequent sentiment-bearing terms">
            {keywords.length === 0 ? (
              <p className="py-10 text-center text-sm text-gray-400 dark:text-slate-500">No keywords in the current selection.</p>
            ) : (
              <ul className="space-y-2.5">
                {keywords.map((k) => {
                  const max = keywords[0].count;
                  return (
                    <li key={k.keyword} className="flex items-center gap-3 text-sm">
                      <span className="w-28 truncate font-medium text-gray-800 dark:text-slate-200">{k.keyword}</span>
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-gray-100 dark:bg-slate-800">
                        <div
                          className={`h-full rounded-full ${
                            k.sentiment === "positive" ? "bg-emerald-500" : k.sentiment === "negative" ? "bg-red-500" : "bg-gray-400"
                          }`}
                          style={{ width: `${(k.count / max) * 100}%` }}
                        />
                      </div>
                      <span className="w-8 text-right tabular-nums text-gray-500 dark:text-slate-400">{k.count}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </ChartCard>
        </div>
      )}

      {/* Data / quote explorer */}
      <section className="card overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-gray-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
          <div>
            <h3 className="text-sm font-semibold text-gray-900 dark:text-white">
              {mode === "brief" ? (isSpend ? "Transaction explorer" : "Customer quote explorer") : "Data Explorer"}
            </h3>
            <p className="text-xs text-gray-500 dark:text-slate-400">
              {formatNumber(explorerRows.length)} of {formatNumber(rows.length)} records
              {phrase ? ` · matching “${phrase}”` : ""}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative flex-1 sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={isSpend ? "Search notes, category…" : "Search quotes, platform, keyword…"}
                className="input pl-9"
              />
            </div>
            {mode === "admin" && (
              <button onClick={handleExport} className="btn-secondary whitespace-nowrap">
                <Download className="h-4 w-4" />
                Export Cleaned CSV
              </button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200 dark:divide-slate-800">
            <thead className="bg-gray-50 dark:bg-slate-800/60">
              <tr>
                <th className="th whitespace-nowrap">Date</th>
                <th className="th whitespace-nowrap">{isSpend ? "Amount" : "Rating"}</th>
                <th className="th whitespace-nowrap">{isSpend ? "Method" : "Platform"}</th>
                <th className="th whitespace-nowrap">Category</th>
                <th className="th whitespace-nowrap">Sentiment</th>
                <th className="th min-w-[280px]">{isSpend ? "Notes" : "Quote"}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-slate-800">
              {pageRows.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-sm text-gray-400 dark:text-slate-500">
                    No records match your search or filters.
                  </td>
                </tr>
              )}
              {pageRows.map((r, i) => (
                <tr key={r.id ?? `${safePage}-${i}`} className="align-top transition hover:bg-gray-50/70 dark:hover:bg-slate-800/40">
                  <td className="td whitespace-nowrap tabular-nums">{formatDate(r.record_date)}</td>
                  <td className="td whitespace-nowrap tabular-nums font-medium text-gray-900 dark:text-slate-100">
                    {r.rating_or_amount === null
                      ? "—"
                      : isSpend
                      ? formatCurrency(r.rating_or_amount)
                      : `${r.rating_or_amount} ★`}
                  </td>
                  <td className="td whitespace-nowrap">{r.platform_or_method || "—"}</td>
                  <td className="td whitespace-nowrap">{r.category}</td>
                  <td className="td whitespace-nowrap">
                    <SentimentPill sentiment={r.sentiment} />
                  </td>
                  <td className="td max-w-xl leading-relaxed">
                    <Highlighted text={r.body_text} keywords={r.keywords} phrase={phrase} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between border-t border-gray-200 px-5 py-3 text-xs text-gray-500 dark:border-slate-800 dark:text-slate-400">
          <span className="tabular-nums">
            Page {safePage + 1} of {pageCount}
          </span>
          <div className="flex items-center gap-1">
            <button
              className="btn-ghost p-1.5 disabled:opacity-40"
              disabled={safePage === 0}
              onClick={() => setPage(Math.max(0, safePage - 1))}
              aria-label="Previous page"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              className="btn-ghost p-1.5 disabled:opacity-40"
              disabled={safePage >= pageCount - 1}
              onClick={() => setPage(Math.min(pageCount - 1, safePage + 1))}
              aria-label="Next page"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

function ChartCard({
  title,
  subtitle,
  children,
  className = "",
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`card p-5 ${className}`}>
      <div className="mb-4">
        <h3 className="text-sm font-semibold text-gray-900 dark:text-white">{title}</h3>
        {subtitle && <p className="mt-0.5 text-xs text-gray-500 dark:text-slate-400">{subtitle}</p>}
      </div>
      {children}
    </section>
  );
}

function InsightList({
  title,
  tone,
  items,
  unit,
  empty,
}: {
  title: string;
  tone: "positive" | "negative";
  items: { phrase: string; count: number }[];
  unit: string;
  empty: string;
}) {
  const accent = tone === "positive" ? "bg-emerald-500" : "bg-red-500";
  const text = tone === "positive" ? "text-emerald-700 dark:text-emerald-300" : "text-red-700 dark:text-red-300";
  return (
    <section className="card p-5">
      <h3 className={`text-sm font-semibold ${text}`}>{title}</h3>
      {items.length === 0 ? (
        <p className="mt-4 text-sm text-gray-400 dark:text-slate-500">{empty}</p>
      ) : (
        <ol className="mt-4 space-y-3">
          {items.slice(0, 3).map((it, i) => (
            <li key={it.phrase} className="flex items-center gap-3">
              <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-semibold text-white ${accent}`}>
                {i + 1}
              </span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium capitalize text-gray-900 dark:text-slate-100">{it.phrase}</div>
                <div className="text-xs text-gray-500 dark:text-slate-400 tabular-nums">
                  {it.count} {unit}
                </div>
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function FilterChip({ label, onClear }: { label: string; onClear: () => void }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-xs font-medium text-gray-800 shadow-sm ring-1 ring-brand-200 dark:bg-slate-900 dark:text-slate-100 dark:ring-brand-900/60">
      {label}
      <button onClick={onClear} className="rounded-full p-0.5 text-gray-400 hover:text-gray-700 dark:hover:text-white" aria-label="Remove filter">
        <X className="h-3 w-3" />
      </button>
    </span>
  );
}

function LegendStat({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div>
      <div className={`text-base font-semibold tabular-nums ${color}`}>{value}%</div>
      <div className="text-[11px] text-gray-500 dark:text-slate-400">{label}</div>
    </div>
  );
}

export function SentimentPill({ sentiment }: { sentiment: Sentiment }) {
  const styles: Record<Sentiment, string> = {
    positive: "bg-emerald-50 text-emerald-700 ring-emerald-600/15 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-500/20",
    neutral: "bg-gray-100 text-gray-600 ring-gray-500/15 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-500/20",
    negative: "bg-red-50 text-red-700 ring-red-600/15 dark:bg-red-950/60 dark:text-red-300 dark:ring-red-500/20",
  };
  return (
    <span className={`pill ring-1 ring-inset capitalize ${styles[sentiment]}`}>{sentiment}</span>
  );
}

function escapeRegExp(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const MARK_TONE = {
  phrase: "rounded px-0.5 bg-brand-200/80 text-brand-900 dark:bg-brand-500/40 dark:text-brand-50",
  positive: "rounded px-0.5 bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200",
  negative: "rounded px-0.5 bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-200",
} as const;

/**
 * Renders quote text with the active phrase (brand) and sentiment trigger words
 * highlighted: positive in subtle emerald, negative in subtle rose.
 */
function Highlighted({ text, keywords, phrase }: { text: string; keywords: string[]; phrase: string | null }) {
  const toneOf = new Map<string, keyof typeof MARK_TONE>();
  for (const k of keywords) {
    const term = k.trim().toLowerCase();
    const tone = triggerPolarity(term);
    if (term && tone) toneOf.set(term, tone);
  }
  if (phrase) toneOf.set(phrase.toLowerCase(), "phrase");
  if (toneOf.size === 0 || !text) return <span className="text-gray-700 dark:text-slate-300">{text}</span>;

  const terms = [...toneOf.keys()].sort((a, b) => b.length - a.length);
  // Whole-word matches only, so "fast" does not highlight inside "breakfast".
  // Plain \b is used instead of lookbehind, which older mobile Safari cannot parse.
  const re = new RegExp(`(\\b(?:${terms.map(escapeRegExp).join("|")})\\b)`, "gi");
  const parts = text.split(re);
  return (
    <span className="text-gray-700 dark:text-slate-300">
      {parts.map((part, i) => {
        if (i % 2 === 0) return <Fragment key={i}>{part}</Fragment>;
        const tone = toneOf.get(part.toLowerCase()) ?? "phrase";
        return (
          <mark key={i} className={`${MARK_TONE[tone]} text-inherit`}>
            {part}
          </mark>
        );
      })}
    </span>
  );
}

