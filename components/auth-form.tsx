"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Info,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
} from "lucide-react";
import { getSupabase, isSupabaseConfigured } from "@/lib/supabase";
import { ADMIN_EMAIL, ADMIN_ONLY_NOTICE, isAdminEmail } from "@/lib/admin";
import { EMAIL_RE } from "@/lib/viewer";
import { ThemeToggle } from "./ThemeToggle";

type Notice = { tone: "info" | "success" | "error"; text: string } | null;
type View = "signin" | "reset-set";

const NOT_ADMIN_MESSAGE = "This sign-in is for the authorized admin account only.";
const MIN_PASSWORD = 8;

function describeAuthError(err: unknown): string {
  const e = err as { message?: string; status?: number } | null;
  const msg = (e?.message ?? "").toLowerCase();
  if (msg.includes("invalid login credentials")) {
    return "Incorrect email or password. If you have not set a password yet, use “Set / Reset Admin Password” below.";
  }
  if (e?.status === 429 || msg.includes("too many") || msg.includes("rate limit")) {
    return "Too many attempts. Wait a few minutes, then try again.";
  }
  return e?.message || "Something went wrong. Please try again.";
}

/**
 * Single-admin sign-in with email and password. `resetMode` is set by
 * /login?mode=reset, the page the password-reset email returns to.
 */
