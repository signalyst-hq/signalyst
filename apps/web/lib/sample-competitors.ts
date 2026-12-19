/** Competitor pages for the sample project: grid, compare, and one profile per competitor. */
import type { Tone } from "@/components/viz";
import type { Sample } from "./sample";

export interface ProfileEvent {
  date: string;
  kind: "Product" | "Pricing" | "Ads" | "Website" | "Hiring" | "Press";
  title: string;
  detail: string;
  affects?: string;
}

export interface CompetitorProfile {
  name: string;
  domain: string;
  line: string;
  headline: string;
  headlineChanged: string;
  facts: string[];
  threat: { label: string; tone: Tone };
  card: {
    visits: string;
    visibility: number;
    price: string;
    roles: number;
    trend: number[];
    lastMove: string;
  };
  vs: { label: string; them: string; you: string }[];
  take: { title: string; detail: string }[];
  beatsYou: { title: string; detail: string }[];
  youBeat: { title: string; detail: string }[];
  growth: { visits: number[]; yourVisits: number[]; keywords: number[]; roles: number[] };
  rolesSplit: string;
  events: ProfileEvent[];
  prices: { plan: string; now: string; before?: string; note?: string }[];
  priceHistory: number[];
  searches: { search: string; volume: string; them: string; you: string }[];
  ai: { assistant: string; names: boolean }[];
  people: {
    pos: number;
    neu: number;
    neg: number;
    count: number;
    praise: string[];
    complaints: string[];
  };
  win: { title: string; detail: string }[];
}

