/** Overview tabs for the sample project: every tool combined into trends, movers and issues. */
import type { Tone } from "@/components/viz";
import type { Sample } from "./sample";

export function overviewSample(s: Sample) {
  const { d, events } = s;
  const n = 28;
  const series = (f: (i: number) => number) =>
    Array.from({ length: n }, (_, i) => Math.round(f(i) * 100) / 100);
  const weekend = (i: number) => (i % 7 === 5 || i % 7 === 6 ? 0.75 : 1);
  // Day index of each event inside the 28-day window (27 = today).
  const at = (daysAgo: number) => (27 - daysAgo) / 27;
  const markers = [
    { pos: at(20), text: "Price $58" },
    { pos: at(15), text: "HN" },
    { pos: at(7), text: "Google" },
    { pos: at(3), text: "Deploy" },
  ];

  const trends = [
    {
      key: "visitors",
      label: "Visitors",
      section: "discovery",
      value: "71.9k",
      pct: -21,
      better: "up" as const,
      values: s.overview.path[0]?.values ?? [],
      source: "Google Analytics",
    },
    {
      key: "signups",
      label: "Signups",
      section: "conversion",
      value: "1,932",
      pct: -13,
      better: "up" as const,
      values: s.overview.path[1]?.values ?? [],
      source: "Amplitude",
    },
    {
      key: "paying",
      label: "New paying customers",
      section: "conversion",
      value: "44",
      pct: 10,
      better: "up" as const,
      values: series((i) => (1 + (i % 3 === 0 ? 1 : 0) + (i > 8 ? 0.6 : 0)) * weekend(i)),
      source: "Stripe",
    },
    {
      key: "mrr",
      label: "MRR",
      section: "revenue",
      value: "$18.4k",
      pct: 2.1,
      better: "up" as const,
      values: s.revenue.mrr,
      source: "Stripe",
    },
    {
      key: "churned",
      label: "Cancelled customers",
      section: "revenue",
      value: "19",
      pct: 12,
      better: "down" as const,
      values: series((i) => 0.5 + (i % 4 === 0 ? 1 : 0) + (i >= 24 ? 1 : 0)),
      source: "Stripe",
    },
    {
      key: "errors",
      label: "Errors a day",
      section: "health",
      value: "940",
      pct: 683,
      better: "down" as const,
      values: series((i) => (i >= 24 ? 930 + (i % 2) * 30 : 120 + (i % 3) * 9)),
      source: "Sentry",
    },
    {
      key: "speed",
      label: "Page load (LCP)",
      section: "health",
      value: "2.9 s",
      pct: 12,
      better: "down" as const,
      values: series((i) => 2.5 + (i >= 18 ? 0.35 : 0) + 0.05 * Math.sin(i)),
      source: "Cloudflare",
    },
    {
      key: "visibility",
      label: "Visibility score",
      section: "discovery",
      value: "64",
      pct: 6.7,
      better: "up" as const,
      values: series((i) => 60 + i * 0.15 + (i >= 13 ? 1.5 : 0) - (i >= 20 ? 0.8 : 0)),
      source: "Signalyst",
    },
    {
      key: "mentions",
      label: "Mentions",
      section: "discovery",
      value: "23",
      pct: 64,
      better: "up" as const,
      values: s.discovery.mentions,
      source: "HN, Reddit, blogs",
    },
  ];

  const moved = [
    {
      metric: "Errors a day",
      source: "Sentry",
      pct: 683,
      better: "down" as const,
      section: "health",
    },
    {
      metric: "Visits from AI assistants",
      source: "Google Analytics",
      pct: 46,
      better: "up" as const,
      section: "discovery",
    },
    {
      metric: "Referral visits",
      source: "Google Analytics",
      pct: 34,
      better: "up" as const,
      section: "discovery",
    },
    {
      metric: "Failed payments",
      source: "Stripe",
      pct: 600,
      better: "down" as const,
      section: "revenue",
    },
    {
      metric: "Cancelled customers",
      source: "Stripe",
      pct: 12,
      better: "down" as const,
      section: "revenue",
    },
    {
      metric: "New paying customers",
      source: "Stripe",
      pct: 10,
      better: "up" as const,
      section: "conversion",
    },
    {
      metric: "Sites linking to you",
      source: "Backlinks",
      pct: 10,
      better: "up" as const,
      section: "discovery",
    },
    {
      metric: "Trial → paid",
      source: "Stripe",
      pct: 10,
      better: "up" as const,
      section: "conversion",
    },
    { metric: "MRR", source: "Stripe", pct: 2.1, better: "up" as const, section: "revenue" },
    {
      metric: "Signups",
      source: "Amplitude",
      pct: -13,
      better: "up" as const,
      section: "conversion",
    },
    {
      metric: "Clicks from Google",
      source: "Search Console",
      pct: -16,
      better: "up" as const,
      section: "discovery",
    },
    {
      metric: "Visitors",
      source: "Google Analytics",
      pct: -21,
      better: "up" as const,
      section: "discovery",
    },
    {
      metric: "Completed checkouts",
      source: "Stripe",
      pct: -24,
      better: "up" as const,
      section: "health",
    },
  ];

  const health = series((i) =>
    i >= 24 ? 71 + (i - 24) * -1 : i >= 18 ? 92 : 98 - (i % 5 === 0 ? 1 : 0),
  );
  const failed = series((i) => (i >= 24 ? 7 : i % 6 === 0 ? 1 : 0));
  const churn = series((i) => 0.5 + (i % 4 === 0 ? 1 : 0) + (i >= 24 ? 1 : 0));
  const errors = trends.find((t) => t.key === "errors")?.values ?? [];

  const issues = [
    {
      tone: "bad" as Tone,
      title: "Checkout errors since the deploy",
      section: "health",
      since: events.deploy,
      cost: "11 trials couldn't pay · $570/mo at risk",
      sources: "Sentry + Stripe + Amplitude",
    },
    {
      tone: "bad" as Tone,
      title: "Failed payments: 1 → 7 a day",
      section: "revenue",
      since: events.deploy,
      cost: "21 payments, about $1,200 to recover",
      sources: "Stripe",
    },
    {
      tone: "warn" as Tone,
      title: "Lost Google rank for “stripe mrr calculation” (#4 → #9)",
      section: "discovery",
      since: events.googleUpdate,
      cost: "about 4,100 visits a month",
      sources: "Search Console",
    },
    {
      tone: "warn" as Tone,
      title: "6 customers look likely to leave",
      section: "revenue",
      since: d(14),
      cost: "$890/mo",
      sources: "Stripe + Amplitude + support",
    },
    {
      tone: "warn" as Tone,
      title: "Server disk 78% full",
      section: "health",
      since: d(9),
      cost: "outage in about 19 days",
      sources: "DigitalOcean",
    },
  ];

  return {
    axis: [d(27), d(20), d(13), d(6), d(0)],
    markers,
    trends,
    moved,
    health,
    failed,
    churn,
    errors,
    issues,
    healthNow: 70,
    healthBefore: 98,
  };
}

export type OverviewData = ReturnType<typeof overviewSample>;
