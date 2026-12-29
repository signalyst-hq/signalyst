import "server-only";
import {
  breakdownTotals,
  competitorFeed,
  getSetting,
  listConnections,
  metricSeries,
  setSetting,
} from "@signalyst/db";
import {
  addDays,
  detect,
  goalPace,
  lostPages,
  METRICS,
  type MetricKey,
  shareOfVoice,
  todayIso,
} from "@signalyst/shared";
import { metricSources } from "@/lib/data";
import { eventLabels } from "@/lib/decisions";
import { db } from "@/lib/server";

/**
 * Alerts: sudden drops and spikes in search visibility, revenue and visitors,
 * each with what moved, by how much against its baseline, since when, and a
 * likely cause read from the data we have. Plus goals with pace. No AI calls.
 */

type P = { id: string; workspaceId: string; name: string; url: string | null; currency: string };

export type Area = "search" | "revenue" | "visitors" | "product" | "goal";

export interface Alert {
  id: string;
  area: Area;
  severity: "high" | "medium";
  title: string;
  detail: string;
  cause?: string;
  since?: string;
}

export interface Goal {
  metric: MetricKey;
  target: number;
  period: "week" | "month";
}

export const AREA_LABEL: Record<Area, string> = {
  search: "Search visibility",
  revenue: "Revenue",
  visitors: "Visitors",
  product: "Product",
  goal: "Goals",
};

/** What to watch, and whether a drop or a spike is the bad news. */
const WATCH: {
  metric: MetricKey;
  area: Area;
  bad: "drop" | "spike" | "both";
  minBaseline?: number;
}[] = [
  { metric: "search.impressions", area: "search", bad: "drop", minBaseline: 20 },
  { metric: "search.clicks", area: "search", bad: "drop", minBaseline: 3 },
  { metric: "search.position", area: "search", bad: "spike", minBaseline: 1 },
  { metric: "revenue.amount", area: "revenue", bad: "both", minBaseline: 10 },
  { metric: "revenue.mrr", area: "revenue", bad: "drop", minBaseline: 10 },
  { metric: "revenue.new_subs", area: "revenue", bad: "drop", minBaseline: 1 },
  { metric: "revenue.failed_payments", area: "revenue", bad: "spike", minBaseline: 1 },
  { metric: "revenue.refunds", area: "revenue", bad: "spike", minBaseline: 5 },
  { metric: "revenue.churned_subs", area: "revenue", bad: "spike", minBaseline: 1 },
  { metric: "traffic.visits", area: "visitors", bad: "both", minBaseline: 10 },
  { metric: "product.signups", area: "product", bad: "drop", minBaseline: 2 },
  { metric: "product.active_users", area: "product", bad: "drop", minBaseline: 5 },
];

const pct = (n: number) => `${n > 0 ? "+" : ""}${n}%`;

export async function goals(p: { id: string; workspaceId: string }) {
  return (await getSetting<Goal[] | null>(db(), p.workspaceId, `goals:${p.id}`)) ?? [];
}

export async function saveGoals(p: { id: string; workspaceId: string }, list: Goal[]) {
  await setSetting(db(), p.workspaceId, `goals:${p.id}`, list.slice(0, 12));
}

