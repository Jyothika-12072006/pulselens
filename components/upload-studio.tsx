"use client";

import { useMemo, useRef, useState, type DragEvent } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FileUp,
  Loader2,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import type { ColumnRole, DatasetType, ParsedCSV, QualitySummary } from "@/lib/types";
import {
  auditHealth,
  cleanRecords,
  detectColumnRoles,
  mapRows,
  parseCSV,
} from "@/lib/csv";
import { getSupabase } from "@/lib/supabase";
import * as api from "@/lib/api";

const ROLE_OPTIONS: { value: ColumnRole; label: string }[] = [
  { value: "date", label: "Date" },
  { value: "value", label: "Rating / Amount" },
  { value: "platform", label: "Platform / Method" },
  { value: "category", label: "Category" },
  { value: "text", label: "Text / Review" },
  { value: "ignore", label: "Ignore column" },
];

const REVIEW_HINT = /(rating|score|star|review)/i;

export function UploadStudio({
  onClose,
  onSaved,
}: {
  onClose: () => void;
  onSaved: (id: string) => void;
}) {
  const [step, setStep] = useState<"input" | "mapping">("input");
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [parsed, setParsed] = useState<ParsedCSV | null>(null);
  const [roles, setRoles] = useState<ColumnRole[]>([]);
  const [title, setTitle] = useState("");
  const [company, setCompany] = useState("");
  const [datasetType, setDatasetType] = useState<DatasetType>("reviews");
  const [analystNote, setAnalystNote] = useState("");
  const [pasteText, setPasteText] = useState("");
  const [saving, setSaving] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const raw = useMemo(() => (parsed ? mapRows(parsed, roles) : []), [parsed, roles]);
  const health = useMemo(() => auditHealth(raw), [raw]);
  const cleaned = useMemo(() => cleanRecords(raw, datasetType), [raw, datasetType]);

  function ingest(text: string, fallbackName?: string) {
    const result = parseCSV(text);
    if (result.headers.length === 0 || result.rows.length === 0) {
      setError("No rows found. Make sure your CSV has a header row and at least one data row.");
      return;
    }
    const detected = detectColumnRoles(result.headers, result.rows);
    setParsed(result);
    setRoles(detected);
    if (!title) {
      setTitle(fallbackName ? fallbackName.replace(/\.[^.]+$/, "") : result.headers[0]);
    }
    if (!REVIEW_HINT.test(result.headers[detected.indexOf("value")] ?? "")) {
      setDatasetType("personal");
    } else {
      setDatasetType("reviews");
    }
    setError(null);
    setStep("mapping");
  }

  async function handleFile(file: File) {
    setBusy(true);
    setError(null);
    try {
      const text = await file.text();
      ingest(text, file.name);
    } catch {
      setError("Could not read that file. Try pasting the CSV text instead.");
    } finally {
      setBusy(false);
    }
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleFile(file);
  }

  function updateRole(index: number, role: ColumnRole) {
    setRoles((prev) => {
      const next = [...prev];
      // Keep only one column per exclusive role: clear previous holder.
      if (role !== "ignore") {
        const existing = next.indexOf(role);
        if (existing >= 0) next[existing] = "ignore";
      }
      next[index] = role;
      return next;
    });
  }

  function buildQualitySummary(): QualitySummary {
    return {
      healthScore: health.score,
      totalRows: health.totalRows,
      duplicatesRemoved: health.duplicates,
      missingValuesFixed: health.missingValues + health.blankText,
      whitespaceFixed: health.messyWhitespace,
      blankRowsRemoved: health.blankText,
      cleanedRows: cleaned.records.length,
    };
  }

  async function save() {
    const sb = getSupabase();
    if (!sb) {
      setError("Demo mode: connect Supabase to save analyses.");
      return;
    }
    if (!parsed || cleaned.records.length === 0) {
      setError("Nothing to save — clean rows are empty.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const analysis = await api.createAnalysis(sb, {
        title: title.trim() || "Untitled Analysis",
        company_name: company.trim(),
        dataset_type: datasetType,
        analyst_note: analystNote.trim(),
        quality_summary: buildQualitySummary(),
        rows: cleaned.records,
      });
      onSaved(analysis.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to save analysis.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-gray-900/60 p-4 backdrop-blur-sm sm:p-8">
      <div className="card w-full max-w-5xl">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-gray-200 px-6 py-4 dark:border-slate-800">
          <div>
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white">Upload &amp; Auto-Clean Studio</h2>
            <p className="text-sm text-gray-500 dark:text-slate-400">
              {step === "input"
                ? "Drop a CSV file or paste raw reviews to begin."
                : "Confirm the column mapping, review data health, then clean and save."}
            </p>
          </div>
          <button onClick={onClose} className="btn-ghost -mr-2 -mt-1 p-2">
            <X className="h-5 w-5" />
          </button>
        </div>

        {step === "input" ? (
          <div className="p-6">
            <div className="grid gap-5 lg:grid-cols-2">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={onDrop}
                className={`flex min-h-[280px] cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-8 text-center transition ${
                  dragging
                    ? "border-brand-500 bg-brand-50 dark:bg-brand-950/30"
                    : "border-gray-300 hover:border-brand-400 hover:bg-gray-50 dark:border-slate-700 dark:hover:border-brand-500 dark:hover:bg-slate-800/40"
                }`}
                onClick={() => fileInput.current?.click()}
              >
                <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 dark:bg-brand-950/60 dark:text-brand-400">
                  {busy ? <Loader2 className="h-7 w-7 animate-spin" /> : <FileUp className="h-7 w-7" />}
                </span>
                <p className="text-sm font-medium text-gray-900 dark:text-white">
                  Drag &amp; drop your CSV here
                </p>
                <p className="mt-1 text-xs text-gray-500 dark:text-slate-400">
                  or click to browse · .csv, .txt
                </p>
                <input
                  ref={fileInput}
                  type="file"
                  accept=".csv,.txt,text/csv,text/plain"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleFile(f);
                    e.target.value = "";
                  }}
                />
              </div>

              <div>
                <label className="label">Paste Raw CSV / Reviews</label>
                <textarea
                  value={pasteText}
                  onChange={(e) => setPasteText(e.target.value)}
                  rows={10}
                  placeholder={
                    "date,rating,platform,category,text\n" +
                    "2026-12-01,5,Play Store,Onboarding,\"Absolutely love the new dashboard\"\n" +
                    "2026-12-02,2,App Store,Performance,\"App crashes on export\""
                  }
                  className="input font-mono text-xs leading-relaxed"
                />
                <button
                  onClick={() => ingest(pasteText)}
                  disabled={!pasteText.trim() || busy}
                  className="btn-primary mt-3 w-full"
                >
                  <Upload className="h-4 w-4" />
                  Parse Pasted Data
                </button>
                <div className="mt-3 rounded-lg bg-gray-50 px-3.5 py-3 text-xs leading-relaxed text-gray-500 dark:bg-slate-800/60 dark:text-slate-400">
                  Expected columns: <strong>date</strong>, <strong>rating/amount</strong>,{" "}
                  <strong>platform/method</strong>, <strong>category</strong>,{" "}
                  <strong>text</strong>. Columns are auto-detected and remappable.
                </div>
              </div>
            </div>
            {error && <ErrorNote message={error} />}
          </div>
        ) : (
          <div className="p-6">
            {/* Meta + mapping */}
            <div className="grid gap-5 lg:grid-cols-2">
              <div className="space-y-4">
                <div>
                  <label className="label">Analysis title</label>
                  <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} />
                </div>
                <div>
                  <label className="label">Company name (optional for personal trackers)</label>
                  <input
                    className="input"
                    value={company}
                    onChange={(e) => setCompany(e.target.value)}
                    placeholder="Acme SaaS"
                  />
                </div>
                <div>
                  <label className="label">Dataset type</label>
                  <div className="grid grid-cols-2 gap-2">
                    {(["reviews", "personal"] as const).map((t) => (
                      <button
                        key={t}
                        onClick={() => setDatasetType(t)}
                        className={`rounded-lg border px-3 py-2 text-sm font-medium transition ${
                          datasetType === t
                            ? "border-brand-500 bg-brand-50 text-brand-700 dark:bg-brand-950/50 dark:text-brand-200"
                            : "border-gray-200 text-gray-600 hover:bg-gray-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                        }`}
                      >
                        {t === "reviews" ? "Company reviews" : "Personal tracker"}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="label">Analyst key takeaway (optional)</label>
                  <textarea
                    className="input"
                    rows={3}
                    value={analystNote}
                    onChange={(e) => setAnalystNote(e.target.value)}
                    placeholder="One or two sentences summarizing the insight."
                  />
                </div>

                {/* Health score */}
                <div className="rounded-xl border border-gray-200 p-4 dark:border-slate-800">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-gray-900 dark:text-white">
                      Data Health Score
                    </span>
                    <span
                      className={`text-2xl font-semibold tabular-nums ${
                        health.score >= 80
                          ? "text-emerald-600 dark:text-emerald-400"
                          : health.score >= 50
                          ? "text-amber-600 dark:text-amber-400"
                          : "text-red-600 dark:text-red-400"
                      }`}
                    >
                      {health.score}%
                    </span>
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-gray-200 dark:bg-slate-800">
                    <div
                      className={`h-full rounded-full transition-all ${
                        health.score >= 80
                          ? "bg-emerald-500"
                          : health.score >= 50
                          ? "bg-amber-500"
                          : "bg-red-500"
                      }`}
                      style={{ width: `${health.score}%` }}
                    />
                  </div>
                  <ul className="mt-3 space-y-1.5">
                    {health.issues.map((issue) => (
                      <li
                        key={issue}
                        className="flex items-start gap-2 text-xs text-gray-600 dark:text-slate-400"
                      >
                        {issue.startsWith("No issues") ? (
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                        ) : (
                          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
                        )}
                        {issue}
                      </li>
                    ))}
                  </ul>
                  <div className="mt-3 grid grid-cols-3 gap-2 border-t border-gray-100 pt-3 text-center dark:border-slate-800">
                    <Stat label="Raw rows" value={health.totalRows} />
                    <Stat label="Duplicates" value={health.duplicates} />
                    <Stat label="Clean rows" value={cleaned.records.length} />
                  </div>
                </div>
              </div>

              <div>
                <label className="label">Column mapping</label>
                <div className="space-y-2">
                  {parsed!.headers.map((h, i) => (
                    <div key={`${h}-${i}`} className="flex items-center gap-3">
                      <span className="w-32 truncate text-sm text-gray-700 dark:text-slate-300" title={h}>
                        {h}
                      </span>
                      <select
                        value={roles[i]}
                        onChange={(e) => updateRole(i, e.target.value as ColumnRole)}
                        className="input flex-1 py-1.5 text-xs"
                      >
                        {ROLE_OPTIONS.map((o) => (
                          <option key={o.value} value={o.value}>
                            {o.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>

                <label className="label mt-5">Preview (first 8 rows)</label>
                <div className="overflow-x-auto rounded-xl border border-gray-200 dark:border-slate-800">
                  <table className="min-w-full divide-y divide-gray-200 dark:divide-slate-800">
                    <thead className="bg-gray-50 dark:bg-slate-800/60">
                      <tr>
                        <th className="th">Date</th>
                        <th className="th">Value</th>
                        <th className="th">Platform</th>
                        <th className="th">Category</th>
                        <th className="th">Text</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 dark:divide-slate-800">
                      {raw.slice(0, 8).map((r, i) => (
                        <tr key={i}>
                          <td className="td whitespace-nowrap tabular-nums">{r.date ?? "—"}</td>
                          <td className="td tabular-nums">{r.value ?? "—"}</td>
                          <td className="td">{r.platform || "—"}</td>
                          <td className="td">{r.category}</td>
                          <td className="td max-w-[220px] truncate" title={r.text}>
                            {r.text || <span className="text-gray-400">(blank)</span>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {error && <ErrorNote message={error} />}

            <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-between">
              <button
                onClick={() => {
                  setStep("input");
                  setParsed(null);
                  setRoles([]);
                }}
                className="btn-secondary"
              >
                ← Upload a different file
              </button>
              <div className="flex gap-2">
                <button onClick={onClose} className="btn-ghost">
                  Cancel
                </button>
                <button
                  onClick={save}
                  disabled={saving || cleaned.records.length === 0}
                  className="btn-primary"
                >
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                  Clean &amp; Save to Supabase ({cleaned.records.length} rows)
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <div className="text-lg font-semibold tabular-nums text-gray-900 dark:text-white">{value}</div>
      <div className="text-[11px] text-gray-500 dark:text-slate-400">{label}</div>
    </div>
  );
}

function ErrorNote({ message }: { message: string }) {
  return (
    <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
      <Trash2 className="mt-0.5 h-4 w-4 shrink-0" />
      <span>{message}</span>
    </div>
  );
}
