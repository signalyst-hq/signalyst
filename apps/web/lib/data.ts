import "server-only";
import { SOURCE_PREFERENCE } from "@signalyst/connectors";
import {
  availableMetrics,
  breakdownDaily,
  breakdownTotals,
  listConnections,
  listEvents,
  metricSeries,
} from "@signalyst/db";
import {
  addDays,
  eachDay,
  isMetricKey,
  METRICS,
  type MetricKey,
  todayIso,
} from "@signalyst/shared";
import { cache } from "react";
import { type PlatformId, platformId, WEB_ONLY } from "./platform";
import { parseRange } from "./range";
import { db } from "./server";

export interface Period {
  days: number;
  from: string;
  to: string;
  prevFrom: string;
  prevTo: string;
}

export function period(rangeId?: string): Period {
  const { days } = parseRange(rangeId);
  const to = todayIso();
  const from = addDays(to, -(days - 1));
  const prevTo = addDays(from, -1);
  const prevFrom = addDays(prevTo, -(days - 1));
  return { days, from, to, prevFrom, prevTo };
}

/** metric → the one source to read it from (never double counts visits). */
export const metricSources = cache(async (projectId: string): Promise<Map<MetricKey, string>> => {
  const rows = await availableMetrics(db(), projectId);
  const bySource = new Map<string, Set<string>>();
  for (const r of rows) {
    const set = bySource.get(r.metric) ?? new Set();
    set.add(r.source);
    bySource.set(r.metric, set);
  }
  const out = new Map<MetricKey, string>();
  for (const [metric, sources] of bySource) {
    if (!isMetricKey(metric)) continue;
    const preferred = SOURCE_PREFERENCE[metric]?.find((s) => sources.has(s));
    out.set(metric, preferred ?? [...sources][0] ?? "");
  }
  return out;
});

/** metric → every source that has it, usual one first (for the source picker). */
export const metricSourceOptions = cache(
  async (projectId: string): Promise<Map<MetricKey, string[]>> => {
    const rows = await availableMetrics(db(), projectId);
    const out = new Map<MetricKey, string[]>();
    for (const r of rows) {
      if (!isMetricKey(r.metric)) continue;
      const list = out.get(r.metric) ?? [];
      if (!list.includes(r.source)) list.push(r.source);
      out.set(r.metric, list);
    }
    for (const [m, list] of out) {
      const pref: readonly string[] = SOURCE_PREFERENCE[m] ?? [];
      const rank = (x: string) => (pref.includes(x) ? pref.indexOf(x) : 99);
      list.sort((a, b) => rank(a) - rank(b));
    }
    return out;
  },
);

export const connectedSources = cache(async (projectId: string) => {
  const conns = await listConnections(db(), projectId);
  return new Set(conns.map((c) => c.source));
});

export interface Point {
  date: string;
  value: number;
  previous?: number;
}

export interface Kpi {
  metric: MetricKey;
  label: string;
  unit: (typeof METRICS)[MetricKey]["unit"];
  better: "up" | "down";
  source: string;
  current: number;
  previous: number;
  change: number | null;
  points: Point[];
  /** With a platform filter: why this number isn't split ("Web only", "All platforms"). */
  scopeNote?: string;
}

/**
 * Daily values of one metric for one platform, from the tool's per-platform
 * breakdown. Null when that tool doesn't split this metric by platform.
 */
async function platformSeries(
  projectId: string,
  metric: MetricKey,
  platform: PlatformId,
  from: string,
  to: string,
) {
  const rows = await breakdownDaily(db(), {
    projectId,
    metric,
    dimensionType: "platform",
    from,
    to,
  });
  if (!rows.length) return null;
  const byDay = new Map<string, number>();
  for (const r of rows)
    if (platformId(r.label) === platform) byDay.set(r.date, (byDay.get(r.date) ?? 0) + r.value);
  return [...byDay].map(([date, value]) => ({ date, value }));
}

function fill(rows: { date: string; value: number }[], from: string, to: string) {
  const map = new Map(rows.map((r) => [r.date, r.value]));
  return eachDay(from, to).map((date) => ({ date, value: map.get(date) ?? 0 }));
}

function summarize(metric: MetricKey, rows: { date: string; value: number }[]) {
  if (rows.length === 0) return 0;
  if (metric === "search.position") {
    const v = rows.filter((r) => r.value > 0);
    return v.length ? v.reduce((a, r) => a + r.value, 0) / v.length : 0;
  }
  if (METRICS[metric].kind === "flow") return rows.reduce((a, r) => a + r.value, 0);
  return rows[rows.length - 1]?.value ?? 0;
}

