"use client";

import {
  Area,
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useTheme } from "./ThemeProvider";
import type {
  CategoryCount,
  RatingBucket,
  SentimentBreakdown,
  TimePoint,
} from "@/lib/types";

const PALETTE = [
  "#3b66f6",
  "#10b981",
  "#f59e0b",
  "#8b5cf6",
  "#ef4444",
  "#06b6d4",
  "#f97316",
  "#84cc16",
  "#ec4899",
  "#6366f1",
];

const SENTIMENT_COLORS = { positive: "#10b981", neutral: "#94a3b8", negative: "#ef4444" } as const;

function useChartTheme() {
  const { isDark } = useTheme();
  return {
    isDark,
    axis: isDark ? "#94a3b8" : "#6b7280",
    grid: isDark ? "#1e293b" : "#e5e7eb",
    tooltip: {
      contentStyle: {
        background: isDark ? "#0f172a" : "#ffffff",
        border: `1px solid ${isDark ? "#1e293b" : "#e5e7eb"}`,
        borderRadius: 10,
        fontSize: 12,
        color: isDark ? "#e2e8f0" : "#111827",
      },
      labelStyle: { color: isDark ? "#e2e8f0" : "#111827", fontWeight: 600 },
      itemStyle: { fontSize: 12 },
    } as const,
    cursor: isDark ? "rgba(148,163,184,0.12)" : "rgba(100,116,139,0.12)",
  };
}

