"use client";

import { useEffect, useState, type FormEvent } from "react";
import { CheckCircle2, Clock, Loader2, MessageSquareText, RefreshCw, Send, X } from "lucide-react";
import type { ChangeCategory, ViewerChangeRequest } from "@/lib/types";
import { CHANGE_CATEGORIES, EMAIL_RE } from "@/lib/viewer";
import { getSupabase } from "@/lib/supabase";
import * as api from "@/lib/api";
import { formatDateTime, timeAgo } from "@/lib/format";
import { StatusBadge } from "./admin-inbox";

const CATEGORY_HINT: Record<ChangeCategory, string> = {
  "Data Update": "A number or record looks out of date or wrong.",
  "Filter / Scope": "The filter, date range, or scope should be different.",
  "Note Correction": "The analyst takeaway or a label needs correcting.",
  "Add New Dataset": "You would like another dataset included.",
};

/* ------------------------------------------------------------------ */
/* Request a Change                                                    */
/* ------------------------------------------------------------------ */

export function RequestChangeModal({
  open,
  onClose,
  token,
  pin,
  defaultName,
  defaultEmail,
  onSubmitted,
}: {
  open: boolean;
  onClose: () => void;
  token: string;
  pin: string | null;
  defaultName: string;
  defaultEmail: string;
  onSubmitted: (request: ViewerChangeRequest, email: string) => void;
}) {
  const [name, setName] = useState(defaultName);
  const [email, setEmail] = useState(defaultEmail);
  const [category, setCategory] = useState<ChangeCategory>("Data Update");
  const [change, setChange] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  // Re-sync the auto-filled identity each time the modal opens.
  useEffect(() => {
    if (!open) return;
    setName(defaultName);
    setEmail(defaultEmail);
    setError(null);
    setDone(false);
  }, [open, defaultName, defaultEmail]);

  if (!open) return null;

  const changeValid = change.trim().length >= 10;

  async function submit(e: FormEvent) {
    e.preventDefault();
    const sb = getSupabase();
    if (!sb) return;
    if (!name.trim()) return setError("Please enter your name.");
    if (!EMAIL_RE.test(email.trim())) return setError("Please enter a valid email address.");
    if (!changeValid) return setError("Describe the requested change in at least 10 characters.");
    setSubmitting(true);
    setError(null);
    try {
      const request = await api.submitChangeRequest(sb, {
        token,
        pin,
        name: name.trim(),
        email: email.trim().toLowerCase(),
        category,
        change: change.trim(),
      });
      onSubmitted(request, email.trim().toLowerCase());
      setDone(true);
      setChange("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send your request. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-gray-900/40 p-0 backdrop-blur-sm sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label="Request a change">
      <div className="card flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-b-none sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-gray-200 px-5 py-4 dark:border-slate-800">
          <div>
            <h2 className="text-base font-semibold text-gray-900 dark:text-white">Request a Change</h2>
            <p className="text-xs text-gray-500 dark:text-slate-400">The analyst reviews each request and replies here.</p>
          </div>
          <button onClick={onClose} className="btn-ghost p-2" aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>

        {done ? (
          <div className="flex flex-col items-center gap-3 px-6 py-12 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400">
              <CheckCircle2 className="h-6 w-6" />
            </span>
            <h3 className="text-base font-semibold text-gray-900 dark:text-white">Request sent</h3>
            <p className="max-w-sm text-sm text-gray-500 dark:text-slate-400">
              It is now Pending Review. Open Change Requests to see the response when it arrives.
            </p>
            <button onClick={onClose} className="btn-primary mt-2">Done</button>
          </div>
        ) : (
          <form onSubmit={submit} className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="rc-name">Your name</label>
                <input id="rc-name" className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} required />
              </div>
              <div>
                <label className="label" htmlFor="rc-email">Work email</label>
                <input id="rc-email" type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={254} required />
              </div>
            </div>

            <fieldset>
              <legend className="label">What kind of change?</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {CHANGE_CATEGORIES.map((c) => (
                  <label
                    key={c}
                    className={`cursor-pointer rounded-xl border px-3.5 py-3 transition ${
                      category === c
                        ? "border-brand-500 bg-brand-50 ring-1 ring-brand-500 dark:border-brand-500 dark:bg-brand-950/50"
                        : "border-gray-200 hover:border-gray-300 dark:border-slate-800 dark:hover:border-slate-700"
                    }`}
                  >
                    <input
                      type="radio"
                      name="category"
                      value={c}
                      checked={category === c}
                      onChange={() => setCategory(c)}
                      className="sr-only"
                    />
                    <span className="block text-sm font-medium text-gray-900 dark:text-white">{c}</span>
                    <span className="mt-0.5 block text-xs text-gray-500 dark:text-slate-400">{CATEGORY_HINT[c]}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            <div>
              <label className="label" htmlFor="rc-change">Describe the change</label>
              <textarea
                id="rc-change"
                rows={4}
                className="input"
                value={change}
                onChange={(e) => setChange(e.target.value)}
                maxLength={2000}
                placeholder="For example: The March revenue total should include the Enterprise renewals."
              />
              <p className={`mt-1 text-xs ${changeValid || change.length === 0 ? "text-gray-500 dark:text-slate-400" : "text-amber-600 dark:text-amber-400"}`}>
                {change.trim().length}/10+ characters
              </p>
            </div>

            {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">{error}</p>}

            <div className="flex justify-end gap-2 border-t border-gray-200 pt-4 dark:border-slate-800">
              <button type="button" onClick={onClose} className="btn-ghost">Cancel</button>
              <button type="submit" disabled={submitting || !changeValid} className="btn-primary">
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                Send request
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Change Requests drawer (viewer's own requests)                      */
/* ------------------------------------------------------------------ */

export function ChangeRequestsDrawer({
  open,
  onClose,
  requests,
  loading,
  error,
  initialEmail,
  onLookup,
}: {
  open: boolean;
  onClose: () => void;
  requests: ViewerChangeRequest[];
  loading: boolean;
  error: string | null;
  initialEmail: string;
  onLookup: (email: string) => void;
}) {
  const [email, setEmail] = useState(initialEmail);
  useEffect(() => {
    if (open) setEmail(initialEmail);
  }, [open, initialEmail]);

  if (!open) return null;
  const emailValid = EMAIL_RE.test(email.trim());
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-gray-900/40 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Change requests">
      <button type="button" className="absolute inset-0 cursor-default" aria-label="Close" onClick={onClose} />
      <div className="relative flex h-full w-full max-w-md flex-col bg-white shadow-2xl dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-gray-200 px-5 py-4 dark:border-slate-800">
          <div>
            <h2 className="text-base font-semibold text-gray-900 dark:text-white">Change Requests</h2>
            <p className="text-xs text-gray-500 dark:text-slate-400">Your requests and the analyst&apos;s responses.</p>
          </div>
          <button onClick={onClose} className="btn-ghost p-2" aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="border-b border-gray-200 px-5 py-4 dark:border-slate-800">
          <label className="label" htmlFor="rq-email">Email used for your requests</label>
          <div className="flex gap-2">
            <input
              id="rq-email"
              type="email"
              className="input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@company.com"
            />
            <button onClick={() => onLookup(email.trim().toLowerCase())} disabled={loading || !emailValid} className="btn-secondary shrink-0">
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              Show
            </button>
          </div>
          {error && <p className="mt-2 text-xs text-red-600 dark:text-red-400">{error}</p>}
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-5">
          {requests.length === 0 && (
            <div className="flex flex-col items-center py-16 text-center text-sm text-gray-500 dark:text-slate-400">
              <MessageSquareText className="mb-3 h-8 w-8 text-gray-300 dark:text-slate-600" />
              You have not requested any changes for this brief yet.
            </div>
          )}
          {requests.map((r) => (
            <article key={r.id} className="rounded-xl border border-gray-200 p-4 dark:border-slate-800">
              <div className="flex items-start justify-between gap-3">
                <span className="pill bg-gray-100 text-gray-700 dark:bg-slate-800 dark:text-slate-300">{r.request_category}</span>
                <StatusBadge status={r.status} />
              </div>
              <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-gray-800 dark:text-slate-200">{r.requested_change}</p>
              <div className="mt-3 flex items-center gap-1.5 text-xs text-gray-500 dark:text-slate-400" title={formatDateTime(r.created_at)}>
                <Clock className="h-3.5 w-3.5" /> Sent {timeAgo(r.created_at)}
              </div>
              {r.status !== "pending" && (
                <div className="mt-3 rounded-lg bg-gray-50 px-3 py-2.5 dark:bg-slate-800/60">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-gray-500 dark:text-slate-400">Analyst response</div>
                  <p className="mt-1 text-sm text-gray-800 dark:text-slate-200">{r.admin_response || "No response added."}</p>
                  {r.reviewed_at && <div className="mt-1 text-xs text-gray-500 dark:text-slate-400">{formatDateTime(r.reviewed_at)}</div>}
                </div>
              )}
            </article>
          ))}
        </div>
      </div>
    </div>
  );
}
