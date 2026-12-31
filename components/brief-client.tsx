"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowRight, Loader2, Lock, MessageSquarePlus, MessagesSquare, Printer, Quote, ShieldAlert, UserCheck } from "lucide-react";
import type { PublicBrief, ViewerChangeRequest } from "@/lib/types";
import { getSupabase, isSupabaseConfigured } from "@/lib/supabase";
import * as api from "@/lib/api";
import { getDemoBrief } from "@/lib/demo-data";
import { formatDate } from "@/lib/format";
import { buildPainPoints, buildStrengths } from "@/lib/analytics";
import {
  EMAIL_RE,
  clearViewer,
  companyFromEmail,
  detectDeviceType,
  loadViewer,
  saveViewer,
  type ViewerIdentity,
} from "@/lib/viewer";
import { InsightBoard } from "./insight-board";
import { ThemeToggle } from "./ThemeToggle";
import { ChangeRequestsDrawer, RequestChangeModal } from "./brief-requests";

const PIN_RE = /^\d{4}$/;

/** What a visitor has unlocked with. Empty strings mean "no identity / no PIN". */
const NO_ACCESS: ViewerIdentity = { name: "", email: "", company: "", pin: "" };

/**
 * Opens a brief. The visitor identity is sent only when a name and email are
 * present, so the server logs a view for identified visitors only.
 */
async function openBrief(token: string, access: ViewerIdentity): Promise<PublicBrief> {
  const sb = getSupabase();
  if (!sb) throw new Error("Supabase is not configured.");
  const name = access.name.trim();
  const email = access.email.trim().toLowerCase();
  const identity =
    name && EMAIL_RE.test(email)
      ? { name, email, company: access.company, device: detectDeviceType() }
      : null;
  return api.fetchPublicBrief(sb, token, access.pin || null, identity);
}