export function VolumeValueChart({
  data,
  valueLabel,
  height = 260,
}: {
  data: TimePoint[];
  valueLabel: string;
  height?: number;
}) {
  const t = useChartTheme();
  if (data.length === 0) return <EmptyChart height={height} />;
  return (
    <ResponsiveContainer width="100%" height={height}>
      <ComposedChart data={data} margin={{ top: 8, right: 12, left: -14, bottom: 0 }}>
        <defs>
          <linearGradient id="volFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#3b66f6" stopOpacity={0.32} />
            <stop offset="100%" stopColor="#3b66f6" stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid stroke={t.grid} strokeDasharray="3 3" vertical={false} />
        <XAxis dataKey="label" tick={{ fontSize: 11, fill: t.axis }} tickLine={false} axisLine={false} />
        <YAxis yAxisId="left" tick={{ fontSize: 11, fill: t.axis }} tickLine={false} axisLine={false} allowDecimals={false} />
        <YAxis
          yAxisId="right"
          orientation="right"
          domain={["auto", "auto"]}
          tick={{ fontSize: 11, fill: t.axis }}
          tickLine={false}
          axisLine={false}
        />
        <Tooltip {...t.tooltip} />
        <Area
          yAxisId="left"
          type="monotone"
          dataKey="count"
          name="Volume"
          stroke="#3b66f6"
          strokeWidth={2}
          fill="url(#volFill)"
        />
        <Line
          yAxisId="right"
          type="monotone"
          dataKey="avg"
          name={valueLabel}
          stroke="#10b981"
          strokeWidth={2}
          dot={false}
        />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

export function CategoryBarChart({
  data,
  selected,
  onSelect,
  height = 240,
}: {
  data: CategoryCount[];
  selected: string | null;
  onSelect: (category: string | null) => void;
  height?: number;
}) {
  const t = useChartTheme();
  if (data.length === 0) return <EmptyChart height={height} />;
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 8, right: 12, left: -14, bottom: 0 }}>
        <CartesianGrid stroke={t.grid} strokeDasharray="3 3" vertical={false} />
        <XAxis dataKey="category" tick={{ fontSize: 11, fill: t.axis }} tickLine={false} axisLine={false} interval={0} angle={-18} textAnchor="end" height={56} />
        <YAxis tick={{ fontSize: 11, fill: t.axis }} tickLine={false} axisLine={false} allowDecimals={false} />
        <Tooltip {...t.tooltip} cursor={{ fill: t.cursor }} />
        <Bar
          dataKey="count"
          name="Records"
          radius={[6, 6, 0, 0]}
          onClick={(d) => {
            const cat = (d as unknown as CategoryCount)?.category;
            if (cat) onSelect(selected === cat ? null : cat);
          }}
        >
          {data.map((d, i) => (
            <Cell
              key={d.category}
              fill={PALETTE[i % PALETTE.length]}
              fillOpacity={selected && selected !== d.category ? 0.35 : 1}
              stroke={selected === d.category ? "#111827" : "transparent"}
              strokeWidth={selected === d.category ? 1.5 : 0}
            />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export function SentimentDonut({
  data,
  height = 240,
}: {
  data: SentimentBreakdown;
  height?: number;
}) {
  const t = useChartTheme();
  const total = data.positive + data.neutral + data.negative;
  const slices = [
    { name: "Positive", value: data.positive, color: SENTIMENT_COLORS.positive },
    { name: "Neutral", value: data.neutral, color: SENTIMENT_COLORS.neutral },
    { name: "Negative", value: data.negative, color: SENTIMENT_COLORS.negative },
  ].filter((s) => s.value > 0);
  if (total === 0) return <EmptyChart height={height} />;
  return (
    <ResponsiveContainer width="100%" height={height}>
      <PieChart>
        <Tooltip {...t.tooltip} />
        <Pie
          data={slices}
          dataKey="value"
          nameKey="name"
          innerRadius="62%"
          outerRadius="88%"
          paddingAngle={3}
          strokeWidth={0}
        >
          {slices.map((s) => (
            <Cell key={s.name} fill={s.color} />
          ))}
        </Pie>
      </PieChart>
    </ResponsiveContainer>
  );
}

export function RatingDistribution({
  data,
  height = 240,
}: {
  data: RatingBucket[];
  height?: number;
}) {
  const t = useChartTheme();
  if (data.every((d) => d.count === 0)) return <EmptyChart height={height} />;
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
        <CartesianGrid stroke={t.grid} strokeDasharray="3 3" vertical={false} />
        <XAxis dataKey="rating" tick={{ fontSize: 11, fill: t.axis }} tickLine={false} axisLine={false} />
        <YAxis tick={{ fontSize: 11, fill: t.axis }} tickLine={false} axisLine={false} allowDecimals={false} />
        <Tooltip {...t.tooltip} cursor={{ fill: t.cursor }} />
        <Bar dataKey="count" name="Reviews" radius={[6, 6, 0, 0]}>
          {data.map((d, i) => (
            <Cell key={d.rating} fill={PALETTE[i % PALETTE.length]} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export function TopPhrasesChart({
  data,
  selected,
  onSelect,
  height = 260,
}: {
  data: { phrase: string; count: number }[];
  selected: string | null;
  onSelect: (phrase: string | null) => void;
  height?: number;
}) {
  const t = useChartTheme();
  const sorted = [...data].sort((a, b) => a.count - b.count);
  if (sorted.length === 0) return <EmptyChart height={height} />;
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={sorted} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 0 }}>
        <CartesianGrid stroke={t.grid} strokeDasharray="3 3" horizontal={false} />
        <XAxis type="number" tick={{ fontSize: 11, fill: t.axis }} tickLine={false} axisLine={false} allowDecimals={false} />
        <YAxis
          type="category"
          dataKey="phrase"
          width={118}
          tick={{ fontSize: 11, fill: t.axis }}
          tickLine={false}
          axisLine={false}
        />
        <Tooltip {...t.tooltip} cursor={{ fill: t.cursor }} />
        <Bar
          dataKey="count"
          name="Mentions"
          radius={[0, 6, 6, 0]}
          onClick={(d) => {
            const p = (d as unknown as { phrase?: string })?.phrase;
            if (p) onSelect(selected === p ? null : p);
          }}
        >
          {sorted.map((d) => (
            <Cell
              key={d.phrase}
              fill="#3b66f6"
              fillOpacity={selected && selected !== d.phrase ? 0.35 : 1}
            />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

function EmptyChart({ height }: { height: number }) {
  return (
    <div
      className="flex items-center justify-center rounded-lg border border-dashed border-gray-300 text-sm text-gray-400 dark:border-slate-700 dark:text-slate-500"
      style={{ height }}
    >
      No data to visualize yet
    </div>
  );
}
