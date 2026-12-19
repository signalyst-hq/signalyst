"use client";

import {
  Area,
  AreaChart,
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatMetric, shortDate } from "@/lib/format";

export interface ChartPoint {
  date: string;
  value: number;
  previous?: number;
}

export interface Marker {
  date: string;
  label: string;
}

type Unit = "count" | "money" | "percent" | "position";

const axis = {
  stroke: "var(--text-2)",
  fontSize: 12,
  tickLine: false,
  axisLine: false,
  tickMargin: 8,
} as const;

function TooltipBox({
  active,
  payload,
  format,
  compare,
  markers,
}: {
  active?: boolean;
  payload?: { payload: ChartPoint }[];
  format: (n: number) => string;
  compare: boolean;
  markers: Marker[];
}) {
  const p = payload?.[0]?.payload;
  if (!active || !p) return null;
  const marker = markers.find((m) => m.date === p.date);
  return (
    <div className="min-w-40 rounded-lg border border-border bg-surface px-3 py-2 text-sm shadow-lg">
      <div className="mb-1 text-xs text-text-2">{shortDate(p.date)}</div>
      <div className="flex items-center justify-between gap-4">
        <span className="flex items-center gap-1.5 text-text-2">
          <span className="h-2 w-2 rounded-full bg-brand" /> This period
        </span>
        <span className="num font-semibold">{format(p.value)}</span>
      </div>
      {compare && p.previous != null && (
        <div className="mt-0.5 flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-text-2">
            <span className="h-0.5 w-2 bg-text-2" /> Previous
          </span>
          <span className="num text-text-2">{format(p.previous)}</span>
        </div>
      )}
      {marker && (
        <div className="mt-2 border-t border-border pt-1.5 text-xs font-medium">
          ◆ {marker.label}
        </div>
      )}
    </div>
  );
}

export function TrendChart({
  id,
  data,
  kind,
  unit = "count",
  currency = "USD",
  compare = false,
  markers = [],
  height = 240,
}: {
  id: string;
  data: ChartPoint[];
  kind: "area" | "bar";
  unit?: Unit;
  currency?: string;
  compare?: boolean;
  markers?: Marker[];
  height?: number;
}) {
  const format = (n: number) => formatMetric(n, unit, currency, true);
  const gradient = `fill-${id.replace(/\W/g, "-")}`;
  const dates = new Set(data.map((d) => d.date));
  const visibleMarkers = markers.filter((m) => dates.has(m.date));

  return (
    <div className="w-full" style={{ height }}>
      <ResponsiveContainer>
        <ComposedChart data={data} margin={{ left: 0, right: 8, top: 14 }}>
          <defs>
            <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--brand)" stopOpacity={0.14} />
              <stop offset="100%" stopColor="var(--brand)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis dataKey="date" tickFormatter={shortDate} minTickGap={48} {...axis} />
          <YAxis
            tickFormatter={format}
            width={60}
            reversed={unit === "position"}
            allowDecimals={unit !== "count"}
            domain={unit === "position" ? ["auto", "auto"] : [0, "auto"]}
            {...axis}
          />
          <Tooltip
            content={<TooltipBox format={format} compare={compare} markers={visibleMarkers} />}
            cursor={kind === "bar" ? { fill: "var(--muted)" } : { stroke: "var(--border-strong)" }}
          />
          {visibleMarkers.map((m) => (
            <ReferenceLine
              key={m.date + m.label}
              x={m.date}
              stroke="var(--text-2)"
              strokeDasharray="2 3"
              strokeOpacity={0.7}
              label={{ value: "◆", position: "top", fill: "var(--text-2)", fontSize: 10 }}
            />
          ))}
          {kind === "bar" ? (
            <Bar
              dataKey="value"
              fill="var(--brand)"
              fillOpacity={0.85}
              radius={[3, 3, 0, 0]}
              maxBarSize={22}
            />
          ) : (
            <Area
              type="monotone"
              dataKey="value"
              stroke="var(--brand)"
              strokeWidth={2}
              fill={`url(#${gradient})`}
              activeDot={{ r: 4, strokeWidth: 2, stroke: "var(--surface)" }}
            />
          )}
          {compare && (
            <Line
              type="monotone"
              dataKey="previous"
              stroke="var(--text-2)"
              strokeOpacity={0.6}
              strokeDasharray="4 4"
              strokeWidth={1.5}
              dot={false}
              activeDot={false}
            />
          )}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

export function Sparkline({
  id,
  data,
  good,
}: {
  id: string;
  data: ChartPoint[];
  good: boolean | null;
}) {
  const color = good == null ? "var(--text-2)" : good ? "var(--good)" : "var(--bad)";
  const gradient = `spark-${id.replace(/\W/g, "-")}`;
  return (
    <div className="h-10 w-full">
      <ResponsiveContainer>
        <AreaChart data={data} margin={{ top: 2, bottom: 2, left: 0, right: 0 }}>
          <defs>
            <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.18} />
              <stop offset="100%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <YAxis hide domain={["dataMin", "dataMax"]} />
          <Area
            type="monotone"
            dataKey="value"
            stroke={color}
            strokeWidth={1.5}
            fill={`url(#${gradient})`}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export interface CompareSeries {
  name: string;
  points: { date: string; value: number }[];
  you?: boolean;
}

const RIVAL_COLORS = ["#94a3b8", "#d97706", "#0d9488", "#a855f7", "#64748b"];

/** You (accent colour, thick) against competitors (muted lines). */
export function CompareChart({
  series,
  height = 260,
}: {
  series: CompareSeries[];
  height?: number;
}) {
  const dates = [...new Set(series.flatMap((s) => s.points.map((p) => p.date)))].sort();
  const rows = dates.map((date) => {
    const row: Record<string, string | number> = { date };
    for (const s of series) {
      const p = s.points.find((x) => x.date === date);
      if (p) row[s.name] = p.value;
    }
    return row;
  });
  let rival = 0;
  const colors = series.map((s) =>
    s.you ? "var(--brand)" : RIVAL_COLORS[rival++ % RIVAL_COLORS.length],
  );
  const format = (n: number) => formatMetric(n, "count", "USD", true);
  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1 px-2 text-sm">
        {series.map((s, i) => (
          <span key={s.name} className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: colors[i] }} />
            <span className={s.you ? "font-medium" : "text-text-2"}>{s.name}</span>
          </span>
        ))}
      </div>
      <div className="w-full" style={{ height }}>
        <ResponsiveContainer>
          <ComposedChart data={rows} margin={{ left: 0, right: 8, top: 8 }}>
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis dataKey="date" tickFormatter={shortDate} minTickGap={48} {...axis} />
            <YAxis tickFormatter={format} width={56} {...axis} />
            <Tooltip
              formatter={(v) => format(Number(v))}
              labelFormatter={(l) => `Week to ${shortDate(String(l))}`}
              contentStyle={{
                background: "var(--surface)",
                border: "1px solid var(--border)",
                borderRadius: 8,
                fontSize: 13,
              }}
            />
            {series.map((s, i) => (
              <Line
                key={s.name}
                type="monotone"
                dataKey={s.name}
                stroke={colors[i]}
                strokeWidth={s.you ? 2.5 : 1.75}
                dot={false}
                connectNulls
              />
            ))}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
