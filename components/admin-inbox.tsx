"use client";

import { useState } from "react";
import { Bell, CheckCircle2, ChevronDown, Clock, Loader2, MessageSquareText, X, XCircle } from "lucide-react";
import type { Analysis, ChangeRequest, ChangeStatus } from "@/lib/types";
import { getSupabase } from "@/lib/supabase";
import * as api from "@/lib/api";
import { formatDateTime, timeAgo } from "@/lib/format";

type Filter = "pending" | "all";

const MIN_REASON = 10;

/** One-click, polite starting points. The admin can edit them before saving. */
const TEMPLATES: { label: string; text: string }[] = [
  {
    label: "Applied",
    text: "Thank you for flagging this. We reviewed it and have applied the change to this brief.",
  },
  {
    label: "Keeping current data",
    text: "Thank you for the suggestion. After review we are keeping the current data for this brief, and we appreciate you raising it.",
  },
  {
    label: "Next refresh",
    text: "Thanks for your patience. We have noted this and will include it in the next data refresh.",
  },
];

export function NotificationBell({ pending, onOpen }: { pending: number; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="btn-ghost relative p-2"
      aria-label={`Inbox, ${pending} pending change request${pending === 1 ? "" : "s"}`}
      title="Change request inbox"
    >
      <Bell className="h-4 w-4" />
      {pending > 0 && (
        <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-semibold leading-none text-white tabular-nums ring-2 ring-white dark:ring-slate-900">
          {pending > 9 ? "9+" : pending}
        </span>
      )}
    </button>
  );
}