/** Daily series for the period, with the previous period lined up day by day. */
export async function metricWithPrevious(
  projectId: string,
  metric: MetricKey,
  p: Period,
  platform?: PlatformId,
  /** Read this tool's numbers instead of the metric's usual source. */
  sourceOverride?: string,
) {
  const source = sourceOverride ?? (await metricSources(projectId)).get(metric);
  if (!source) return null;
  let rows = await metricSeries(db(), projectId, metric, p.prevFrom, p.to, source);
  let scopeNote: string | undefined;
  if (platform) {
    if (WEB_ONLY.has(source)) {
      if (platform !== "web") {
        rows = [];
        scopeNote = "Web only";
      }
    } else {
      const split = await platformSeries(projectId, metric, platform, p.prevFrom, p.to);
      if (split) rows = split;
      else scopeNote = "All platforms";
    }
  }
  const current = fill(rows, p.from, p.to);
  const previous = fill(rows, p.prevFrom, p.prevTo);
  const points: Point[] = current.map((c, i) => ({ ...c, previous: previous[i]?.value ?? 0 }));
  const cur = summarize(metric, current);
  const prev = summarize(metric, previous);
  const info = METRICS[metric];
  const kpi: Kpi = {
    metric,
    label: info.label,
    unit: info.unit,
    better: info.better,
    source,
    current: cur,
    previous: prev,
    change: prev === 0 ? null : ((cur - prev) / Math.abs(prev)) * 100,
    points,
    scopeNote,
  };
  return kpi;
}

export async function kpis(
  projectId: string,
  metrics: MetricKey[],
  p: Period,
  platform?: PlatformId,
) {
  const all = await Promise.all(metrics.map((m) => metricWithPrevious(projectId, m, p, platform)));
  return all.filter((k): k is Kpi => k !== null);
}

/** Weekly totals instead of daily points for long ranges, so charts stay readable. */
export function bucket(points: Point[], metric: MetricKey): Point[] {
  if (points.length <= 120) return points;
  const flow = METRICS[metric].kind === "flow";
  const out: Point[] = [];
  for (let i = 0; i < points.length; i += 7) {
    const chunk = points.slice(i, i + 7);
    const pick = (k: "value" | "previous") =>
      flow ? chunk.reduce((a, c) => a + (c[k] ?? 0), 0) : (chunk[chunk.length - 1]?.[k] ?? 0);
    out.push({ date: chunk[0]?.date ?? "", value: pick("value"), previous: pick("previous") });
  }
  return out;
}

export async function breakdown(
  projectId: string,
  source: string,
  metric: MetricKey,
  dimensionType: string,
  p: Period,
  limit = 8,
) {
  return breakdownTotals(db(), {
    projectId,
    source,
    metric,
    dimensionType,
    from: p.from,
    to: p.to,
    limit,
  });
}

export async function eventMarkers(projectId: string, p: Period) {
  const rows = await listEvents(db(), projectId, p.from, p.to);
  return rows.map((e) => ({ date: e.occurredAt.slice(0, 10), label: e.title, kind: e.kind }));
}

const FUNNEL: { metric: MetricKey; label: string }[] = [
  { metric: "traffic.visits", label: "Visits" },
  { metric: "product.signups", label: "Signups" },
  { metric: "revenue.trials_started", label: "Trials" },
  { metric: "revenue.new_subs", label: "New customers" },
];

/** Visits → signups → trials → customers for the period, when the sources exist. */
export async function funnel(projectId: string, p: Period) {
  const cards = await kpis(
    projectId,
    FUNNEL.map((f) => f.metric),
    p,
  );
  return FUNNEL.flatMap((f) => {
    const k = cards.find((c) => c.metric === f.metric);
    return k ? [{ label: f.label, value: k.current, previous: k.previous }] : [];
  });
}

/** Your own visits per week, ending on each of the given dates. */
export async function weeklyVisits(projectId: string, dates: string[]) {
  const source = (await metricSources(projectId)).get("traffic.visits");
  if (!source || dates.length === 0) return [];
  const first = addDays(dates[0] ?? todayIso(), -6);
  const rows = await metricSeries(db(), projectId, "traffic.visits", first, todayIso(), source);
  return dates.map((date) => {
    const from = addDays(date, -6);
    const value = rows
      .filter((r) => r.date >= from && r.date <= date)
      .reduce((a, r) => a + r.value, 0);
    return { date, value };
  });
}

/** Which platforms a project's data comes from (for the platform filter). */
export const projectPlatforms = cache(async (projectId: string): Promise<PlatformId[]> => {
  const to = todayIso();
  const from = addDays(to, -364);
  const found = new Set<PlatformId>();
  for (const metric of ["product.events", "product.active_users", "traffic.visits"] as const) {
    const rows = await breakdownTotals(db(), {
      projectId,
      source: metric === "traffic.visits" ? "ga4" : "amplitude",
      metric,
      dimensionType: "platform",
      from,
      to,
      limit: 20,
    });
    for (const r of rows) {
      const id = platformId(r.label);
      if (id) found.add(id);
    }
  }
  const sources = await connectedSources(projectId);
  if ([...sources].some((s) => WEB_ONLY.has(s) || s === "ga4")) found.add("web");
  return (["ios", "android", "web", "mac"] as const).filter((p) => found.has(p));
});
