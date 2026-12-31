"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, ArrowRight, CheckCircle2, Info, KeyRound, Loader2, Mail, ShieldCheck } from "lucide-react";
import { getSupabase, isSupabaseConfigured } from "@/lib/supabase";
import { ADMIN_EMAIL, ADMIN_ONLY_NOTICE, isAdminEmail } from "@/lib/admin";
import { EMAIL_RE } from "@/lib/viewer";
import { ThemeToggle } from "./ThemeToggle";

type Notice = { tone: "info" | "success" | "error"; text: string } | null;

/** Supabase email OTP length is configured in the project; accept the common range. */
const CODE_RE = /^\d{6,8}$/;
const RESEND_SECONDS = 60;

const NOT_ADMIN_MESSAGE = "This sign-in is for the authorized admin account only.";

function rateLimitMessage(): string {
  return "Too many sign-in codes were requested for this address. Please wait about an hour, then request a new code. Check your spam folder for the latest one.";
}

function describeOtpError(err: unknown): string {
  const e = err as { message?: string; status?: number; code?: string } | null;
  const msg = (e?.message ?? "").toLowerCase();
  if (e?.status === 429 || e?.code === "over_email_send_rate_limit" || msg.includes("rate limit") || msg.includes("too many")) {
    return rateLimitMessage();
  }
  if (msg.includes("signups not allowed") || msg.includes("user not found") || msg.includes("not found")) {
    return "No admin account exists for this address yet.";
  }
  return e?.message || "Something went wrong. Please try again.";
}