export function BriefClient({ token }: { token: string }) {
  const [brief, setBrief] = useState<PublicBrief | null>(null);
  const [access, setAccess] = useState<ViewerIdentity | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [requests, setRequests] = useState<ViewerChangeRequest[]>([]);
  const [requestsLoading, setRequestsLoading] = useState(false);
  const [requestsError, setRequestsError] = useState<string | null>(null);
  const [drawerEmail, setDrawerEmail] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const started = useRef(false);
  const demo = !isSupabaseConfigured;

  // Gate form state (only the fields the brief asks for are shown)
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [pin, setPin] = useState("");
  const [checkinError, setCheckinError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    (async () => {
      try {
        const sb = getSupabase();
        if (!sb) {
          const data = getDemoBrief(null);
          const isDemoToken = data.analysis?.share_token === token || token === "demotoken000000000000";
          setBrief(isDemoToken ? { ...data, requires_checkin: false, requires_pin: false } : { found: false });
          return;
        }

        // One call. With both toggles off this opens the brief immediately and counts the view.
        // A remembered visitor (this tab only) is re-admitted the same way.
        const remembered = loadViewer(token);
        const data = await openBrief(token, remembered ?? NO_ACCESS);
        if (data.found && !data.requires_checkin) {
          const current = remembered ?? NO_ACCESS;
          setAccess(current);
          setDrawerEmail(current.email);
          setBrief(data);
          return;
        }

        if (remembered) {
          clearViewer(token);
          setCheckinError(data.pin_invalid ? "The PIN has changed. Enter the current PIN." : null);
        }
        setBrief(data);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not load this brief.");
      } finally {
        setLoading(false);
      }
    })();
  }, [token]);

  async function checkIn(e: FormEvent) {
    e.preventDefault();
    if (!brief) return;
    const needsIdentity = Boolean(brief.requires_identity);
    const needsPin = Boolean(brief.requires_pin);
    const cleanEmail = email.trim().toLowerCase();

    if (needsIdentity) {
      if (!name.trim()) return setCheckinError("Please enter your name.");
      if (!EMAIL_RE.test(cleanEmail)) return setCheckinError("Please enter a valid work email address.");
    }
    if (needsPin && !PIN_RE.test(pin)) return setCheckinError("Enter the 4-digit access PIN.");

    const details: ViewerIdentity = {
      name: needsIdentity ? name.trim() : "",
      email: needsIdentity ? cleanEmail : "",
      company: needsIdentity ? companyFromEmail(cleanEmail) : "",
      pin: needsPin ? pin : "",
    };

    setSubmitting(true);
    setCheckinError(null);
    try {
      const data = await openBrief(token, details);
      if (!data.found || data.requires_checkin) {
        if (data.pin_invalid) setPin("");
        setCheckinError(
          data.pin_invalid
            ? "That PIN is not correct. Please try again."
            : needsIdentity
            ? "Please check your name and work email."
            : "That PIN is not correct."
        );
        return;
      }
      saveViewer(token, details);
      setAccess(details);
      setDrawerEmail(details.email);
      setBrief(data);
    } catch (err) {
      setCheckinError(err instanceof Error ? err.message : "Could not open the brief.");
    } finally {
      setSubmitting(false);
    }
  }

  async function lookupRequests(lookupEmail: string) {
    const sb = getSupabase();
    if (!sb || !access) return;
    setRequestsLoading(true);
    setRequestsError(null);
    try {
      setRequests(await api.getViewerChangeRequests(sb, token, access.pin || null, lookupEmail));
    } catch (err) {
      setRequestsError(err instanceof Error ? err.message : "Could not load your requests.");
    } finally {
      setRequestsLoading(false);
    }
  }

  // Seed the drawer list from the unlock payload when the brief opens.
  useEffect(() => {
    if (brief?.change_requests) setRequests(brief.change_requests);
  }, [brief]);

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-slate-950">
      <header className="no-print border-b border-gray-200 bg-white/80 backdrop-blur dark:border-slate-800 dark:bg-slate-950/80">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-600 text-white">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
                <path d="M3 12h4l2-6 4 12 2-6h6" />
              </svg>
            </span>
            <span className="text-sm font-semibold tracking-tight">PulseLens</span>
          </Link>
          <div className="flex items-center gap-2">
            {access?.name && (
              <span className="hidden items-center gap-1.5 text-xs text-gray-500 sm:inline-flex dark:text-slate-400">
                <UserCheck className="h-3.5 w-3.5" /> {access.name}
              </span>
            )}
            <ThemeToggle compact />
          </div>
        </div>
      </header>

      {loading && (
        <div className="flex min-h-[70vh] items-center justify-center gap-2 text-sm text-gray-500 dark:text-slate-400">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading brief…
        </div>
      )}

      {!loading && error && (
        <Centered>
          <Notice icon={<AlertTriangle className="h-5 w-5" />} title="Brief unavailable" body={error} />
        </Centered>
      )}

      {!loading && !error && brief && !brief.found && (
        <Centered>
          <Notice
            icon={<ShieldAlert className="h-5 w-5" />}
            title="This brief is not available"
            body="The link may be incorrect, or the owner has turned off sharing for this brief."
          />
        </Centered>
      )}

      {!loading && brief?.found && brief.requires_checkin && (
        <Centered>
          <form onSubmit={checkIn} className="card w-full max-w-md p-7 sm:p-8">
            <div className="text-center">
              <span className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 dark:bg-brand-950/60 dark:text-brand-400">
                <Lock className="h-6 w-6" />
              </span>
              <p className="text-xs font-semibold uppercase tracking-wider text-brand-600 dark:text-brand-400">Private Insight Brief</p>
              <h1 className="mt-2 text-xl font-semibold tracking-tight text-gray-900 dark:text-white">
                {brief.company_name ? `Brief for ${brief.company_name}` : brief.title}
              </h1>
              <p className="mt-2 text-sm text-gray-500 dark:text-slate-400">
                {brief.requires_identity
                  ? "Tell us who you are to open the brief. The owner can see who viewed it."
                  : "Enter the access PIN to open this brief."}
              </p>
            </div>

            <div className="mt-6 space-y-4">
              {brief.requires_identity && (
                <>
                  <div>
                    <label className="label" htmlFor="ci-name">Your name</label>
                    <input id="ci-name" autoComplete="name" className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} required />
                  </div>
                  <div>
                    <label className="label" htmlFor="ci-email">Work email</label>
                    <input id="ci-email" type="email" autoComplete="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" maxLength={254} required />
                    {EMAIL_RE.test(email.trim()) && (
                      <p className="mt-1 text-xs text-gray-500 dark:text-slate-400">Company: {companyFromEmail(email.trim().toLowerCase())}</p>
                    )}
                  </div>
                </>
              )}

              {brief.requires_pin && (
                <div>
                  <label className="label" htmlFor="ci-pin">Access PIN</label>
                  <input
                    id="ci-pin"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={4}
                    value={pin}
                    onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
                    className="input text-center font-mono text-lg tracking-[0.5em] tabular-nums"
                    placeholder="• • • •"
                    required
                  />
                  <PinPad value={pin} onChange={setPin} />
                </div>
              )}
            </div>

            {checkinError && <p className="mt-4 text-sm text-red-600 dark:text-red-400">{checkinError}</p>}

            <button type="submit" disabled={submitting} className="btn-primary mt-6 w-full py-2.5">
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
              Open brief
            </button>
            {brief.requires_identity && (
              <p className="mt-4 text-center text-xs text-gray-500 dark:text-slate-400">
                The owner sees your name and email. This tab remembers you until it is closed.
              </p>
            )}
          </form>
        </Centered>
      )}

      {!loading && brief?.found && !brief.requires_checkin && brief.analysis && (
        <BriefView
          brief={brief}
          demo={demo}
          requestCount={requests.length}
          onRequestChange={() => setModalOpen(true)}
          onOpenRequests={() => {
            setDrawerOpen(true);
            if (drawerEmail) lookupRequests(drawerEmail);
          }}
        />
      )}

      {access && !demo && (
        <>
          <RequestChangeModal
            open={modalOpen}
            onClose={() => setModalOpen(false)}
            token={token}
            pin={access.pin || null}
            defaultName={access.name}
            defaultEmail={access.email}
            onSubmitted={(req, submittedEmail) => {
              setRequests((prev) => [req, ...prev]);
              setDrawerEmail(submittedEmail);
            }}
          />
          <ChangeRequestsDrawer
            open={drawerOpen}
            onClose={() => setDrawerOpen(false)}
            requests={requests}
            loading={requestsLoading}
            error={requestsError}
            initialEmail={drawerEmail}
            onLookup={lookupRequests}
          />
        </>
      )}
    </div>
  );
}

