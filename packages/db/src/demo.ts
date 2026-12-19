import { addDays, eachDay, todayIso } from "@signalyst/shared";
import { eq } from "drizzle-orm";
import { addCompetitor, insertCompetitorEvent, insertCompetitorMetrics } from "./competitors";
import type { Db } from "./index";
import type { BreakdownInput, MetricInput } from "./queries";
import { createConnection, createProject, upsertBreakdowns, upsertMetrics } from "./queries";
import { briefs, connections, events, insights, projects, signals } from "./schema";

/**
 * A sample project with 180 days of believable numbers, so every screen can be
 * seen filled in before real tools are connected. Nothing here is synced.
 *
 * The story the numbers tell:
 * - steady growth, weekends quieter
 * - Product Hunt launch 41 days ago (traffic, signups, HN mentions spike)
 * - pricing change 20 days ago (MRR per customer up, trials dip briefly)
 * - search clicks down ~18% this week (lost rank on the top query)
 * - a deploy 3 days ago broke checkout for some users (errors + failed payments up)
 */

const DAYS = 180;
const BREAKDOWN_DAYS = 90;

function rng(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Day {
  date: string;
  /** 0 = 180 days ago, DAYS-1 = today */
  i: number;
  /** days before today */
  ago: number;
  weekend: boolean;
}

export const DEMO_EVENTS = {
  launch: 41,
  pricing: 20,
  rankDrop: 7,
  badDeploy: 3,
} as const;

function launchBoost(ago: number, strength: number) {
  const d = DEMO_EVENTS.launch - ago;
  if (d < 0) return 1;
  return 1 + strength * Math.exp(-d / 2.2);
}

export function generateDemoMetrics(today = todayIso()) {
  const r = rng(42);
  const noise = (spread: number) => 1 + (r() - 0.5) * 2 * spread;
  const from = addDays(today, -(DAYS - 1));
  const days: Day[] = eachDay(from, today).map((date, i) => {
    const dow = new Date(`${date}T00:00:00Z`).getUTCDay();
    return { date, i, ago: DAYS - 1 - i, weekend: dow === 0 || dow === 6 };
  });

  const out: Record<string, MetricInput[]> = {
    stripe: [],
    ga4: [],
    gsc: [],
    amplitude: [],
    cloudflare: [],
    sentry: [],
    hn: [],
  };
  const push = (source: string, metric: string, date: string, value: number) =>
    out[source]?.push({ metric, date, value: Math.max(0, value) });

  let mrr = 8200;
  for (const d of days) {
    const growth = 1 + d.i / DAYS / 1.4;
    const week = d.weekend ? 0.68 : 1;
    const launch = launchBoost(d.ago, 3.4);

    // Traffic
    const searchShare = d.ago < DEMO_EVENTS.rankDrop ? 0.82 : 1;
    const visits = 1750 * growth * week * launch * noise(0.07) * (0.62 + 0.38 * searchShare);
    push("ga4", "traffic.visits", d.date, Math.round(visits));
    push("ga4", "traffic.users", d.date, Math.round(visits * 0.77 * noise(0.03)));
    push("ga4", "traffic.pageviews", d.date, Math.round(visits * 2.6 * noise(0.05)));
    push("cloudflare", "traffic.visits", d.date, Math.round(visits * 0.93 * noise(0.04)));
    push("cloudflare", "traffic.pageviews", d.date, Math.round(visits * 2.4 * noise(0.05)));

    // Search
    const clicks = 410 * growth * (d.weekend ? 0.75 : 1) * searchShare * noise(0.08);
    push("gsc", "search.clicks", d.date, Math.round(clicks));
    push("gsc", "search.impressions", d.date, Math.round(clicks * 34 * noise(0.06)));
    const position = (d.ago < DEMO_EVENTS.rankDrop ? 12.4 : 11.6 - d.i / DAYS) * noise(0.03);
    push("gsc", "search.position", d.date, Math.round(position * 10) / 10);

    // Product
    const signups = visits * 0.027 * (d.ago < DEMO_EVENTS.launch && d.ago > 30 ? 1.1 : 1);
    push("amplitude", "product.signups", d.date, Math.round(signups * noise(0.12)));
    push("amplitude", "product.activations", d.date, Math.round(signups * 0.41 * noise(0.15)));
    push(
      "amplitude",
      "product.active_users",
      d.date,
      Math.round(880 * growth * (d.weekend ? 0.72 : 1) * launchBoost(d.ago, 0.6) * noise(0.04)),
    );

    // Revenue
    const pricing = d.ago < DEMO_EVENTS.pricing;
    const newSubs = Math.round(signups * (pricing ? 0.022 : 0.026) * noise(0.5));
    const churned = (r() < 0.5 ? 1 : 0) + (r() < 0.1 ? 1 : 0);
    const arpu = pricing ? 58 : 49;
    mrr += newSubs * arpu - churned * 52 + (d.ago === DEMO_EVENTS.pricing ? 900 : 0);
    push("stripe", "revenue.mrr", d.date, Math.round(mrr));
    push("stripe", "revenue.active_subs", d.date, Math.round(mrr / (pricing ? 54 : 49)));
    push("stripe", "revenue.new_subs", d.date, newSubs);
    push("stripe", "revenue.churned_subs", d.date, churned);
    push(
      "stripe",
      "revenue.trials_started",
      d.date,
      Math.round(signups * 0.32 * (pricing && d.ago > 14 ? 0.8 : 1) * noise(0.2)),
    );
    const dom = Number(d.date.slice(8, 10));
    const billing = dom === 1 ? 6 : 1;
    push("stripe", "revenue.amount", d.date, Math.round((mrr / 34) * billing * noise(0.25)));
    push("stripe", "revenue.refunds", d.date, r() < 0.12 ? Math.round(49 + r() * 60) : 0);
    const broken = d.ago < DEMO_EVENTS.badDeploy;
    push(
      "stripe",
      "revenue.failed_payments",
      d.date,
      broken ? 6 + Math.round(r() * 3) : r() < 0.4 ? 1 : 0,
    );

    // Quality
    push("sentry", "quality.errors", d.date, Math.round((broken ? 940 : 120) * noise(0.2)));
    push("sentry", "quality.new_issues", d.date, broken ? 4 : r() < 0.3 ? 1 : 0);

    // Mentions
    const mentions = d.ago === DEMO_EVENTS.launch ? 14 : d.ago === DEMO_EVENTS.launch - 1 ? 6 : 0;
    push("hn", "signals.mentions", d.date, mentions + (r() < 0.08 ? 1 : 0));
  }

  // Breakdowns for the last 90 days
  const breakdowns: Record<string, BreakdownInput[]> = {
    ga4: [],
    gsc: [],
    cloudflare: [],
    amplitude: [],
    sentry: [],
  };
  const visitsByDate = new Map(
    (out.ga4 ?? []).filter((m) => m.metric === "traffic.visits").map((m) => [m.date, m.value]),
  );
  const clicksByDate = new Map(
    (out.gsc ?? []).filter((m) => m.metric === "search.clicks").map((m) => [m.date, m.value]),
  );
  const split = (
    source: string,
    metric: string,
    type: string,
    date: string,
    total: number,
    shares: [string, number][],
  ) => {
    for (const [value, share] of shares)
      breakdowns[source]?.push({
        metric,
        date,
        dimensionType: type,
        dimensionValue: value,
        value: Math.max(0, Math.round(total * share * noise(0.1))),
      });
  };

  for (const d of days.slice(-BREAKDOWN_DAYS)) {
    const visits = visitsByDate.get(d.date) ?? 0;
    const clicks = clicksByDate.get(d.date) ?? 0;
    const launchDay = d.ago <= DEMO_EVENTS.launch && d.ago > DEMO_EVENTS.launch - 4;
    const drop = d.ago < DEMO_EVENTS.rankDrop;
    split("ga4", "traffic.visits", "channel", d.date, visits, [
      ["Organic Search", drop ? 0.3 : 0.36],
      ["Direct", 0.24],
      ["Referral", launchDay ? 0.34 : 0.14],
      ["Organic Social", 0.11],
      ["Email", 0.07],
      ["Paid Search", 0.05],
    ]);
    split("ga4", "traffic.visits", "landing_page", d.date, visits, [
      ["/", 0.38],
      ["/pricing", 0.14],
      ["/blog/stripe-mrr-explained", drop ? 0.05 : 0.11],
      ["/blog/ga4-vs-plausible", 0.08],
      ["/docs/getting-started", 0.07],
      ["/integrations/stripe", 0.05],
      ["/changelog", 0.04],
      ["/compare/databox", 0.03],
    ]);
    split("ga4", "traffic.visits", "country", d.date, visits, [
      ["United States", 0.34],
      ["India", 0.16],
      ["United Kingdom", 0.09],
      ["Germany", 0.07],
      ["Canada", 0.05],
      ["France", 0.04],
      ["Brazil", 0.03],
      ["Australia", 0.03],
    ]);
    split("ga4", "traffic.visits", "device", d.date, visits, [
      ["Desktop", 0.71],
      ["Mobile", 0.27],
      ["Tablet", 0.02],
    ]);
    split("gsc", "search.clicks", "query", d.date, clicks, [
      ["stripe mrr calculation", drop ? 0.06 : 0.17],
      ["acme analytics", 0.12],
      ["ga4 vs plausible", 0.08],
      ["startup metrics dashboard", 0.07],
      ["databox alternative", 0.06],
      ["open source analytics dashboard", 0.05],
      ["how to calculate churn", 0.04],
      ["search console api", 0.03],
    ]);
    // Product events per feature, and Sentry errors per issue (for the Features page).
    const broken = d.ago < DEMO_EVENTS.badDeploy;
    const signups = visits * 0.027;
    const active = 880 * (d.weekend ? 0.72 : 1);
    split("amplitude", "product.events", "event", d.date, 1, [
      ["signup_started", signups * 1.9],
      ["signup_completed", signups],
      ["source_connected", signups * 0.62],
      ["first_insight_viewed", signups * 0.41],
      ["brief_opened", active * 0.21],
      ["insight_opened", active * 0.55],
      ["action_prompt_copied", active * 0.09],
      ["ask_ai_sent", active * 0.18],
      ["competitor_added", active * 0.03],
      ["checkout_started", signups * 0.06],
      ["checkout_completed", signups * (broken ? 0.012 : 0.031)],
      ["report_shared", active * 0.015],
    ]);
    split("sentry", "quality.errors", "issue", d.date, 1, [
      [
        "TypeError: Cannot read properties of undefined (reading 'priceId') · app/checkout/page",
        broken ? 610 : 0,
      ],
      ["StripeWebhookTimeout: webhook took over 10s · api/stripe/webhook", broken ? 180 : 6],
      ["ChunkLoadError: Loading chunk 812 failed · app/dashboard", 18],
      ["ResizeObserver loop completed with undelivered notifications · app/dashboard", 55],
      ["SyncError: GA4 quota exceeded · jobs/sync-ga4", d.ago % 7 === 0 ? 40 : 4],
      ["AbortError: Ask AI stream aborted · api/ai/ask", 12],
    ]);
    split("cloudflare", "traffic.visits", "referrer", d.date, visits * 0.93, [
      ["google.com", drop ? 0.27 : 0.33],
      ["producthunt.com", launchDay ? 0.3 : 0.02],
      ["news.ycombinator.com", launchDay ? 0.12 : 0.01],
      ["twitter.com", 0.05],
      ["linkedin.com", 0.04],
      ["reddit.com", 0.03],
    ]);
  }

  return { metrics: out, breakdowns };
}

const CONNECTIONS: [string, string][] = [
  ["stripe", "Acme Inc. (live)"],
  ["ga4", "acme.dev · GA4 property 318204417"],
  ["gsc", "sc-domain:acme.dev"],
  ["amplitude", "Acme Production"],
  ["cloudflare", "acme.dev"],
  ["sentry", "acme / web-app"],
  ["hn", "acme.dev"],
];

interface Story {
  mrr: number;
  mrrChange: number;
  clicksChange: number;
  signupsChange: number;
  signupsNow: number;
  signupsBefore: number;
  errorsBefore: number;
  errorsAfter: number;
  failedBefore: number;
  failedAfter: number;
}

/** Read the headline facts back out of the generated numbers, so the text matches the charts. */
function story(metrics: Record<string, MetricInput[]>): Story {
  const series = (source: string, metric: string) =>
    (metrics[source] ?? []).filter((m) => m.metric === metric).map((m) => m.value);
  const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
  const avg = (xs: number[]) => (xs.length ? sum(xs) / xs.length : 0);
  const week = (xs: number[], back: number) =>
    xs.slice(xs.length - 7 * (back + 1), xs.length - 7 * back);
  const pct = (a: number, b: number) => (b ? ((a - b) / b) * 100 : 0);
  const mrr = series("stripe", "revenue.mrr");
  const clicks = series("gsc", "search.clicks");
  const signups = series("amplitude", "product.signups");
  const errors = series("sentry", "quality.errors");
  const failed = series("stripe", "revenue.failed_payments");
  const b = DEMO_EVENTS.badDeploy;
  return {
    mrr: mrr.at(-1) ?? 0,
    mrrChange: pct(mrr.at(-1) ?? 0, mrr.at(-8) ?? 0),
    clicksChange: pct(sum(week(clicks, 0)), sum(week(clicks, 1))),
    signupsChange: pct(sum(week(signups, 0)), sum(week(signups, 1))),
    signupsNow: sum(week(signups, 0)),
    signupsBefore: sum(week(signups, 1)),
    errorsBefore: Math.round(avg(errors.slice(-b - 14, -b))),
    errorsAfter: Math.round(avg(errors.slice(-b))),
    failedBefore: Math.round(avg(failed.slice(-b - 14, -b))),
    failedAfter: Math.round(avg(failed.slice(-b))),
  };
}

const money = (n: number) => `$${(n / 1000).toFixed(1)}k`;
const pc = (n: number) => `${Math.abs(n).toFixed(1)}%`;

function insightRows(today: string, s: Story) {
  const weekStart = addDays(today, -6);
  return [
    {
      metric: "quality.errors",
      change: ((s.errorsAfter - s.errorsBefore) / s.errorsBefore) * 100,
      label: "confirmed" as const,
      cause: `Errors jumped from about ${s.errorsBefore} to ${s.errorsAfter} a day right after the v2.14.0 deploy. Failed payments went from ${s.failedBefore || "under 1"} to ${s.failedAfter} a day at the same time, so checkout is the likely place.`,
      evidence: {
        sources: ["sentry", "stripe"],
        event: "Deploy v2.14.0",
        action: "Roll back v2.14.0 or fix the checkout error before Friday's billing run.",
      },
    },
    {
      metric: "search.clicks",
      change: s.clicksChange,
      label: "likely" as const,
      cause: `Search clicks fell ${pc(s.clicksChange)} this week. Most of the drop is one query, "stripe mrr calculation", where the average position slipped from 4 to 9.`,
      evidence: {
        sources: ["gsc", "ga4"],
        action: "Refresh /blog/stripe-mrr-explained and check who now ranks above you.",
      },
    },
    {
      metric: "product.signups",
      change: s.signupsChange,
      label: "likely" as const,
      cause: `Signups are down ${pc(s.signupsChange)} (${s.signupsBefore} → ${s.signupsNow}), in line with fewer visits from Google. The signup rate on the site itself is unchanged.`,
      evidence: { sources: ["amplitude", "gsc"] },
    },
    {
      metric: "revenue.mrr",
      change: s.mrrChange,
      label: "confirmed" as const,
      cause: `MRR grew ${pc(s.mrrChange)} this week to ${money(s.mrr)}. The new pricing (live 20 days ago) lifted revenue per customer from $49 to $58 without more cancellations.`,
      evidence: { sources: ["stripe"], event: "Pricing change" },
    },
    {
      metric: "revenue.trials_started",
      change: -6.0,
      label: "possible" as const,
      cause:
        "Trials dipped after your price change, and Metricly cut its Pro plan to $29 four days later. Both may play a part; trials are recovering.",
      evidence: {
        sources: ["stripe"],
        event: "Metricly price cut",
        action: "Add a short comparison on /pricing that explains what the extra $29 buys.",
      },
    },
  ].map((row) => ({ ...row, periodStart: weekStart, periodEnd: today }));
}

function briefMarkdown(today: string, s: Story) {
  return `# Week ending ${today}

**Revenue is healthy, but two things need you this week: checkout errors and a search ranking drop.**

## What changed
- **Errors up ${Math.round(s.errorsAfter / s.errorsBefore)}×** since the v2.14.0 deploy ${DEMO_EVENTS.badDeploy} days ago. Failed payments rose from about ${s.failedBefore || 1} to ${s.failedAfter} a day at the same time. Confirmed by Sentry and Stripe.
- **Search clicks down ${pc(s.clicksChange)}.** Almost all of it is "stripe mrr calculation", which slipped from position 4 to 9.
- **Signups down ${pc(s.signupsChange)},** following the search drop. The site's signup rate held steady, so the page is fine; fewer people are arriving.
- **MRR up ${pc(s.mrrChange)} to ${money(s.mrr)}.** The new pricing is working: revenue per customer is up and cancellations are flat.

## Competitors
- **Metricly cut its Pro plan from $49 to $29** 16 days ago. Your trials dipped the same week, so part of that dip may be them.
- **Growthboard published an "Acme vs Growthboard" page** 5 days ago and now ranks for searches of your name.
- **Statsy is hiring 4 salespeople,** a sign it is moving to bigger customers.

## What to do
1. Fix or roll back the checkout error before the billing run on the 1st.
2. Refresh the "Stripe MRR explained" post, and publish your own "Acme vs Growthboard" page.
3. Keep the new pricing, but say clearly on /pricing what Acme does that Metricly's $29 plan doesn't.
`;
}

/**
 * The sample project. With showcase, it is seeded as an ordinary project (not
 * flagged as a sample) on reserved .example domains, for the public read-only demo.
 */
export async function seedDemoProject(
  db: Db,
  workspaceId: string,
  opts: { showcase?: boolean } = {},
) {
  const showcase = Boolean(opts.showcase);
  const site = showcase ? "acme.example" : "acme.dev";
  const existing = await db
    .select()
    .from(projects)
    .where(showcase ? eq(projects.workspaceId, workspaceId) : eq(projects.demo, true))
    .limit(1);
  if (existing[0]) return existing[0];

  const project = await createProject(db, {
    workspaceId,
    name: showcase ? "Acme" : "Acme (sample)",
    url: `https://${site}`,
    timezone: "UTC",
    currency: "USD",
  });
  if (!showcase) await db.update(projects).set({ demo: true }).where(eq(projects.id, project.id));

  const today = todayIso();
  const now = new Date().toISOString();
  const { metrics, breakdowns } = generateDemoMetrics(today);

  for (const [source, ref] of CONNECTIONS) {
    const accountRef = ref.replace("acme.dev", site);
    const conn = await createConnection(db, {
      workspaceId,
      projectId: project.id,
      source,
      accountRef,
      credentials: "sample",
    });
    await db
      .update(connections)
      .set({ lastSyncAt: now, backfilledFrom: addDays(today, -(DAYS - 1)) })
      .where(eq(connections.id, conn.id));
    const ctx = { workspaceId, projectId: project.id, source };
    await upsertMetrics(db, ctx, metrics[source] ?? []);
    await upsertBreakdowns(db, ctx, breakdowns[source] ?? []);
  }

  const hn = [
    [41, "Show HN: Acme – AI analyst that explains your startup's metrics", 312, "hn_story"],
    [41, "This is the first dashboard that tells me why, not just what", 0, "hn_comment"],
    [40, "We tried Acme on our Stripe + GA4 setup, notes inside", 0, "hn_comment"],
    [18, "Ask HN: How do you track startup metrics across tools?", 87, "hn_story"],
    [6, "Acme vs Databox for a two-person team?", 0, "hn_comment"],
  ] as const;
  for (const [ago, title, score, kind] of hn)
    await db.insert(signals).values({
      workspaceId,
      projectId: project.id,
      source: "hn",
      externalId: `sample-${ago}-${kind}-${title.length}`,
      kind,
      title,
      url: "https://news.ycombinator.com/",
      score: score || null,
      occurredAt: `${addDays(today, -ago)}T14:00:00Z`,
    });

  const timeline = [
    [DEMO_EVENTS.launch, "launch", "Launched on Product Hunt"],
    [DEMO_EVENTS.pricing, "pricing", "New pricing: $49 → $58 for Pro"],
    [12, "deploy", "Deploy v2.13.0: faster dashboard"],
    [DEMO_EVENTS.badDeploy, "deploy", "Deploy v2.14.0: new checkout"],
  ] as const;
  for (const [ago, kind, title] of timeline)
    await db.insert(events).values({
      workspaceId,
      projectId: project.id,
      kind,
      title,
      occurredAt: `${addDays(today, -ago)}T10:00:00Z`,
    });

  // Competitors: three made-up rivals with public-style numbers and moves.
  const rivals = [
    {
      name: "Metricly",
      domain: "metricly.io",
      visits: 30000,
      growth: 0.004,
      jobs: [6, 9],
      price: (ago: number) => (ago < 16 ? 29 : 49),
    },
    {
      name: "Growthboard",
      domain: "growthboard.app",
      visits: 8000,
      growth: 0.02,
      jobs: [3, 4],
      price: () => 39,
    },
    { name: "Statsy", domain: "statsy.co", visits: 4800, growth: 0, jobs: [2, 7], price: () => 24 },
  ];
  const rivalIds: Record<string, string> = {};
  const rr = rng(7);
  for (const rival of rivals) {
    if (showcase) rival.domain = `${rival.name.toLowerCase()}.example`;
    const c = await addCompetitor(db, {
      workspaceId,
      projectId: project.id,
      name: rival.name,
      domain: rival.domain,
    });
    rivalIds[rival.name] = c.id;
    const rows: {
      workspaceId: string;
      competitorId: string;
      metric: string;
      date: string;
      value: number;
    }[] = [];
    for (let w = 25; w >= 0; w--) {
      const ago = w * 7;
      const date = addDays(today, -ago);
      const launch = rival.name === "Growthboard" && ago <= 25 ? 1.6 : 1;
      const visits = rival.visits * (1 + rival.growth) ** (25 - w) * launch * (0.92 + rr() * 0.16);
      rows.push({
        workspaceId,
        competitorId: c.id,
        metric: "traffic.estimate",
        date,
        value: Math.round(visits),
      });
      const [jobsBefore, jobsNow] = rival.jobs as [number, number];
      rows.push({
        workspaceId,
        competitorId: c.id,
        metric: "jobs.open",
        date,
        value: ago <= 14 ? jobsNow : jobsBefore,
      });
      rows.push({
        workspaceId,
        competitorId: c.id,
        metric: "price.entry",
        date,
        value: rival.price(ago),
      });
    }
    await insertCompetitorMetrics(db, rows);
  }

  const moves = [
    [
      "Metricly",
      16,
      "pricing",
      "high",
      "Cut Pro plan from $49 to $29 a month",
      "Your Pro is $58 now. Your trial dip started the same week.",
    ],
    [
      "Metricly",
      9,
      "launch",
      "high",
      "Launched “AI Insights” on Product Hunt (#3 of the day)",
      "Same promise as your weekly brief. Expect comparisons.",
    ],
    [
      "Growthboard",
      25,
      "launch",
      "high",
      "Launched on Product Hunt (#2 of the day)",
      "Their traffic is up about 60% since.",
    ],
    [
      "Growthboard",
      5,
      "page",
      "high",
      "Published growthboard.app/vs/acme",
      "They now show up when people search for “Acme”.",
    ],
    [
      "Statsy",
      12,
      "hiring",
      "medium",
      "Posted 4 sales roles (Account Executive, SDR)",
      "Usually means moving to bigger customers.",
    ],
    ["Statsy", 30, "press", "medium", "Announced a $3M seed round", null],
    [
      "Metricly",
      21,
      "page",
      "low",
      "Changed home page headline to “Analytics that explains itself”",
      null,
    ],
    ["Growthboard", 14, "page", "low", "Added a Stripe integration page", null],
    ["Statsy", 3, "page", "low", "New blog post: “Startup metrics that matter in 2027”", null],
  ];
  for (const [name, ago, kind, importance, title, note] of moves as [
    string,
    number,
    "pricing" | "launch" | "hiring" | "page" | "press",
    "high" | "medium" | "low",
    string,
    string | null,
  ][])
    await insertCompetitorEvent(db, {
      workspaceId,
      projectId: project.id,
      competitorId: rivalIds[name] ?? "",
      kind,
      importance,
      title,
      note,
      url: `https://${rivals.find((r) => r.name === name)?.domain ?? ""}`,
      occurredAt: `${addDays(today, -ago)}T09:00:00Z`,
    });

  const facts = story(metrics);
  for (const row of insightRows(today, facts))
    await db.insert(insights).values({ workspaceId, projectId: project.id, ...row });

  await db.insert(briefs).values({
    workspaceId,
    projectId: project.id,
    periodStart: addDays(today, -6),
    periodEnd: today,
    content: briefMarkdown(today, facts),
  });

  return { ...project, demo: !showcase };
}