export function competitorSample(s: Sample) {
  const { d, events } = s;
  const months = Array.from({ length: 7 }, (_, i) => d(180 - i * 30));

  const profiles: CompetitorProfile[] = [
    {
      name: "Metricly",
      domain: "metricly.io",
      line: "Startup metrics dashboards, now with AI answers",
      headline: "“The startup metrics dashboard that explains itself.”",
      headlineChanged: d(27),
      facts: ["Founded 2021", "~25 people", "Seed, $4M (press release)", `Watching since ${d(76)}`],
      threat: { label: "High", tone: "bad" },
      card: {
        visits: "~125k",
        visibility: 78,
        price: "$29",
        roles: 9,
        trend: [70, 72, 74, 75, 77, 78],
        lastMove: `Cut Pro to $29 · ${events.metriclyPrice}`,
      },
      vs: [
        { label: "Visits / month", them: "~125k", you: "71.9k" },
        { label: "Visibility", them: "78", you: "64" },
        { label: "Entry price", them: "$29", you: "$58" },
        { label: "AI assistants", them: "4 of 4", you: "2 of 4" },
        { label: "Open roles", them: "9", you: "2" },
        { label: "Mentions, 30 days", them: "41", you: "23" },
      ],
      take: [
        {
          title: "They're competing on price.",
          detail: `Pro went from $49 to $29 on ${events.metriclyPrice}, and their ads say “Half the price of Acme”.`,
        },
        {
          title: "They copied your main promise.",
          detail: `“AI Insights” launched ${events.metriclyAi}: plain-English answers, like your weekly answers.`,
        },
        {
          title: "They're hiring engineers, not sales.",
          detail: "9 roles, 4 in engineering: expect fast product changes, not enterprise sales.",
        },
      ],
      beatsYou: [
        { title: "Price", detail: "$29 vs your $58, and a free plan" },
        { title: "Search", detail: "Rank for 1,840 searches; you rank for 720" },
        { title: "AI answers", detail: "ChatGPT and Gemini name them, not you" },
        { title: "Speed", detail: "Pages load in 1.6 s; yours in 2.9 s" },
      ],
      youBeat: [
        {
          title: "Accuracy",
          detail:
            "Your numbers come straight from Stripe; their top complaint is “numbers don't match”",
        },
        { title: "Competitors", detail: "You track rivals; they don't" },
        { title: "Open source", detail: "You can be self-hosted; they're cloud only" },
        { title: "Conversion", detail: "Your trial → paid rose to 7.5% after their price cut" },
      ],
      growth: {
        visits: [92, 96, 101, 104, 110, 118, 125],
        yourVisits: [64, 66, 70, 78, 91, 88, 72],
        keywords: [1320, 1400, 1480, 1560, 1650, 1760, 1840],
        roles: [3, 4, 4, 5, 6, 8, 9],
      },
      rolesSplit: "4 engineering · 3 marketing · 1 product · 1 sales",
      events: [
        {
          date: events.metriclyAi,
          kind: "Product",
          title: "Launched “AI Insights”",
          detail: "#3 on Product Hunt, 412 upvotes",
        },
        {
          date: events.metriclyPrice,
          kind: "Pricing",
          title: "Pro $49 → $29 a month",
          detail: "Free plan unchanged",
          affects: "Your trials dipped one week, then recovered",
        },
        {
          date: d(19),
          kind: "Ads",
          title: "New ad: “Half the price of Acme.”",
          detail: "Meta, EU and UK · still running",
          affects: "Names you directly",
        },
        {
          date: d(27),
          kind: "Website",
          title: "New homepage headline",
          detail:
            "Was “Metrics for startups” → now “The startup metrics dashboard that explains itself”",
        },
        {
          date: d(35),
          kind: "Hiring",
          title: "4 engineering roles posted",
          detail: "Their Greenhouse job board",
        },
      ],
      prices: [
        { plan: "Free", now: "$0", note: "1 dashboard, 2 sources" },
        { plan: "Pro", now: "$29 / month", before: "$49", note: `cut ${events.metriclyPrice}` },
        { plan: "Team", now: "$99 / month", note: "unchanged" },
      ],
      priceHistory: Array.from({ length: 26 }, (_, i) => (i >= 23 ? 29 : 49)),
      searches: [
        { search: "stripe mrr dashboard", volume: "1,900", them: "#2", you: "—" },
        { search: "startup kpi template", volume: "1,300", them: "#1", you: "#9" },
        { search: "saas metrics tool", volume: "880", them: "#3", you: "—" },
        { search: "ga4 vs plausible", volume: "720", them: "#8", you: "#6" },
      ],
      ai: [
        { assistant: "ChatGPT", names: true },
        { assistant: "Claude", names: true },
        { assistant: "Gemini", names: true },
        { assistant: "Perplexity", names: true },
      ],
      people: {
        pos: 48,
        neu: 34,
        neg: 18,
        count: 41,
        praise: ["Easy setup (12)", "Nice charts (9)", "Cheap (7)"],
        complaints: ["Numbers don't match Stripe (7)", "Slow support (4)", "AI answers vague (3)"],
      },
      win: [
        {
          title: "When a prospect says “Metricly is half the price”",
          detail: "Ask what wrong numbers cost them. Show your Stripe-exact MRR next to theirs.",
        },
        {
          title: "When they ask about AI",
          detail: "Your answers cite the numbers and the source; theirs are summaries.",
        },
        {
          title: "Win the search",
          detail:
            "Publish “Acme vs Metricly” and a Stripe MRR guide; they rank #2 for “stripe mrr dashboard”.",
        },
      ],
    },
    {
      name: "Growthboard",
      domain: "growthboard.app",
      line: "Dashboards for growth teams",
      headline: "“Growth dashboards your whole team will actually open.”",
      headlineChanged: d(48),
      facts: ["Founded 2022", "~12 people", "Bootstrapped", `Watching since ${d(76)}`],
      threat: { label: "High", tone: "bad" },
      card: {
        visits: "~82k",
        visibility: 71,
        price: "$39",
        roles: 4,
        trend: [58, 60, 62, 66, 70, 71],
        lastMove: `Published /vs/acme · ${events.growthboardVs}`,
      },
      vs: [
        { label: "Visits / month", them: "~82k", you: "71.9k" },
        { label: "Visibility", them: "71", you: "64" },
        { label: "Entry price", them: "$39", you: "$58" },
        { label: "AI assistants", them: "2 of 4", you: "2 of 4" },
        { label: "Open roles", them: "4", you: "2" },
        { label: "Mentions, 30 days", them: "58", you: "23" },
      ],
      take: [
        {
          title: "They're going after your customers.",
          detail: `A /vs/acme page, a “Switching from Acme?” ad and a one-click Acme import, all since ${events.growthboardVs}.`,
        },
        {
          title: "They're growing fast.",
          detail: "Visits up about 72% since their Product Hunt launch.",
        },
        {
          title: "People talk about them most.",
          detail: "58 mentions in 30 days, more than anyone in your market.",
        },
      ],
      beatsYou: [
        { title: "Buzz", detail: "58 mentions in 30 days; you have 23" },
        { title: "First step", detail: "Free plan, no card, 2-field sign-up" },
        {
          title: "Searches for your name",
          detail: "Their /vs/acme page ranks #2 for “acme alternative”",
        },
      ],
      youBeat: [
        { title: "AI answers", detail: "Your answers explain the cause; they only chart" },
        {
          title: "Revenue numbers",
          detail: "You read Stripe directly; they need a spreadsheet import",
        },
        { title: "Reliability", detail: "2 incidents for them in 30 days; 1 for you" },
      ],
      growth: {
        visits: [44, 46, 49, 52, 61, 74, 82],
        yourVisits: [64, 66, 70, 78, 91, 88, 72],
        keywords: [610, 640, 700, 760, 820, 900, 960],
        roles: [2, 2, 3, 3, 3, 4, 4],
      },
      rolesSplit: "2 engineering · 1 marketing · 1 product",
      events: [
        {
          date: events.growthboardImport,
          kind: "Product",
          title: "One-click import from Acme",
          detail: "Announced on their changelog",
          affects: "Makes it easy for your customers to leave",
        },
        {
          date: events.growthboardVs,
          kind: "Website",
          title: "Published growthboard.app/vs/acme",
          detail: "Now ranks #2 for “acme alternative”",
          affects: "Clicks on searches for your name −12%",
        },
        {
          date: events.growthboardVs,
          kind: "Ads",
          title: "New ad: “Switching from Acme?”",
          detail: "Meta, EU and UK",
          affects: "Names you directly",
        },
        {
          date: d(48),
          kind: "Product",
          title: "Product Hunt launch",
          detail: "#2 product of the day",
        },
      ],
      prices: [
        { plan: "Free", now: "$0", note: "up to 3 users" },
        { plan: "Growth", now: "$39 / month", note: "unchanged" },
        { plan: "Scale", now: "$149 / month", note: "unchanged" },
      ],
      priceHistory: Array.from({ length: 26 }, () => 39),
      searches: [
        { search: "acme alternative", volume: "320", them: "#2", you: "—" },
        { search: "growth dashboard", volume: "1,100", them: "#4", you: "#12" },
        { search: "startup kpi template", volume: "1,300", them: "#6", you: "#9" },
      ],
      ai: [
        { assistant: "ChatGPT", names: true },
        { assistant: "Claude", names: false },
        { assistant: "Gemini", names: false },
        { assistant: "Perplexity", names: true },
      ],
      people: {
        pos: 55,
        neu: 37,
        neg: 8,
        count: 58,
        praise: ["Beautiful dashboards (15)", "Free plan (11)", "Fast support (6)"],
        complaints: ["Few integrations (5)", "No Stripe sync (3)"],
      },
      win: [
        {
          title: "Answer their comparison page",
          detail: "Publish “Acme vs Growthboard”: Stripe sync, AI causes, competitor tracking.",
        },
        {
          title: "Protect your customers",
          detail: "Email accounts at risk this week; mention what's coming next.",
        },
        {
          title: "When a prospect mentions Growthboard",
          detail: "Ask how they get revenue numbers in; Growthboard needs a spreadsheet.",
        },
      ],
    },
    {
      name: "Statsy",
      domain: "statsy.co",
      line: "Analytics for sales teams",
      headline: "“See which accounts are about to buy.”",
      headlineChanged: d(12),
      facts: [
        "Founded 2020",
        "~18 people",
        "Seed, $2.5M (press release)",
        `Watching since ${d(76)}`,
      ],
      threat: { label: "Low", tone: "good" },
      card: {
        visits: "~20k",
        visibility: 52,
        price: "$24",
        roles: 7,
        trend: [51, 52, 52, 52, 52, 52],
        lastMove: `Posted 4 sales roles · ${events.statsyHiring}`,
      },
      vs: [
        { label: "Visits / month", them: "~20k", you: "71.9k" },
        { label: "Visibility", them: "52", you: "64" },
        { label: "Entry price", them: "$24", you: "$58" },
        { label: "AI assistants", them: "0 of 4", you: "2 of 4" },
        { label: "Open roles", them: "7", you: "2" },
        { label: "Mentions, 30 days", them: "9", you: "23" },
      ],
      take: [
        {
          title: "They're moving to bigger customers.",
          detail: `4 sales roles and a “Book a demo” ad since ${events.statsyHiring}.`,
        },
        {
          title: "New homepage, new audience.",
          detail: "Now speaks to sales teams, not founders.",
        },
        {
          title: "Less overlap with you each month.",
          detail: "They rank for fewer of your searches than 3 months ago.",
        },
      ],
      beatsYou: [
        { title: "Price", detail: "$24 entry plan" },
        { title: "Sales features", detail: "Account scoring and CRM sync" },
      ],
      youBeat: [
        { title: "Reach", detail: "3.5× their visits" },
        { title: "AI answers", detail: "No assistant names them" },
        { title: "Founder focus", detail: "They're leaving small startups behind" },
      ],
      growth: {
        visits: [22, 22, 21, 21, 20, 20, 20],
        yourVisits: [64, 66, 70, 78, 91, 88, 72],
        keywords: [520, 500, 480, 470, 450, 440, 430],
        roles: [2, 2, 3, 3, 4, 6, 7],
      },
      rolesSplit: "4 sales · 2 product · 1 engineering",
      events: [
        {
          date: events.statsyHiring,
          kind: "Hiring",
          title: "4 sales roles posted",
          detail: "Account executives, US and UK",
        },
        {
          date: events.statsyHiring,
          kind: "Ads",
          title: "New ad: “Analytics for sales teams”",
          detail: "Google Ads Transparency Center",
        },
        {
          date: d(12),
          kind: "Website",
          title: "New homepage headline",
          detail: "Was “Analytics for startups” → now “See which accounts are about to buy”",
          affects: "Less competition for small startups",
        },
      ],
      prices: [
        { plan: "Starter", now: "$24 / month", note: "7-day trial" },
        { plan: "Sales", now: "Contact us", note: "new" },
      ],
      priceHistory: Array.from({ length: 26 }, () => 24),
      searches: [
        { search: "sales analytics tool", volume: "2,400", them: "#5", you: "—" },
        { search: "startup kpi template", volume: "1,300", them: "#9", you: "#9" },
      ],
      ai: [
        { assistant: "ChatGPT", names: false },
        { assistant: "Claude", names: false },
        { assistant: "Gemini", names: false },
        { assistant: "Perplexity", names: false },
      ],
      people: {
        pos: 40,
        neu: 45,
        neg: 15,
        count: 9,
        praise: ["CRM sync (3)"],
        complaints: ["Pricey for small teams (2)"],
      },
      win: [
        {
          title: "Take the founders they leave",
          detail: "Write for small startups: “analytics that a founder reads in 5 minutes”.",
        },
        {
          title: "Don't follow them upmarket",
          detail: "Your conversion is strongest with small teams.",
        },
      ],
    },
  ];

  return {
    months,
    profiles,
    answer: {
      tone: "warn" as Tone,
      title: "You're #3 of 4. Metricly leads on reach, Growthboard is growing fastest.",
      sub: "You win on product (open source, Stripe-exact numbers, competitor tracking) but lose on price and on how people start.",
    },
    scoreboard: [
      {
        rank: 1,
        name: "Metricly",
        vis: 78,
        visits: "~125k",
        price: "$29",
        ai: "4 of 4",
        mentions: 41,
        roles: 9,
        threat: { label: "High", tone: "bad" as Tone },
      },
      {
        rank: 2,
        name: "Growthboard",
        vis: 71,
        visits: "~82k",
        price: "$39",
        ai: "2 of 4",
        mentions: 58,
        roles: 4,
        threat: { label: "High", tone: "bad" as Tone },
      },
      {
        rank: 3,
        name: "Acme (you)",
        vis: 64,
        visits: "71.9k",
        price: "$58",
        ai: "2 of 4",
        mentions: 23,
        roles: 2,
        threat: null,
      },
      {
        rank: 4,
        name: "Statsy",
        vis: 52,
        visits: "~20k",
        price: "$24",
        ai: "0 of 4",
        mentions: 9,
        roles: 7,
        threat: { label: "Low", tone: "good" as Tone },
      },
    ],
    shareOfVoice: [
      { name: "Acme (you)", values: [16, 17, 18, 17, 19, 22, 24, 23, 21, 20, 19, 18] },
      { name: "Metricly", values: [38, 37, 36, 38, 37, 35, 34, 35, 37, 38, 39, 40] },
      { name: "Growthboard", values: [30, 31, 31, 30, 29, 28, 28, 29, 31, 33, 35, 36] },
      { name: "Statsy", values: [16, 15, 15, 15, 15, 15, 14, 13, 11, 9, 7, 6] },
    ],
    keywordGap: [
      {
        search: "stripe mrr dashboard",
        volume: "1,900",
        ranks: ["#2", "#4", "—"],
        you: { label: "Gap", tone: "bad" as Tone },
      },
      {
        search: "startup kpi template",
        volume: "1,300",
        ranks: ["#1", "#6", "#9"],
        you: { label: "Gap", tone: "bad" as Tone },
      },
      {
        search: "saas metrics tool",
        volume: "880",
        ranks: ["#3", "#5", "—"],
        you: { label: "Gap", tone: "bad" as Tone },
      },
      {
        search: "acme alternative",
        volume: "320",
        ranks: ["—", "#2", "—"],
        you: { label: "Theirs", tone: "warn" as Tone },
      },
      {
        search: "ga4 vs plausible",
        volume: "720",
        ranks: ["#8", "—", "—"],
        you: { label: "You win: #6", tone: "good" as Tone },
      },
    ],
    offers: [
      { feature: "Free plan", has: [false, true, true, false] },
      { feature: "No card to start", has: [false, true, true, false] },
      { feature: "AI answers", has: [true, true, false, false] },
      { feature: "Numbers straight from Stripe", has: [true, false, true, false] },
      { feature: "Competitor tracking", has: [true, false, false, false] },
      { feature: "Self-host / open source", has: [true, false, false, false] },
    ],
    suggested: [
      { name: "Databox", domain: "databox.com", why: "bigger player", color: "#475569" },
      { name: "ChartMogul", domain: "chartmogul.com", why: "revenue analytics", color: "#9333EA" },
      {
        name: "Fathom",
        domain: "usefathom.com",
        why: "new: named with you on Reddit",
        color: "#B45309",
      },
    ],
  };
}

export type CompetitorSample = ReturnType<typeof competitorSample>;