export function AdminInbox({
  open,
  requests,
  analyses,
  onClose,
  onChanged,
}: {
  open: boolean;
  requests: ChangeRequest[];
  analyses: Analysis[];
  onClose: () => void;
  onChanged: () => void;
}) {
  const [filter, setFilter] = useState<Filter>("pending");
  if (!open) return null;

  const titleFor = (id: string) => analyses.find((a) => a.id === id)?.title ?? "Unknown brief";
  const list = filter === "pending" ? requests.filter((r) => r.status === "pending") : requests;
  const pendingCount = requests.filter((r) => r.status === "pending").length;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-gray-900/40 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Change request inbox">
      <button type="button" className="absolute inset-0 cursor-default" aria-label="Close inbox" onClick={onClose} />
      <div className="relative flex h-full w-full max-w-xl flex-col bg-white shadow-2xl dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-gray-200 px-5 py-4 dark:border-slate-800">
          <div>
            <h2 className="text-base font-semibold text-gray-900 dark:text-white">Change request inbox</h2>
            <p className="text-xs text-gray-500 dark:text-slate-400">{pendingCount} awaiting review</p>
          </div>
          <button onClick={onClose} className="btn-ghost p-2" aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex gap-1 border-b border-gray-200 px-5 pt-3 dark:border-slate-800">
          {(
            [
              ["pending", `Pending (${pendingCount})`],
              ["all", `All (${requests.length})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setFilter(key)}
              className={`-mb-px border-b-2 px-3 pb-2.5 text-sm font-medium transition ${
                filter === key
                  ? "border-brand-600 text-brand-700 dark:border-brand-400 dark:text-brand-300"
                  : "border-transparent text-gray-500 hover:text-gray-700 dark:text-slate-400 dark:hover:text-slate-200"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-5">
          {list.length === 0 && (
            <div className="flex flex-col items-center py-16 text-center text-sm text-gray-500 dark:text-slate-400">
              <MessageSquareText className="mb-3 h-8 w-8 text-gray-300 dark:text-slate-600" />
              {filter === "pending" ? "No pending change requests. You are all caught up." : "No change requests yet."}
            </div>
          )}
          {list.map((r) => (
            <RequestCard key={r.id} request={r} briefTitle={titleFor(r.analysis_id)} onChanged={onChanged} />
          ))}
        </div>
      </div>
    </div>
  );
}

function RequestCard({
  request,
  briefTitle,
  onChanged,
}: {
  request: ChangeRequest;
  briefTitle: string;
  onChanged: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [decision, setDecision] = useState<Exclude<ChangeStatus, "pending"> | null>(null);
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [local, setLocal] = useState<ChangeRequest>(request);

  const pending = local.status === "pending";
  const trimmed = reason.trim();
  const reasonValid = trimmed.length >= MIN_REASON;

  async function save() {
    if (!decision) return;
    if (!reasonValid) {
      setError(`Please add a brief, polite reason (at least ${MIN_REASON} characters).`);
      return;
    }
    const sb = getSupabase();
    if (!sb) return;
    setSaving(true);
    setError(null);
    try {
      await api.reviewChangeRequest(sb, local.id, decision, trimmed);
      setLocal({
        ...local,
        status: decision,
        admin_response: trimmed,
        reviewed_at: new Date().toISOString(),
      });
      setDecision(null);
      setReason("");
      setExpanded(false);
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save your response.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <article className="rounded-xl border border-gray-200 bg-white p-4 shadow-card dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold text-gray-900 dark:text-white">{local.requester_name}</div>
          <div className="truncate text-xs text-gray-500 dark:text-slate-400">{local.requester_email}</div>
        </div>
        <StatusBadge status={local.status} />
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
        <span className="pill bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300">{local.request_category}</span>
        <span className="truncate text-gray-500 dark:text-slate-400">Brief: {briefTitle}</span>
      </div>

      <p className="mt-3 whitespace-pre-wrap rounded-lg bg-gray-50 px-3 py-2.5 text-sm leading-relaxed text-gray-800 dark:bg-slate-800/60 dark:text-slate-200">
        {local.requested_change}
      </p>

      <div className="mt-3 flex items-center gap-1.5 text-xs text-gray-500 dark:text-slate-400" title={formatDateTime(local.created_at)}>
        <Clock className="h-3.5 w-3.5" />
        Submitted {timeAgo(local.created_at)} · {formatDateTime(local.created_at)}
      </div>

      {!pending && (
        <div className="mt-3 rounded-lg border border-gray-200 px-3 py-2.5 text-sm dark:border-slate-800">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-gray-500 dark:text-slate-400">Your response</div>
          <p className="mt-1 text-gray-800 dark:text-slate-200">{local.admin_response || "No response recorded."}</p>
          {local.reviewed_at && (
            <div className="mt-1 text-xs text-gray-500 dark:text-slate-400">Reviewed {formatDateTime(local.reviewed_at)}</div>
          )}
        </div>
      )}

      {pending && !expanded && (
        <div className="mt-4 flex gap-2">
          <button
            onClick={() => {
              setDecision("approved");
              setExpanded(true);
            }}
            className="btn-primary flex-1"
          >
            <CheckCircle2 className="h-4 w-4" /> Approve
          </button>
          <button
            onClick={() => {
              setDecision("rejected");
              setExpanded(true);
            }}
            className="btn-secondary flex-1"
          >
            <XCircle className="h-4 w-4" /> Decline
          </button>
        </div>
      )}

      {pending && expanded && (
        <div className="mt-4 space-y-3 border-t border-gray-200 pt-4 dark:border-slate-800">
          <div className="flex gap-2">
            {(["approved", "rejected"] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDecision(d)}
                className={`flex-1 rounded-lg border px-3 py-2 text-sm font-medium transition ${
                  decision === d
                    ? d === "approved"
                      ? "border-emerald-500 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
                      : "border-red-400 bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300"
                    : "border-gray-200 text-gray-600 hover:bg-gray-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800/60"
                }`}
              >
                {d === "approved" ? "Approve" : "Decline"}
              </button>
            ))}
          </div>

          <div>
            <div className="mb-1.5 text-xs font-medium text-gray-500 dark:text-slate-400">Quick templates</div>
            <div className="flex flex-wrap gap-1.5">
              {TEMPLATES.map((t) => (
                <button
                  key={t.label}
                  type="button"
                  title={t.text}
                  onClick={() => setReason(t.text)}
                  className="rounded-full border border-gray-200 bg-white px-2.5 py-1 text-xs text-gray-700 transition hover:border-brand-300 hover:text-brand-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-brand-700 dark:hover:text-brand-300"
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="label" htmlFor={`reason-${local.id}`}>Reason for the requester (required)</label>
            <textarea
              id={`reason-${local.id}`}
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="input"
              placeholder="Write a short, polite explanation the viewer will see."
            />
            <p className={`mt-1 text-xs ${reasonValid || reason.length === 0 ? "text-gray-500 dark:text-slate-400" : "text-amber-600 dark:text-amber-400"}`}>
              {trimmed.length}/{MIN_REASON}+ characters
            </p>
          </div>

          {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}

          <div className="flex gap-2">
            <button
              onClick={save}
              disabled={saving || !decision || !reasonValid}
              className={decision === "rejected" ? "btn-danger flex-1" : "btn-primary flex-1"}
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <ChevronDown className="h-4 w-4 rotate-180" />}
              {decision === "rejected" ? "Save decline" : "Save approval"}
            </button>
            <button
              onClick={() => {
                setExpanded(false);
                setDecision(null);
                setReason("");
                setError(null);
              }}
              className="btn-ghost"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </article>
  );
}

function StatusBadge({ status }: { status: ChangeStatus }) {
  const map: Record<ChangeStatus, string> = {
    pending: "bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:ring-amber-900/60",
    approved: "bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:ring-emerald-900/60",
    rejected: "bg-red-50 text-red-700 ring-red-200 dark:bg-red-950/50 dark:text-red-300 dark:ring-red-900/60",
  };
  const label: Record<ChangeStatus, string> = {
    pending: "Pending Review",
    approved: "Approved",
    rejected: "Declined",
  };
  return (
    <span className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${map[status]}`}>
      {label[status]}
    </span>
  );
}

export { StatusBadge };
