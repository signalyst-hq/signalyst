import "server-only";
import { randomBytes } from "node:crypto";
import { breakdownTotals, getSetting, metricSeries, setSetting } from "@signalyst/db";
import {
  type FunnelStepCount,
  funnelRows,
  isMetricKey,
  METRICS,
  type MetricKey,
} from "@signalyst/shared";
import { metricSources, type Period } from "@/lib/data";
import { db } from "@/lib/server";

/**
 * Funnels from any connected data. A step is a metric (visits, signups, new
 * subscriptions…), visits to a page (GA4 landing pages or Cloudflare pages), or
 * a product event (Amplitude). Tools aren't joined per person, so funnels are
 * aggregate step counts for the period, compared with the period before.
 */

export type FunnelStep =
  | { type: "metric"; metric: MetricKey; label?: string }
  | { type: "page"; source: "ga4" | "cloudflare"; path: string; label?: string }
  | { type: "event"; name: string; label?: string };

export interface Funnel {
  id: string;
  name: string;
  steps: FunnelStep[];
}

export const TEMPLATES: Omit<Funnel, "id">[] = [
  {
    name: "Visit → Signup → Paid",
    steps: [
      { type: "metric", metric: "traffic.visits" },
      { type: "metric", metric: "product.signups" },
      { type: "metric", metric: "revenue.new_subs" },
    ],
  },
  {
    name: "Landing → Pricing → Checkout",
    steps: [
      { type: "page", source: "ga4", path: "/", label: "Home page" },
      { type: "page", source: "ga4", path: "/pricing", label: "Pricing page" },
      { type: "page", source: "ga4", path: "/checkout", label: "Checkout" },
    ],
  },
  {
    name: "Trial → Paid",
    steps: [
      { type: "metric", metric: "revenue.trials_started" },
      { type: "metric", metric: "revenue.trials_converted" },
    ],
  },
];

const key = (pid: string) => `funnels:${pid}`;

export async function funnels(p: { id: string; workspaceId: string }) {
  return (await getSetting<Funnel[] | null>(db(), p.workspaceId, key(p.id))) ?? [];
}

export async function saveFunnel(
  p: { id: string; workspaceId: string },
  f: Omit<Funnel, "id"> & { id?: string },
) {
  const all = await funnels(p);
  const id = f.id && all.some((x) => x.id === f.id) ? f.id : randomBytes(6).toString("hex");
  const next = { id, name: f.name.slice(0, 80) || "Funnel", steps: f.steps.slice(0, 6) };
  await setSetting(
    db(),
    p.workspaceId,
    key(p.id),
    [...all.filter((x) => x.id !== id), next].slice(-20),
  );
  return next;
}

export async function deleteFunnel(p: { id: string; workspaceId: string }, id: string) {
  await setSetting(
    db(),
    p.workspaceId,
    key(p.id),
    (await funnels(p)).filter((x) => x.id !== id),
  );
}

export function stepLabel(s: FunnelStep) {
  if (s.label) return s.label;
  if (s.type === "metric") return METRICS[s.metric]?.label ?? s.metric;
  if (s.type === "page") return `Visits to ${s.path}`;
  return `Event: ${s.name}`;
}

/** Where a step's number comes from, for the "sources" note. */
export function stepSource(s: FunnelStep, sources: Map<MetricKey, string>) {
  if (s.type === "metric") return sources.get(s.metric) ?? "not connected";
  if (s.type === "page") return s.source;
  return "amplitude";
}

async function countStep(
  projectId: string,
  s: FunnelStep,
  from: string,
  to: string,
  sources: Map<MetricKey, string>,
) {
  if (s.type === "metric") {
    if (!isMetricKey(s.metric)) return 0;
    const src = sources.get(s.metric);
    if (!src) return 0;
    const rows = await metricSeries(db(), projectId, s.metric, from, to, src);
    return METRICS[s.metric].kind === "level"
      ? (rows.at(-1)?.value ?? 0)
      : rows.reduce((a, r) => a + r.value, 0);
  }
  const [source, metric, dimensionType] =
    s.type === "page"
      ? [s.source, "traffic.visits", s.source === "ga4" ? "landing_page" : "page"]
      : ["amplitude", "product.events", "event"];
  const rows = await breakdownTotals(db(), {
    projectId,
    source,
    metric,
    dimensionType,
    from,
    to,
    limit: 1000,
  });
  if (s.type === "event") return rows.find((r) => r.label === s.name)?.value ?? 0;
  const path = s.path.replace(/^https?:\/\/[^/]+/, "") || "/";
  const pathOf = (u: string) =>
    (u.replace(/^https?:\/\/[^/]+/, "").split("?")[0] || "/").replace(/\/$/, "") || "/";
  const want = path.replace(/\/$/, "") || "/";
  return rows
    .filter((r) => (want === "/" ? pathOf(r.label) === "/" : pathOf(r.label).startsWith(want)))
    .reduce((a, r) => a + r.value, 0);
}

export async function runFunnel(projectId: string, f: Pick<Funnel, "steps">, per: Period) {
  const sources = await metricSources(projectId);
  const counts: FunnelStepCount[] = [];
  for (const s of f.steps)
    counts.push({
      label: stepLabel(s),
      count: await countStep(projectId, s, per.from, per.to, sources),
      previous: await countStep(projectId, s, per.prevFrom, per.prevTo, sources),
    });
  return { rows: funnelRows(counts), sources: f.steps.map((s) => stepSource(s, sources)) };
}

/** Options for the step picker. */
export async function stepOptions(projectId: string, per: Period) {
  const sources = await metricSources(projectId);
  const [ga4Pages, cfPages, events] = await Promise.all([
    breakdownTotals(db(), {
      projectId,
      source: "ga4",
      metric: "traffic.visits",
      dimensionType: "landing_page",
      from: per.from,
      to: per.to,
      limit: 40,
    }),
    breakdownTotals(db(), {
      projectId,
      source: "cloudflare",
      metric: "traffic.visits",
      dimensionType: "page",
      from: per.from,
      to: per.to,
      limit: 40,
    }),
    breakdownTotals(db(), {
      projectId,
      source: "amplitude",
      metric: "product.events",
      dimensionType: "event",
      from: per.from,
      to: per.to,
      limit: 60,
    }),
  ]);
  return {
    metrics: [...sources.keys()].map((m) => ({
      value: m,
      label: `${METRICS[m].label} (${sources.get(m)})`,
    })),
    pages: [
      ...ga4Pages.map((r) => ({ value: `ga4|${r.label}`, label: `${r.label} (GA4)` })),
      ...cfPages.map((r) => ({ value: `cloudflare|${r.label}`, label: `${r.label} (Cloudflare)` })),
    ],
    events: events.map((r) => ({ value: r.label, label: r.label })),
  };
}

/** First step split by channel / country / device, where GA4 has it. */
export async function firstStepBreakdown(
  projectId: string,
  f: Pick<Funnel, "steps">,
  per: Period,
  dim: string,
) {
  const s = f.steps[0];
  if (!s || !["channel", "country", "device", "source"].includes(dim)) return null;
  const ga4Visits =
    (s.type === "metric" &&
      s.metric === "traffic.visits" &&
      (await metricSources(projectId)).get("traffic.visits") === "ga4") ||
    (s.type === "page" && s.source === "ga4" && false);
  if (!ga4Visits) return null;
  return breakdownTotals(db(), {
    projectId,
    source: "ga4",
    metric: "traffic.visits",
    dimensionType: dim,
    from: per.from,
    to: per.to,
    limit: 10,
  });
}
