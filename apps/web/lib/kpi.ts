import "server-only";
import { breakdownTotals, competitorFeed } from "@signalyst/db";
import { addDays, METRICS, type MetricKey, todayIso } from "@signalyst/shared";
import { type Kpi, metricWithPrevious, type Period } from "@/lib/data";
import { eventLabels } from "@/lib/decisions";
import { db } from "@/lib/server";

/**
 * The KPI snapshot behind the KPI report page, the read-only share link and the
 * scheduled Slack report. Synced data only, no AI.
 */
export const KPI_ROWS: { metric: MetricKey; label: string }[] = [
  { metric: "product.signups", label: "Signups" },
  { metric: "product.active_users", label: "Active users" },
  { metric: "revenue.amount", label: "Revenue" },
  { metric: "revenue.mrr", label: "MRR" },
  { metric: "revenue.churned_subs", label: "Churned subscriptions" },
  { metric: "traffic.visits", label: "Website visits" },
  { metric: "search.clicks", label: "Google search clicks" },
  { metric: "search.impressions", label: "Google search impressions" },
];

export type KpiPeriod = "week" | "month";

export function kpiPeriod(kind: KpiPeriod): Period {
  const days = kind === "month" ? 30 : 7;
  const to = todayIso();
  const from = addDays(to, -(days - 1));
  const prevTo = addDays(from, -1);
  return { days, from, to, prevTo, prevFrom: addDays(prevTo, -(days - 1)) };
}

export function fmtKpi(v: number, metric: MetricKey, currency: string) {
  const unit = METRICS[metric].unit;
  if (unit === "money")
    return new Intl.NumberFormat("en", {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).format(v);
  if (unit === "position") return v.toFixed(1);
  return Math.round(v).toLocaleString("en");
}

export async function kpiSnapshot(
  project: { id: string; workspaceId: string; name: string; currency?: string },
  kind: KpiPeriod,
) {
  const per = kpiPeriod(kind);
  const currency = project.currency ?? "USD";
  const [kpis, channels, feed, labels] = await Promise.all([
    Promise.all(KPI_ROWS.map((r) => metricWithPrevious(project.id, r.metric, per))),
    breakdownTotals(db(), {
      projectId: project.id,
      source: "ga4",
      metric: "traffic.visits",
      dimensionType: "channel",
      from: per.from,
      to: per.to,
      limit: 6,
    }),
    competitorFeed(db(), project.id, per.from, 200),
    eventLabels(project),
  ]);
  const rows = KPI_ROWS.flatMap((r, i) => {
    const k = kpis[i];
    return k ? [{ ...r, k }] : [];
  }) as { metric: MetricKey; label: string; k: Kpi }[];
  const highlights = feed
    .map((e) => ({ e, l: labels[e.id] }))
    .filter((x) => x.l && x.l.d !== "ignore")
    .slice(0, 6);
  const title = `${project.name}: ${kind === "month" ? "monthly" : "weekly"} KPI report, ${per.from} to ${per.to}`;
  const markdown = [
    `## ${title}`,
    "",
    ...rows.map((r) => {
      const ch =
        r.k.change === null ? "new" : `${r.k.change > 0 ? "+" : ""}${r.k.change.toFixed(0)}%`;
      return `- ${r.label}: **${fmtKpi(r.k.current, r.metric, currency)}** (${ch} vs ${fmtKpi(r.k.previous, r.metric, currency)})`;
    }),
    channels.length
      ? `\nTop channels: ${channels.map((c) => `${c.label} ${c.value}`).join(", ")}`
      : "",
    highlights.length
      ? `\nCompetitors:\n${highlights.map((x) => `- ${x.e.competitor}: ${x.e.title} (${x.l?.d === "act" ? "act this week" : "watch"})`).join("\n")}`
      : "",
  ].join("\n");
  return { per, currency, rows, channels, highlights, title, markdown };
}
