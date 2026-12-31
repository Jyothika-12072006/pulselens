"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  Info,
  Loader2,
  Lock,
  LogIn,
  Mail,
  UserPlus,
} from "lucide-react";
import { getSupabase, isSupabaseConfigured } from "@/lib/supabase";
import { ThemeToggle } from "./ThemeToggle";

type Notice = { tone: "info" | "success" | "error"; text: string } | null;

export function AuthForm() {
  const router = useRouter();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);

  const configured = isSupabaseConfigured;

  useEffect(() => {
    const sb = getSupabase();
    if (!sb) return;
    sb.auth.getSession().then(({ data }) => {
      if (data.session) router.replace("/dashboard");
    });
  }, [router]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const sb = getSupabase();
    if (!sb) {
      setNotice({
        tone: "error",
        text: "Supabase is not configured. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to enable auth.",
      });
      return;
    }
    setLoading(true);
    setNotice(null);
    try {
      if (mode === "signin") {
        const { data, error } = await sb.auth.signInWithPassword({ email, password });
        if (error) throw error;
        if (data.session) {
          router.replace("/dashboard");
          return;
        }
        setNotice({ tone: "info", text: "Signed in, but no session was returned. Please confirm your email first." });
      } else {
        const { data, error } = await sb.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: typeof window !== "undefined" ? window.location.origin : undefined },
        });
        if (error) throw error;
        if (data.session) {
          router.replace("/dashboard");
          return;
        }
        setNotice({
          tone: "info",
          text: "Account created. Email confirmation is required — check your inbox (and spam) for a confirmation link, then sign in.",
        });
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Something went wrong. Please try again.";
      const friendly = message.includes("Email not confirmed")
        ? "Your email address has not been confirmed yet. Check your inbox for the confirmation link."
        : message.includes("Invalid login credentials")
        ? "Invalid email or password. Please try again."
        : message;
      setNotice({ tone: "error", text: friendly });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 px-4 py-10 dark:bg-slate-950">
      <div className="w-full max-w-md">
        <div className="mb-8 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600 text-white">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">
                <path d="M3 12h4l2-6 4 12 2-6h6" />
              </svg>
            </span>
            <span className="text-lg font-semibold tracking-tight">PulseLens</span>
          </Link>
          <ThemeToggle compact />
        </div>

        <div className="card p-7">
          <h1 className="text-2xl font-semibold tracking-tight text-gray-900 dark:text-white">
            {mode === "signin" ? "Welcome back" : "Create your workspace"}
          </h1>
          <p className="mt-1.5 text-sm text-gray-500 dark:text-slate-400">
            {mode === "signin"
              ? "Sign in to manage analyses, private links and engagement."
              : "Sign up with your email to start analyzing data in minutes."}
          </p>

          <div className="mt-6 grid grid-cols-2 rounded-lg bg-gray-100 p-1 text-sm dark:bg-slate-800">
            {(["signin", "signup"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setMode(m);
                  setNotice(null);
                }}
                className={`rounded-md py-2 font-medium transition ${
                  mode === m
                    ? "bg-white text-gray-900 shadow-sm dark:bg-slate-900 dark:text-white"
                    : "text-gray-500 hover:text-gray-700 dark:text-slate-400 dark:hover:text-slate-200"
                }`}
              >
                {m === "signin" ? "Sign In" : "Sign Up"}
              </button>
            ))}
          </div>

          <form onSubmit={onSubmit} className="mt-6 space-y-4">
            <div>
              <label className="label" htmlFor="email">Email</label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
                <input
                  id="email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@company.com"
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
                  minLength={6}
                  autoComplete={mode === "signin" ? "current-password" : "new-password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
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

            {notice && (
              <div
                className={`flex items-start gap-2.5 rounded-lg border px-3.5 py-3 text-sm ${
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

            <button type="submit" disabled={loading || !configured} className="btn-primary w-full py-2.5">
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : mode === "signin" ? (
                <LogIn className="h-4 w-4" />
              ) : (
                <UserPlus className="h-4 w-4" />
              )}
              {mode === "signin" ? "Sign in" : "Create account"}
            </button>
          </form>

          {!configured && (
            <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-200">
              Demo mode: Supabase environment variables are missing, so authentication is disabled.
              The app will use local sample data instead.
            </div>
          )}

          <p className="mt-5 text-center text-xs text-gray-500 dark:text-slate-400">
            Protected by Supabase Auth · Row-Level Security keeps every workspace isolated.
          </p>
        </div>

        <p className="mt-6 text-center text-sm text-gray-500 dark:text-slate-400">
          <Link href="/" className="transition hover:text-brand-600 dark:hover:text-brand-400">
            ← Back to home
          </Link>
        </p>
      </div>
    </div>
  );
}