function BriefView({
  brief,
  demo,
  requestCount,
  onRequestChange,
  onOpenRequests,
}: {
  brief: PublicBrief;
  demo: boolean;
  requestCount: number;
  onRequestChange: () => void;
  onOpenRequests: () => void;
}) {
  const analysis = brief.analysis!;
  const rows = brief.rows ?? [];
  const company = analysis.company_name || "your team";
  const strengths = buildStrengths(rows);
  const painPoints = buildPainPoints(rows);
  const isSpend = analysis.dataset_type === "personal";
  const recommendations = (analysis.analyst_recommendations ?? []).filter((r) => r.trim());

  return (
    <main className="mx-auto max-w-6xl px-4 pb-16 pt-8 sm:px-6 print-full">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-brand-600 dark:text-brand-400">
            {isSpend ? "Personal insight brief" : "Executive insight brief"}
          </p>
          <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-gray-900 sm:text-3xl dark:text-white">
            Live Customer Insight Brief prepared for {company}
          </h1>
          <p className="mt-1.5 text-sm text-gray-500 dark:text-slate-400">
            {analysis.title} · Updated {formatDate(analysis.updated_at)}
          </p>
        </div>
        <div className="no-print flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button onClick={onOpenRequests} className="btn-secondary" disabled={demo}>
            <MessagesSquare className="h-4 w-4" />
            Change Requests{requestCount > 0 ? ` (${requestCount})` : ""}
          </button>
          <button onClick={onRequestChange} className="btn-secondary" disabled={demo}>
            <MessageSquarePlus className="h-4 w-4" />
            Request a Change
          </button>
          <button onClick={() => window.print()} className="btn-primary">
            <Printer className="h-4 w-4" />
            Print / Save PDF Brief
          </button>
        </div>
      </div>

      {demo && (
        <div className="no-print mt-5 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-200">
          Demo brief: Supabase is not configured, so this shows local sample data.
        </div>
      )}

      {(analysis.analyst_note || recommendations.length > 0) && (
        <section className="relative mt-7 overflow-hidden rounded-2xl border border-brand-200 bg-gradient-to-br from-brand-50 to-white p-6 shadow-card dark:border-brand-900/60 dark:from-brand-950/60 dark:to-slate-900">
          <Quote className="absolute right-5 top-5 h-10 w-10 text-brand-200 dark:text-brand-900" />
          <p className="text-xs font-semibold uppercase tracking-wider text-brand-700 dark:text-brand-300">Analyst key takeaway</p>
          {analysis.analyst_note && (
            <p className="mt-2 max-w-3xl text-base leading-relaxed text-gray-800 sm:text-lg dark:text-slate-100">{analysis.analyst_note}</p>
          )}
          {recommendations.length > 0 && (
            <div className="mt-6">
              <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">Recommended next steps</p>
              <ol className="mt-3 space-y-3">
                {recommendations.map((r, i) => (
                  <li key={i} className="flex items-start gap-3">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-600 text-sm font-semibold tabular-nums text-white">
                      {i + 1}
                    </span>
                    <span className="pt-0.5 text-sm leading-relaxed text-gray-800 sm:text-base dark:text-slate-100">{r}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </section>
      )}

      {!isSpend && (
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          <TopList
            title="Top 3 Strengths"
            tone="positive"
            items={strengths}
            empty="No standout strengths in this dataset yet."
          />
          <TopList
            title="Top 3 Recurring Pain Points"
            tone="negative"
            items={painPoints}
            empty="No recurring pain points detected."
          />
        </div>
      )}

      <div className="mt-6">
        <InsightBoard rows={rows} datasetType={analysis.dataset_type} mode="brief" />
      </div>

      <footer className="mt-12 flex flex-col items-center gap-3 border-t border-gray-200 pt-6 text-center text-sm text-gray-500 dark:border-slate-800 dark:text-slate-400">
        <span className="inline-flex items-center gap-2 rounded-full border border-gray-200 bg-white px-4 py-1.5 text-xs font-medium text-gray-700 shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
          <span className="h-1.5 w-1.5 rounded-full bg-brand-500" />
          Analyzed &amp; built with PulseLens
        </span>
        <span className="text-xs">Private brief · Views counted</span>
      </footer>
    </main>
  );
}

function TopList({
  title,
  tone,
  items,
  empty,
}: {
  title: string;
  tone: "positive" | "negative";
  items: { phrase: string; count: number }[];
  empty: string;
}) {
  const badge = tone === "positive" ? "bg-emerald-500" : "bg-red-500";
  return (
    <section className="card p-5">
      <h2 className="text-sm font-semibold text-gray-900 dark:text-white">{title}</h2>
      {items.length === 0 ? (
        <p className="mt-4 text-sm text-gray-400 dark:text-slate-500">{empty}</p>
      ) : (
        <ol className="mt-4 space-y-3">
          {items.map((it, i) => (
            <li key={it.phrase} className="flex items-center gap-3">
              <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-semibold text-white ${badge}`}>{i + 1}</span>
              <span className="flex-1 truncate text-sm font-medium capitalize text-gray-900 dark:text-slate-100">{it.phrase}</span>
              <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs tabular-nums text-gray-600 dark:bg-slate-800 dark:text-slate-300">
                {it.count} mentions
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return <div className="flex min-h-[75vh] items-center justify-center px-4 py-10">{children}</div>;
}

function Notice({ icon, title, body }: { icon: React.ReactNode; title: string; body: string }) {
  return (
    <div className="card w-full max-w-md p-8 text-center">
      <span className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-gray-100 text-gray-500 dark:bg-slate-800 dark:text-slate-400">
        {icon}
      </span>
      <h1 className="text-lg font-semibold text-gray-900 dark:text-white">{title}</h1>
      <p className="mt-2 text-sm text-gray-500 dark:text-slate-400">{body}</p>
    </div>
  );
}

/** Touch-friendly numeric keypad that writes into the PIN state. */
function PinPad({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "⌫", "0", "C"];
  return (
    <div className="mx-auto mt-6 grid max-w-[240px] grid-cols-3 gap-2.5">
      {keys.map((k) => (
        <button
          key={k}
          type="button"
          onClick={() => {
            if (k === "⌫") onChange(value.slice(0, -1));
            else if (k === "C") onChange("");
            else if (value.length < 4) onChange(value + k);
          }}
          className="h-12 rounded-xl border border-gray-200 bg-white text-lg font-medium text-gray-800 transition hover:bg-gray-50 active:scale-95 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
        >
          {k}
        </button>
      ))}
    </div>
  );
}
