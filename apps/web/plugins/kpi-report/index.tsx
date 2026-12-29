import { breakdownTotals, competitorFeed } from "@signalyst/db";
import { type RenderCtx, registerPlugin } from "@signalyst/plugins";
import { addDays, METRICS, type MetricKey, todayIso } from "@signalyst/shared";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import Link from "next/link";
import { CopyText } from "@/components/copy-text";
import { PageHeader } from "@/components/ui";
import { metricWithPrevious, type Period } from "@/lib/data";
import { eventLabels } from "@/lib/decisions";
import { db } from "@/lib/server";

/**
 * KPI report: the numbers that matter for a week or a month next to the period
 * before, top channels and competitor highlights. Built from synced data with
 * no AI call, so opening it costs nothing.
 */

const ROWS: { metric: MetricKey; label?: string }[] = [
  { metric: "product.signups", label: "Signups" },
  { metric: "product.active_users", label: "Active users" },
  { metric: "revenue.amount", label: "Revenue" },
  { metric: "revenue.mrr", label: "MRR" },
  { metric: "revenue.churned_subs", label: "Churned subscriptions" },
  { metric: "traffic.visits", label: "Website visits" },
  { metric: "search.clicks", label: "Google search clicks" },
  { metric: "search.impressions", label: "Google search impressions" },
];

function periodOf(kind: string): Period {
  const days = kind === "month" ? 30 : 7;
  const to = todayIso();
  const from = addDays(to, -(days - 1));
  const prevTo = addDays(from, -1);
  return { days, from, to, prevTo, prevFrom: addDays(prevTo, -(days - 1)) };
}

function fmt(v: number, metric: MetricKey, currency: string) {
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

async function KpiReport({ project, searchParams }: RenderCtx) {
  const kind = searchParams?.period === "month" ? "month" : "week";
  const per = periodOf(kind);
  const currency = (project as RenderCtx["project"] & { currency?: string }).currency ?? "USD";
  const [kpis, channels, feed, labels] = await Promise.all([
    Promise.all(ROWS.map((r) => metricWithPrevious(project.id, r.metric, per))),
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
  const rows = ROWS.flatMap((r, i) => {
    const k = kpis[i];
    return k ? [{ ...r, k }] : [];
  });
  const highlights = feed
    .map((e) => ({ e, l: labels[e.id] }))
    .filter((x) => x.l && x.l.d !== "ignore")
    .slice(0, 6);
  const title = `${project.name}: ${kind === "month" ? "monthly" : "weekly"} KPI report, ${per.from} to ${per.to}`;
  const md = [
    `# ${title}`,
    "",
    ...rows.map((r) => {
      const k = r.k;
      const ch = k.change === null ? "new" : `${k.change > 0 ? "+" : ""}${k.change.toFixed(0)}%`;
      return `- ${r.label}: ${fmt(k.current, r.metric, currency)} (${ch} vs ${fmt(k.previous, r.metric, currency)})`;
    }),
    channels.length
      ? `\nTop channels: ${channels.map((c) => `${c.label} ${c.value}`).join(", ")}`
      : "",
    highlights.length
      ? `\nCompetitors:\n${highlights.map((x) => `- ${x.e.competitor}: ${x.e.title} (${x.l?.d})`).join("\n")}`
      : "",
  ].join("\n");

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="KPI report"
        description="The numbers that matter this week or month next to the period before. Built from synced data with no AI call."
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1.5">
          {(["week", "month"] as const).map((x) => (
            <Link
              key={x}
              href={`/p/${project.id}/x/kpi-report${x === "month" ? "?period=month" : ""}`}
              className={`rounded-full border px-3 py-1 text-sm ${kind === x ? "border-brand bg-brand/10 font-medium" : "border-border text-text-2"}`}
            >
              {x === "week" ? "Last 7 days" : "Last 30 days"}
            </Link>
          ))}
        </div>
        <CopyText text={md} label="Copy for email" />
      </div>
      <section className="card overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-text-2">
              <th className="px-5 py-2.5 font-medium">Metric</th>
              <th className="px-3 py-2.5 text-right font-medium">This period</th>
              <th className="px-3 py-2.5 text-right font-medium">Before</th>
              <th className="px-5 py-2.5 text-right font-medium">Change</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const k = r.k;
              const up = (k.change ?? 0) > 0;
              const good =
                k.change === null || k.change === 0
                  ? null
                  : (METRICS[r.metric].better === "up") === up;
              const Icon =
                k.change === null || k.change === 0 ? Minus : up ? ArrowUpRight : ArrowDownRight;
              return (
                <tr key={r.metric} className="border-t border-border">
                  <td className="px-5 py-2.5">
                    {r.label}
                    <span className="ml-1.5 text-xs text-text-2">{k.source}</span>
                  </td>
                  <td className="num px-3 py-2.5 text-right font-medium">
                    {fmt(k.current, r.metric, currency)}
                  </td>
                  <td className="num px-3 py-2.5 text-right text-text-2">
                    {fmt(k.previous, r.metric, currency)}
                  </td>
                  <td
                    className={`num px-5 py-2.5 text-right ${good === null ? "text-text-2" : good ? "text-good" : "text-bad"}`}
                  >
                    <span className="inline-flex items-center gap-1">
                      <Icon size={14} />
                      {k.change === null ? "new" : `${Math.abs(k.change).toFixed(0)}%`}
                    </span>
                  </td>
                </tr>
              );
            })}
            {!rows.length && (
              <tr>
                <td colSpan={4} className="px-5 py-8 text-center text-text-2">
                  No synced numbers yet. Connect a tool under Sources.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </section>
      <div className="grid gap-5 md:grid-cols-2">
        <section className="card p-5">
          <h2 className="text-sm font-semibold">Top channels (GA4 visits)</h2>
          {channels.length ? (
            <ul className="mt-2 flex flex-col gap-1 text-sm">
              {channels.map((c) => (
                <li key={c.label} className="flex justify-between">
                  <span>{c.label}</span>
                  <span className="num">{c.value}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-text-2">Connect GA4 to see channels.</p>
          )}
        </section>
        <section className="card p-5">
          <h2 className="text-sm font-semibold">Competitor highlights</h2>
          {highlights.length ? (
            <ul className="mt-2 flex flex-col gap-1.5 text-sm">
              {highlights.map(({ e, l }) => (
                <li key={e.id}>
                  <span className="font-medium">{e.competitor}</span>: {e.title}{" "}
                  <span className={l?.d === "act" ? "text-bad" : "text-warn"}>
                    · {l?.d === "act" ? "act this week" : "watch"}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-text-2">
              Nothing to act on or watch. Label changes under Competitors → Monitoring.
            </p>
          )}
        </section>
      </div>
      <p className="text-xs text-text-2">
        Email delivery needs an email sender to be set up; until then use Copy for email or the
        weekly brief's Slack button.
      </p>
    </div>
  );
}

registerPlugin({
  id: "kpi-report",
  name: "KPI report",
  nav: [
    {
      path: "/x/kpi-report",
      label: "KPI report",
      icon: "BarChart3",
      group: "main",
      feature: "kpi-report",
    },
  ],
  projectPages: [
    { slug: "kpi-report", title: "KPI report", render: KpiReport, feature: "kpi-report" },
  ],
});
