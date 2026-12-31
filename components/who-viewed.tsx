"use client";

import { useEffect, useState } from "react";
import { Eye, Loader2, Monitor, Smartphone, Tablet, Users } from "lucide-react";
import type { BriefView } from "@/lib/types";
import { getSupabase, isSupabaseConfigured } from "@/lib/supabase";
import * as api from "@/lib/api";
import { formatDateTime, initials, timeAgo } from "@/lib/format";

/** Admin-only log of everyone who unlocked this brief. */
export function WhoViewed({
  analysisId,
  viewCount,
  requireCheckin,
}: {
  analysisId: string;
  viewCount: number;
  requireCheckin: boolean;
}) {
  const [views, setViews] = useState<BriefView[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const sb = getSupabase();
    if (!sb) return;
    let active = true;
    setLoading(true);
    setError(null);
    api
      .listBriefViewsFor(sb, analysisId)
      .then((list) => active && setViews(list))
      .catch((e) => active && setError(e instanceof Error ? e.message : "Could not load viewers."))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [analysisId, viewCount]);

  return (
    <section className="card overflow-hidden">
      <div className="flex items-center justify-between border-b border-gray-200 px-5 py-4 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <Users className="h-4 w-4 text-gray-400" />
          <div>
            <h2 className="text-sm font-semibold text-gray-900 dark:text-white">Who Viewed This</h2>
            <p className="text-xs text-gray-500 dark:text-slate-400">Everyone who unlocked this brief, newest first.</p>
          </div>
        </div>
        <span className="pill bg-gray-100 text-gray-600 dark:bg-slate-800 dark:text-slate-300">
          <Eye className="h-3 w-3" /> {views.length} logged
        </span>
      </div>

      {!isSupabaseConfigured ? (
        <p className="px-5 py-8 text-center text-sm text-gray-500 dark:text-slate-400">Viewer logging is available once Supabase is connected.</p>
      ) : loading && views.length === 0 ? (
        <div className="flex items-center justify-center gap-2 py-10 text-sm text-gray-500 dark:text-slate-400">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading viewers…
        </div>
      ) : error ? (
        <p className="px-5 py-6 text-sm text-red-600 dark:text-red-400">{error}</p>
      ) : views.length === 0 ? (
        <p className="px-5 py-8 text-center text-sm text-gray-500 dark:text-slate-400">
          {requireCheckin
            ? "No viewers yet. Share the private link and each check-in will appear here."
            : viewCount > 0
            ? "Views are counted, but names are not collected while visitor check-in is off. Turn it on in Share & Settings to record who opens the brief."
            : "No views yet. Share the private link to start counting."}
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="bg-gray-50 text-[11px] font-semibold uppercase tracking-wide text-gray-500 dark:bg-slate-800/50 dark:text-slate-400">
              <tr>
                <th className="px-5 py-2.5">Name</th>
                <th className="px-3 py-2.5">Company</th>
                <th className="px-3 py-2.5">Device</th>
                <th className="px-5 py-2.5 text-right">When</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-slate-800">
              {views.map((v) => (
                <tr key={v.id} className="hover:bg-gray-50/70 dark:hover:bg-slate-800/40">
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-50 text-[11px] font-semibold text-brand-700 dark:bg-brand-950/60 dark:text-brand-300">
                        {initials(v.viewer_name)}
                      </span>
                      <div className="min-w-0">
                        <div className="truncate font-medium text-gray-900 dark:text-white">{v.viewer_name}</div>
                        <div className="truncate text-xs text-gray-500 dark:text-slate-400">{v.viewer_email}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-3 text-gray-700 dark:text-slate-300">{v.viewer_company || "—"}</td>
                  <td className="px-3 py-3">
                    <span className="inline-flex items-center gap-1.5 text-gray-700 dark:text-slate-300">
                      <DeviceIcon device={v.device_type} />
                      {v.device_type}
                    </span>
                  </td>
                  <td className="px-5 py-3 text-right" title={formatDateTime(v.viewed_at)}>
                    <span className="whitespace-nowrap tabular-nums text-gray-700 dark:text-slate-300">{timeAgo(v.viewed_at)}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function DeviceIcon({ device }: { device: string }) {
  const cls = "h-3.5 w-3.5 text-gray-400";
  if (device === "Mobile") return <Smartphone className={cls} />;
  if (device === "Tablet") return <Tablet className={cls} />;
  return <Monitor className={cls} />;
}