export function AuthForm({ resetMode = false }: { resetMode?: boolean }) {
  const router = useRouter();
  const [view] = useState<View>(resetMode ? "reset-set" : "signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [hasRecovery, setHasRecovery] = useState<boolean | null>(null);
  const [notice, setNotice] = useState<Notice>(null);

  const configured = isSupabaseConfigured;
  const adminReady = ADMIN_EMAIL.length > 0;

  // Normal visit: an existing admin session goes straight to the dashboard.
  useEffect(() => {
    const sb = getSupabase();
    if (!sb || resetMode) return;
    sb.auth.getSession().then(({ data }) => {
      if (data.session && isAdminEmail(data.session.user.email)) router.replace("/dashboard");
    });
  }, [router, resetMode]);

  // Reset visit: the reset link leaves a recovery session in the URL. Check for it.
  useEffect(() => {
    if (!resetMode) return;
    const sb = getSupabase();
    if (!sb) {
      setHasRecovery(false);
      return;
    }
    sb.auth.getSession().then(({ data }) => {
      setHasRecovery(Boolean(data.session && isAdminEmail(data.session.user.email)));
    });
  }, [resetMode]);

  /** Rejects any address other than the admin before Supabase is called. */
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

  async function signIn(e: FormEvent) {
    e.preventDefault();
    const sb = getSupabase();
    if (!sb) {
      setNotice({ tone: "error", text: "Supabase is not configured, so sign-in is unavailable in demo mode." });
      return;
    }
    const address = checkAdminEmail(email);
    if (!address) return;

    setLoading(true);
    setNotice(null);
    try {
      const { data, error } = await sb.auth.signInWithPassword({ email: address, password });
      if (error) throw error;
      if (!data.session || !isAdminEmail(data.session.user.email)) {
        await sb.auth.signOut();
        throw new Error(NOT_ADMIN_MESSAGE);
      }
      router.replace("/dashboard");
    } catch (err) {
      setNotice({ tone: "error", text: describeAuthError(err) });
      setPassword("");
    } finally {
      setLoading(false);
    }
  }

  /** Emails the admin a reset link. The link returns to /login?mode=reset. */
  async function sendReset() {
    const sb = getSupabase();
    if (!sb) {
      setNotice({ tone: "error", text: "Supabase is not configured, so password reset is unavailable in demo mode." });
      return;
    }
    const address = checkAdminEmail(email);
    if (!address) return;

    setLoading(true);
    setNotice(null);
    try {
      const { error } = await sb.auth.resetPasswordForEmail(address, {
        redirectTo: `${window.location.origin}/login?mode=reset`,
      });
      if (error) throw error;
      setNotice({
        tone: "success",
        text: "Reset link sent. Open it on this device, then choose your new password. The link expires after one hour.",
      });
    } catch (err) {
      setNotice({ tone: "error", text: describeAuthError(err) });
    } finally {
      setLoading(false);
    }
  }

  async function setNewPasswordNow(e: FormEvent) {
    e.preventDefault();
    const sb = getSupabase();
    if (!sb) return;
    if (newPassword.length < MIN_PASSWORD) {
      setNotice({ tone: "error", text: `Use at least ${MIN_PASSWORD} characters. A longer passphrase is safer.` });
      return;
    }
    if (newPassword !== confirmPassword) {
      setNotice({ tone: "error", text: "The two passwords do not match." });
      return;
    }
    setLoading(true);
    setNotice(null);
    try {
      const { data: sessionData } = await sb.auth.getSession();
      if (!sessionData.session || !isAdminEmail(sessionData.session.user.email)) {
        throw new Error("Open the reset link from the admin email first.");
      }
      const { error } = await sb.auth.updateUser({ password: newPassword });
      if (error) throw error;
      setNotice({ tone: "success", text: "Password saved. Opening the dashboard…" });
      router.replace("/dashboard");
    } catch (err) {
      setNotice({ tone: "error", text: err instanceof Error ? err.message : "Could not save the password." });
    } finally {
      setLoading(false);
    }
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
                {view === "reset-set" ? <KeyRound className="h-6 w-6" /> : <ShieldCheck className="h-6 w-6" />}
              </span>
              <h1 className="mt-4 text-xl font-semibold tracking-tight text-gray-900 dark:text-white">
                {view === "reset-set" ? "Choose a new admin password" : "Admin sign in"}
              </h1>
              <p className="mt-2 text-sm text-gray-500 dark:text-slate-400">
                {view === "reset-set" ? "Set the password you will use to sign in from now on." : ADMIN_ONLY_NOTICE}
              </p>
            </div>

            {view === "signin" && (
              <form onSubmit={signIn} className="space-y-4">
                <div>
                  <label className="label" htmlFor="email">Admin email</label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
                    <input
                      id="email"
                      type="email"
                      required
                      autoComplete="username"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="admin@yourcompany.com"
                      className="input pl-9"
                    />
                  </div>
                </div>
                <div>
                  <label className="label" htmlFor="password">Password</label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
                    <input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      required
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••••••"
                      className="input pl-9 pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-2 top-2 rounded-md p-1 text-gray-400 hover:text-gray-600 dark:hover:text-slate-300"
                      aria-label={showPassword ? "Hide password" : "Show password"}
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
                <button type="submit" disabled={loading || !configured || !adminReady} className="btn-primary w-full py-2.5">
                  {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
                  Sign in
                </button>
                <button
                  type="button"
                  onClick={sendReset}
                  disabled={loading || !configured || !adminReady}
                  className="btn-secondary w-full py-2.5"
                >
                  <KeyRound className="h-4 w-4" />
                  Set / Reset Admin Password
                </button>
                <p className="text-center text-xs text-gray-500 dark:text-slate-400">
                  Enter your admin email first. The reset link is sent only to that address.
                </p>
              </form>
            )}

            {view === "reset-set" && hasRecovery === false && (
              <div className="space-y-4 text-center">
                <p className="text-sm text-gray-600 dark:text-slate-300">
                  This page needs the reset link from your admin email. Request a new link from the sign-in page.
                </p>
                <Link href="/login" className="btn-primary w-full py-2.5">Back to sign in</Link>
              </div>
            )}

            {view === "reset-set" && hasRecovery === true && (
              <form onSubmit={setNewPasswordNow} className="space-y-4">
                <div>
                  <label className="label" htmlFor="new-password">New password</label>
                  <input
                    id="new-password"
                    type="password"
                    required
                    minLength={MIN_PASSWORD}
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="input"
                    placeholder={`At least ${MIN_PASSWORD} characters`}
                  />
                </div>
                <div>
                  <label className="label" htmlFor="confirm-password">Confirm new password</label>
                  <input
                    id="confirm-password"
                    type="password"
                    required
                    minLength={MIN_PASSWORD}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="input"
                  />
                </div>
                <button type="submit" disabled={loading} className="btn-primary w-full py-2.5">
                  {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                  Save password
                </button>
              </form>
            )}

            {view === "reset-set" && hasRecovery === null && (
              <div className="flex items-center justify-center gap-2 py-6 text-sm text-gray-500 dark:text-slate-400">
                <Loader2 className="h-4 w-4 animate-spin" /> Checking your reset link…
              </div>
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
            Public sign-up is disabled. Viewers open private brief links and never sign in.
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