export function AuthForm() {
  const router = useRouter();
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [notice, setNotice] = useState<Notice>(null);

  const configured = isSupabaseConfigured;
  const adminReady = ADMIN_EMAIL.length > 0;

  useEffect(() => {
    const sb = getSupabase();
    if (!sb) return;
    sb.auth.getSession().then(({ data }) => {
      if (data.session && isAdminEmail(data.session.user.email)) router.replace("/dashboard");
    });
  }, [router]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  /** Shared guard: reject anything that is not the admin address before Supabase is called. */
  function checkAdminEmail(raw: string): string | null {
    const value = raw.trim().toLowerCase();
    if (!EMAIL_RE.test(value)) {
      setNotice({ tone: "error", text: "Enter a valid email address." });
      return null;
    }
    if (!adminReady || !isAdminEmail(value)) {
      setNotice({ tone: "error", text: NOT_ADMIN_MESSAGE });
      return null;
    }
    return value;
  }

  async function sendCode(addressOverride?: string) {
    const sb = getSupabase();
    if (!sb) {
      setNotice({ tone: "error", text: "Supabase is not configured, so sign-in is unavailable in demo mode." });
      return;
    }
    const address = checkAdminEmail(addressOverride ?? email);
    if (!address) return;

    setLoading(true);
    setNotice(null);
    try {
      const { error } = await sb.auth.signInWithOtp({
        email: address,
        options: { shouldCreateUser: false },
      });
      if (error) throw error;
      setEmail(address);
      setStep("code");
      setCode("");
      setCooldown(RESEND_SECONDS);
      setNotice({ tone: "success", text: "We sent a one-time code to your admin inbox. It expires shortly." });
    } catch (err) {
      setNotice({ tone: "error", text: describeOtpError(err) });
    } finally {
      setLoading(false);
    }
  }

  async function verifyCode(e: FormEvent) {
    e.preventDefault();
    const sb = getSupabase();
    if (!sb) return;
    if (!CODE_RE.test(code.trim())) {
      setNotice({ tone: "error", text: "Enter the one-time code from your email." });
      return;
    }
    setLoading(true);
    setNotice(null);
    try {
      const { data, error } = await sb.auth.verifyOtp({
        email,
        token: code.trim(),
        type: "email",
      });
      if (error) throw error;
      if (!data.session || !isAdminEmail(data.session.user.email)) {
        await sb.auth.signOut();
        throw new Error(NOT_ADMIN_MESSAGE);
      }
      router.replace("/dashboard");
    } catch (err) {
      setNotice({ tone: "error", text: err instanceof Error ? err.message : describeOtpError(err) });
      setCode("");
    } finally {
      setLoading(false);
    }
  }

  function onSubmitEmail(e: FormEvent) {
    e.preventDefault();
    sendCode();
  }

  return (
    <div className="flex min-h-screen flex-col bg-gray-50 dark:bg-slate-950">
      <header className="flex h-14 items-center justify-between px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-600 text-white">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
              <path d="M3 12h4l2-6 4 12 2-6h6" />
            </svg>
          </span>
          <span className="text-sm font-semibold tracking-tight">PulseLens</span>
        </Link>
        <ThemeToggle compact />
      </header>

      <div className="flex flex-1 items-center justify-center px-4 pb-16">
        <div className="w-full max-w-md">
          <div className="card p-7 sm:p-8">
            <div className="mb-6 flex flex-col items-center text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 dark:bg-brand-950/60 dark:text-brand-400">
                <ShieldCheck className="h-6 w-6" />
              </span>
              <h1 className="mt-4 text-xl font-semibold tracking-tight text-gray-900 dark:text-white">Admin sign in</h1>
              <p className="mt-2 text-sm text-gray-500 dark:text-slate-400">{ADMIN_ONLY_NOTICE}</p>
            </div>

            {step === "email" ? (
              <form onSubmit={onSubmitEmail} className="space-y-4">
                <div>
                  <label className="label" htmlFor="email">Admin email</label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
                    <input
                      id="email"
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="admin@yourcompany.com"
                      className="input pl-9"
                    />
                  </div>
                </div>
                <button type="submit" disabled={loading || !configured || !adminReady} className="btn-primary w-full py-2.5">
                  {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
                  Email me a sign-in code
                </button>
              </form>
            ) : (
              <form onSubmit={verifyCode} className="space-y-4">
                <div className="rounded-lg bg-gray-50 px-3.5 py-2.5 text-sm text-gray-600 dark:bg-slate-800/60 dark:text-slate-300">
                  Code sent to <span className="font-medium text-gray-900 dark:text-white">{email}</span>
                </div>
                <div>
                  <label className="label" htmlFor="otp">One-time code</label>
                  <div className="relative">
                    <KeyRound className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
                    <input
                      id="otp"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={8}
                      required
                      value={code}
                      onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 8))}
                      placeholder="Enter code"
                      className="input pl-9 text-center font-mono text-lg tracking-[0.35em] tabular-nums"
                    />
                  </div>
                </div>
                <button type="submit" disabled={loading || !CODE_RE.test(code)} className="btn-primary w-full py-2.5">
                  {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
                  Verify and sign in
                </button>
                <div className="flex items-center justify-between text-xs">
                  <button
                    type="button"
                    onClick={() => sendCode(email)}
                    disabled={loading || cooldown > 0}
                    className="font-medium text-brand-600 hover:underline disabled:text-gray-400 disabled:no-underline dark:text-brand-400"
                  >
                    {cooldown > 0 ? `Resend code in ${cooldown}s` : "Resend code"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStep("email");
                      setCode("");
                      setNotice(null);
                    }}
                    className="text-gray-500 hover:text-gray-700 dark:text-slate-400 dark:hover:text-slate-200"
                  >
                    Use a different email
                  </button>
                </div>
              </form>
            )}

            {notice && (
              <div
                role="status"
                className={`mt-4 flex items-start gap-2.5 rounded-lg border px-3.5 py-3 text-sm ${
                  notice.tone === "error"
                    ? "border-red-200 bg-red-50 text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300"
                    : notice.tone === "success"
                    ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300"
                    : "border-brand-200 bg-brand-50 text-brand-700 dark:border-brand-900/50 dark:bg-brand-950/40 dark:text-brand-200"
                }`}
              >
                {notice.tone === "error" ? (
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                ) : notice.tone === "success" ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                ) : (
                  <Info className="mt-0.5 h-4 w-4 shrink-0" />
                )}
                <span>{notice.text}</span>
              </div>
            )}

            {!configured && (
              <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-200">
                Demo mode: Supabase environment variables are missing, so sign-in is disabled. The app will use local sample data instead.
              </div>
            )}
            {configured && !adminReady && (
              <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-200">
                NEXT_PUBLIC_ADMIN_EMAIL is not set, so admin sign-in is closed.
              </div>
            )}
          </div>

          <p className="mt-5 text-center text-xs text-gray-500 dark:text-slate-400">
            Sign-in codes are sent by email on every login. Public sign-up is disabled.
          </p>
          <p className="mt-4 text-center text-sm text-gray-500 dark:text-slate-400">
            <Link href="/" className="transition hover:text-brand-600 dark:hover:text-brand-400">
              ← Back to home
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