export async function buildAlerts(p: P): Promise<Alert[]> {
  const to = todayIso();
  const from = addDays(to, -45);
  const [sources, conns, feed, labels] = await Promise.all([
    metricSources(p.id),
    listConnections(db(), p.id),
    competitorFeed(db(), p.id, addDays(to, -10), 50),
    eventLabels(p),
  ]);
  const broken = conns.filter((c) => c.status === "error").map((c) => c.source);
  const rivalMove = feed.find((e) => labels[e.id]?.d === "act");
  const out: Alert[] = [];
  const changes = new Map<string, number>();

  for (const w of WATCH) {
    const source = sources.get(w.metric);
    if (!source) continue;
    const raw = await metricSeries(db(), p.id, w.metric, from, addDays(to, -1), source);
    // Position is only meaningful on days with impressions (0 = no data).
    const series = w.metric === "search.position" ? raw.filter((x) => x.value > 0) : raw;
    const info = METRICS[w.metric];
    const a = detect(series, {
      kind: info.kind === "level" ? "level" : "flow",
      minBaseline: w.minBaseline,
    });
    if (!a) continue;
    changes.set(w.metric, a.change);
    if (w.bad !== "both" && a.direction !== w.bad) continue;
    const label = info.label;
    const fmt = (v: number) =>
      info.unit === "money"
        ? new Intl.NumberFormat("en", {
            style: "currency",
            currency: p.currency,
            maximumFractionDigits: 0,
          }).format(v)
        : info.unit === "position"
          ? v.toFixed(1)
          : Math.round(v).toLocaleString("en");
    const per = info.kind === "level" ? "" : "/day";
    out.push({
      id: `${w.metric}:${a.direction}:${a.since}`,
      area: w.area,
      severity: Math.abs(a.change) >= 50 || w.area === "search" ? "high" : "medium",
      title:
        w.metric === "search.position"
          ? `Average Google position ${a.direction === "spike" ? "worsened" : "improved"}: ${fmt(a.baseline)} → ${fmt(a.recent)}`
          : `${label} ${a.direction === "drop" ? "dropped" : "jumped"} ${Math.abs(a.change)}%`,
      detail: `${fmt(a.recent)}${per} now vs ${fmt(a.baseline)}${per} usual (${pct(a.change)}), since ${a.since}.`,
      since: a.since,
    });
  }

  // Search: pages that stopped getting clicks (lost visibility or de-indexed).
  if (sources.get("search.clicks")) {
    const [before, recent] = await Promise.all([
      breakdownTotals(db(), {
        projectId: p.id,
        source: "gsc",
        metric: "search.clicks",
        dimensionType: "page",
        from: addDays(to, -35),
        to: addDays(to, -8),
        limit: 100,
      }),
      breakdownTotals(db(), {
        projectId: p.id,
        source: "gsc",
        metric: "search.clicks",
        dimensionType: "page",
        from: addDays(to, -7),
        to,
        limit: 300,
      }),
    ]);
    const lost = lostPages(before, recent);
    if (lost.length)
      out.push({
        id: `pages-lost:${lost
          .map((l) => l.page)
          .slice(0, 3)
          .join(",")}`,
        area: "search",
        severity: "high",
        title: `${lost.length} page${lost.length === 1 ? "" : "s"} stopped getting Google clicks`,
        detail: `${lost
          .slice(0, 4)
          .map(
            (l) =>
              `${l.page.replace(/^https?:\/\/[^/]+/, "") || "/"} (${l.before} clicks the 4 weeks before)`,
          )
          .join(", ")}. Check them in Search Console → Pages for "Not indexed".`,
      });
  }

  // AI answers: share of voice drop between the last two runs.
  const runs =
    (await getSetting<
      { at: string; answers: { named: { name: string }[]; error?: string }[] }[] | null
    >(db(), p.workspaceId, `geo_runs:${p.id}`)) ?? [];
  if (runs.length >= 2) {
    const sov = (r: (typeof runs)[number]) =>
      shareOfVoice(
        r.answers.filter((a) => !a.error).map((a) => a.named as never),
        [p.name],
      )[p.name] ?? 0;
    const [prev, last] = [runs.at(-2), runs.at(-1)] as [
      (typeof runs)[number],
      (typeof runs)[number],
    ];
    const d = sov(last) - sov(prev);
    if (d <= -15)
      out.push({
        id: `ai-sov:${last.at.slice(0, 10)}`,
        area: "search",
        severity: "high",
        title: `AI answers name you less: ${sov(prev)}% → ${sov(last)}%`,
        detail: `Share of voice in AI assistant answers fell ${Math.abs(d)} points between ${prev.at.slice(0, 10)} and ${last.at.slice(0, 10)}. See Discovery → AI answers.`,
      });
  }

  // Visitors by channel: which channel moved most (last 7 days vs the 4 weeks before, per week).
  let channelCause: string | undefined;
  if (sources.get("traffic.visits") === "ga4") {
    const [now, before] = await Promise.all([
      breakdownTotals(db(), {
        projectId: p.id,
        source: "ga4",
        metric: "traffic.visits",
        dimensionType: "channel",
        from: addDays(to, -7),
        to,
        limit: 20,
      }),
      breakdownTotals(db(), {
        projectId: p.id,
        source: "ga4",
        metric: "traffic.visits",
        dimensionType: "channel",
        from: addDays(to, -35),
        to: addDays(to, -8),
        limit: 20,
      }),
    ]);
    const moves = before
      .map((b) => ({
        ch: b.label,
        d: (now.find((x) => x.label === b.label)?.value ?? 0) - b.value / 4,
      }))
      .sort((a, b) => Math.abs(b.d) - Math.abs(a.d));
    if (moves[0] && Math.abs(moves[0].d) >= 5)
      channelCause = `Mostly ${moves[0].ch} (${moves[0].d > 0 ? "+" : ""}${Math.round(moves[0].d)} visits a week).`;
  }

  // Likely causes, from what else moved.
  for (const a of out) {
    const m = a.id.split(":")[0] as string;
    const src = sources.get(m as MetricKey);
    const causes: string[] = [];
    if (src && broken.includes(src))
      causes.push(`The ${src.toUpperCase()} sync is failing, so data may be missing.`);
    if (m === "traffic.visits") {
      const imp = changes.get("search.impressions");
      if (imp !== undefined && imp <= -25)
        causes.push(`Google impressions are down ${Math.abs(imp)}% too.`);
      if (channelCause) causes.push(channelCause);
    }
    if (m === "search.clicks" || m === "search.impressions") {
      const pos = changes.get("search.position");
      if (pos !== undefined && pos >= 20) causes.push(`Average position worsened ${pos}%.`);
    }
    if (m === "product.signups") {
      const v = changes.get("traffic.visits");
      causes.push(
        v !== undefined && v <= -25
          ? `Fewer visitors (${pct(v)}).`
          : "Visitors are steady, so signup conversion fell.",
      );
    }
    if (m === "revenue.amount" || m === "revenue.new_subs") {
      const f = changes.get("revenue.failed_payments");
      if (f !== undefined && f >= 30) causes.push(`Failed payments are up ${f}%.`);
    }
    if (rivalMove && (a.area === "revenue" || a.area === "product"))
      causes.push(`Around the same time ${rivalMove.competitor}: ${rivalMove.title}.`);
    if (causes.length) a.cause = causes.join(" ");
  }

  // Funnels: steps whose conversion fell vs the week before.
  {
    const { funnels, runFunnel } = await import("@/lib/funnels");
    const { funnelDrops } = await import("@signalyst/shared");
    const { period } = await import("@/lib/data");
    for (const f of await funnels(p)) {
      const { rows } = await runFunnel(p.id, f, period("7d"));
      for (const r of funnelDrops(rows)) {
        const i = rows.indexOf(r);
        out.push({
          id: `funnel:${f.id}:${i}:${to}`,
          area: "product",
          severity: "high",
          title: `${f.name}: ${rows[i - 1]?.label} → ${r.label} conversion fell`,
          detail: `${((r.conversion ?? 0) * 100).toFixed(1)}% this week vs ${((r.previousConversion ?? 0) * 100).toFixed(1)}% the week before (${r.change} pts).`,
          cause:
            r.previous > r.count && (rows[i - 1]?.count ?? 0) >= (rows[i - 1]?.previous ?? 0)
              ? `Same or more people reached "${rows[i - 1]?.label}" but fewer went on: look at that step's page or flow.`
              : `Fewer people reached "${rows[i - 1]?.label}" too.`,
        });
      }
    }
  }

  // Goals and pace.
  for (const g of await goals(p)) {
    const source = sources.get(g.metric);
    if (!source) continue;
    const now = new Date();
    const start =
      g.period === "month" ? `${to.slice(0, 8)}01` : addDays(to, -((now.getUTCDay() + 6) % 7));
    const total =
      g.period === "month" ? new Date(now.getUTCFullYear(), now.getUTCMonth() + 1, 0).getDate() : 7;
    const gone = Math.max(1, Math.round((Date.parse(to) - Date.parse(start)) / 86400_000) + 1);
    const series = await metricSeries(db(), p.id, g.metric, start, to, source);
    const info = METRICS[g.metric];
    const soFar =
      info.kind === "level" ? (series.at(-1)?.value ?? 0) : series.reduce((s, x) => s + x.value, 0);
    const pace = goalPace(soFar, gone, total, g.target, info.kind === "level" ? "level" : "flow");
    out.push({
      id: `goal:${g.metric}:${g.period}`,
      area: "goal",
      severity: pace.onTrack ? "medium" : "high",
      title: `${info.label} goal: ${pace.pct}% of ${g.target.toLocaleString("en")} this ${g.period}`,
      detail: `${Math.round(soFar).toLocaleString("en")} so far, on pace for ${Math.round(pace.projected).toLocaleString("en")}. ${pace.onTrack ? "On track." : "Behind pace."}`,
    });
  }

  const order: Area[] = ["search", "revenue", "visitors", "product", "goal"];
  return out.sort(
    (a, b) => order.indexOf(a.area) - order.indexOf(b.area) || (a.severity === "high" ? -1 : 1),
  );
}

/** Post alerts not sent before to the project's Slack webhook (scheduled runs). */
export async function sendNewAlertsToSlack(p: P) {
  const { slackWebhook, sendBriefToSlack } = await import("@/lib/decisions");
  const url = await slackWebhook(p);
  if (!url) return 0;
  const sentKey = `alerts_sent:${p.id}`;
  const sent = new Set((await getSetting<string[] | null>(db(), p.workspaceId, sentKey)) ?? []);
  const fresh = (await buildAlerts(p)).filter((a) => a.area !== "goal" && !sent.has(a.id));
  if (!fresh.length) return 0;
  await sendBriefToSlack(
    url,
    [
      `## Signalyst alerts for ${p.name}`,
      ...fresh.map((a) => `- **${a.title}**. ${a.detail}${a.cause ? ` Likely: ${a.cause}` : ""}`),
    ].join("\n"),
  );
  for (const a of fresh) sent.add(a.id);
  await setSetting(db(), p.workspaceId, sentKey, [...sent].slice(-300));
  return fresh.length;
}
