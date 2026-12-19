/**
 * Sample-project numbers for the section pages. One consistent story:
 * a Product Hunt launch 41 days ago, a price change 20 days ago, a Hacker News
 * thread 15 days ago, Google's update 7 days ago, a bad deploy 3 days ago,
 * and three competitors moving in between. Dates count back from today.
 */
import { addDays, todayIso } from "@signalyst/shared";
import type { Tone } from "@/components/viz";
import { shortDate } from "./format";

export function sample() {
  const today = todayIso();
  const d = (daysAgo: number) => shortDate(addDays(today, -daysAgo));
  const axis = (days: number, n = 5) =>
    Array.from({ length: n }, (_, i) => d(Math.round(days - (i * days) / (n - 1))));

  const visits28 = Array.from({ length: 28 }, (_, i) => {
    const weekend = i % 7 === 5 || i % 7 === 6 ? 0.72 : 1;
    const drop = i >= 21 ? 0.78 : 1;
    const hn = i === 13 ? 1.9 : i === 14 ? 1.4 : 1;
    return Math.round(2700 * weekend * drop * hn * (1 + 0.05 * Math.sin(i * 1.7)));
  });
  const signups28 = visits28.map((v, i) => Math.round(v * 0.027 * (1 + 0.1 * Math.sin(i))));

  const events = {
    launch: d(41),
    pricing: d(20),
    metriclyPrice: d(16),
    hn: d(15),
    statsyHiring: d(12),
    metriclyAi: d(9),
    googleUpdate: d(7),
    growthboardVs: d(5),
    growthboardImport: d(4),
    deploy: d(3),
    brightlaneError: d(2),
  };

  const sources = [
    { name: "Google search", visits: 21600, signups: 582, customers: 9, color: "#2563EB" },
    { name: "Direct", visits: 17300, signups: 520, customers: 14, color: "#64748B" },
    { name: "Social", visits: 7900, signups: 160, customers: 2, color: "#DB2777" },
    { name: "Hacker News", visits: 6200, signups: 186, customers: 6, color: "#D97706" },
    { name: "Email", visits: 5000, signups: 210, customers: 5, color: "#0D9488" },
    { name: "Ads (Meta + Google)", visits: 3400, signups: 96, customers: 5, color: "#7C3AED" },
  ];

  return {
    d,
    events,
    totals: { visits: 71900, customers: 44, arpa: 52 },

    overview: {
      answer: {
        tone: "warn" as Tone,
        title: "Revenue is growing, but checkout has been broken for 3 days.",
        sub: "Fix checkout first. Everything else can wait until next week.",
      },
      path: [
        { label: "Visitors", value: "71.9k", pct: -21, values: visits28 },
        { label: "Signups", value: "1,932", pct: -13, values: signups28 },
        {
          label: "New paying customers",
          value: "44",
          pct: 10,
          values: [1, 2, 1, 2, 2, 1, 3, 2, 2, 1, 2, 3],
        },
        { label: "MRR", value: "$18.4k", pct: 2.1, values: [18.02, 18.1, 18.2, 18.3, 18.4] },
      ],
      rates: ["2.7% sign up", "2.3% pay", "$52 each"],
      things: [
        {
          tone: "bad" as Tone,
          section: "Health",
          href: "/health",
          title: "Checkout has failed since the last deploy",
          why: "11 trials couldn't pay · $570/mo at risk",
          action: "Roll back v2.14.0",
        },
        {
          tone: "warn" as Tone,
          section: "Competitors",
          href: "/competitors",
          title: "Growthboard is going after your customers",
          why: `Clicks on your name −12% since their /vs/acme page (${events.growthboardVs})`,
          action: "Publish your own comparison page",
        },
        {
          tone: "good" as Tone,
          section: "Impact",
          href: "/impact",
          title: "Hacker News readers became customers",
          why: "9% of visits, 14% of paying customers",
          action: "Plan a technical post for next month",
        },
      ],
      lines: [
        {
          section: "discovery",
          tone: "warn" as Tone,
          text: "Visibility 64, #3 of 4. ChatGPT and Gemini don't mention you.",
        },
        {
          section: "conversion",
          tone: "warn" as Tone,
          text: "Hacker News and email bring paying customers; social doesn't.",
        },
        {
          section: "ads",
          tone: "warn" as Tone,
          text: "Meta pays back in under 3 months. Competitor-name ads never have.",
        },
        {
          section: "revenue",
          tone: "good" as Tone,
          text: "MRR up 2.1%. 6 accounts ($890/mo) may leave.",
        },
        {
          section: "health",
          tone: "bad" as Tone,
          text: `Checkout failing since ${events.deploy}: 11 trials couldn't pay.`,
        },
        {
          section: "competitors",
          tone: "warn" as Tone,
          text: "Growthboard is targeting your customers.",
        },
        {
          section: "impact",
          tone: "good" as Tone,
          text: "Hacker News beat Product Hunt 3 to 1 in paying customers.",
        },
      ],
    },

    discovery: {
      changes: [
        {
          tone: "good" as Tone,
          text: "Perplexity now recommends you for “startup analytics”",
          when: d(2),
        },
        {
          tone: "bad" as Tone,
          text: `Lost #4 → #9 for “stripe mrr calculation” after Google's update (${events.googleUpdate})`,
          when: events.googleUpdate,
        },
        {
          tone: "good" as Tone,
          text: "38 new sites link to you, 3 of them blogs",
          when: "this month",
        },
        {
          tone: "warn" as Tone,
          text: "Growthboard's /vs/acme page now ranks #2 for “acme alternative”",
          when: events.growthboardVs,
        },
      ],
      gaps: [
        {
          place: "zapier.com · “Best analytics tools for startups”",
          kind: "Blog list",
          cites: ["Metricly", "Growthboard"],
          reach: "~40k readers",
        },
        {
          place: "Perplexity sources for “best startup analytics”",
          kind: "AI answer",
          cites: ["Metricly"],
          reach: "cited 3 times",
        },
        {
          place: "AlternativeTo · “Databox alternatives”",
          kind: "Directory",
          cites: ["Metricly", "Statsy"],
          reach: "~9k views",
        },
        {
          place: "SaaS Weekly #212",
          kind: "Newsletter",
          cites: ["Growthboard"],
          reach: "~25k subscribers",
        },
        {
          place: "r/SaaS · “What do you use for metrics?”",
          kind: "Reddit thread",
          cites: ["Metricly", "Growthboard"],
          reach: "212 comments",
        },
      ],
      mentionsList: [
        {
          where: "Hacker News",
          title: "Show HN: Acme, open-source analytics that explains itself",
          when: events.hn,
          tone: "good" as Tone,
          mood: "Positive",
          reach: "6.2k visits",
        },
        {
          where: "Reddit · r/startups",
          title: "Acme vs Metricly for a 3-person team?",
          when: d(6),
          tone: "neutral" as Tone,
          mood: "Neutral",
          reach: "48 comments",
        },
        {
          where: "Blog · indiestack.dev",
          title: "My 2026 startup stack",
          when: d(9),
          tone: "good" as Tone,
          mood: "Positive",
          reach: "1.1k visits",
        },
        {
          where: "Reddit · r/SaaS",
          title: "Acme price went up?",
          when: d(18),
          tone: "bad" as Tone,
          mood: "Negative",
          reach: "12 comments",
        },
      ],
      score: 64,
      rank: "#3 of 4",
      change: 4,
      pillars: [
        { name: "Search", sub: "SEO", score: 58, color: "#2563EB" },
        { name: "AI answers", sub: "GEO / AEO", score: 50, color: "#7C3AED" },
        { name: "Mentions", sub: "reputation", score: 61, color: "#0D9488" },
        { name: "Links & directories", sub: "backlinks", score: 72, color: "#D97706" },
        { name: "Social & trends", sub: "buzz", score: 79, color: "#DB2777" },
      ],
      places: [
        {
          group: "Search",
          name: "Google",
          state: "good",
          line1: "Ranks for 720 searches",
          line2: "21.6k visits",
        },
        {
          group: "Search",
          name: "Bing",
          state: "warn",
          line1: "Ranks for 140 searches",
          line2: "0.9k visits",
        },
        {
          group: "AI answers",
          name: "ChatGPT",
          state: "off",
          line1: "Not recommended",
          line2: "recommends Metricly",
        },
        {
          group: "AI answers",
          name: "Claude",
          state: "good",
          line1: "Recommends you",
          line2: "cites your docs",
        },
        {
          group: "AI answers",
          name: "Perplexity",
          state: "good",
          line1: "Recommends you",
          line2: "cites your blog",
        },
        { group: "AI answers", name: "Gemini", state: "off", line1: "Not recommended", line2: "—" },
        {
          group: "Launches & directories",
          name: "Product Hunt",
          state: "warn",
          line1: `Launched ${events.launch}`,
          line2: "1.9k visits, 2 paying",
        },
        {
          group: "Launches & directories",
          name: "Hacker News",
          state: "good",
          line1: "2 threads",
          line2: "6.2k visits",
        },
        {
          group: "Launches & directories",
          name: "AlternativeTo",
          state: "warn",
          line1: "Listed, 3 likes",
          line2: "120 visits",
        },
        {
          group: "Launches & directories",
          name: "SaaSHub",
          state: "off",
          line1: "Not listed",
          line2: "—",
        },
        {
          group: "Mentions & links",
          name: "Reddit",
          state: "warn",
          line1: "3 mentions",
          line2: "40 visits",
        },
        {
          group: "Mentions & links",
          name: "Blogs & articles",
          state: "good",
          line1: "12 articles",
          line2: "1.4k visits",
        },
        {
          group: "Mentions & links",
          name: "Backlinks",
          state: "good",
          line1: "410 sites link to you",
          line2: "+38 this month",
        },
        {
          group: "Mentions & links",
          name: "Newsletters",
          state: "off",
          line1: "No mentions",
          line2: "—",
        },
      ] as {
        group: string;
        name: string;
        state: "good" | "warn" | "off";
        line1: string;
        line2: string;
      }[],
      opportunities: [
        {
          place: "ChatGPT and Gemini",
          now: "Don't recommend you for “best startup analytics tool”.",
          todo: "They cite comparison pages. Publish 2: vs Metricly, vs Growthboard.",
          gain: "High",
          tone: "good" as Tone,
        },
        {
          place: "Reddit",
          now: "12 threads in r/SaaS and r/startups asked for a tool like yours this month. Rivals answered 5; you answered none.",
          todo: "Reply where it fits, as the founder. These threads rank on Google for years.",
          gain: "Medium",
          tone: "good" as Tone,
        },
        {
          place: "Newsletters",
          now: "3 newsletters featured rivals this month: SaaS Weekly, Indie Hackers, TLDR Founders.",
          todo: "Pitch your Hacker News post to them.",
          gain: "Medium",
          tone: "good" as Tone,
        },
        {
          place: "Bing",
          now: "Ranks you for 140 searches, Google for 720.",
          todo: "Submit your sitemap to Bing Webmaster Tools. 10 minutes.",
          gain: "Medium",
          tone: "good" as Tone,
        },
      ],
      visits: [
        { name: "Google search", value: 21600, color: "#2563EB" },
        { name: "Direct (already know you)", value: 17300, color: "#9CA3AF" },
        { name: "Social", value: 7900, color: "#DB2777" },
        { name: "Hacker News", value: 6200, color: "#D97706" },
        { name: "Email", value: 5000, color: "#0D9488" },
        { name: "Google Ads", value: 2000, color: "#F59E0B" },
        { name: "Blogs & articles", value: 1400, color: "#D97706" },
        { name: "Meta Ads", value: 1400, color: "#7C3AED" },
        { name: "AI assistants", value: 380, color: "#7C3AED" },
      ],
      mentions: [
        3, 2, 4, 3, 2, 3, 2, 3, 4, 3, 2, 3, 3, 14, 9, 5, 4, 6, 5, 4, 7, 5, 4, 5, 6, 4, 5, 4,
      ],
      mentionsAxis: axis(27),
      hnPos: 13 / 27,
      compare: [
        { name: "Acme (you)", scores: [58, 50, 61, 72, 79] },
        { name: "Metricly", scores: [92, 100, 70, 88, 60] },
        { name: "Growthboard", scores: [66, 50, 82, 64, 92] },
        { name: "Statsy", scores: [40, 0, 30, 52, 55] },
      ],
    },

    conversion: {
      bySource: [
        {
          name: "Hacker News",
          signup: "3.0%",
          trial: "41%",
          paid: "7.9%",
          worst: "Visit → signup",
        },
        { name: "Email", signup: "4.2%", trial: "33%", paid: "7.2%", worst: "Signup → trial" },
        { name: "Direct", signup: "3.0%", trial: "31%", paid: "8.7%", worst: "Visit → signup" },
        {
          name: "Google search",
          signup: "2.7%",
          trial: "27%",
          paid: "5.7%",
          worst: "Trial → paid",
        },
        { name: "Social", signup: "2.0%", trial: "22%", paid: "4.5%", worst: "Signup → trial" },
      ],
      sources,
      funnel: [
        { label: "Visited", value: 71900, shown: "71.9k" },
        {
          label: "Signed up",
          value: 1932,
          shown: "1,932",
          rate: "2.7%",
          why: "Rivals start free; you ask for a card",
          tone: "warn" as Tone,
        },
        {
          label: "Started trial",
          value: 588,
          shown: "588",
          rate: "30%",
          why: "Normal for a card-first trial",
          tone: "neutral" as Tone,
        },
        {
          label: "Paid",
          value: 44,
          shown: "44",
          rate: "7.5%",
          why: "Up from 6.8% after the new pricing page",
          tone: "good" as Tone,
        },
      ],
      pages: [
        { path: "/compare/databox", rate: 4.0, load: 0.9 },
        { path: "/pricing", rate: 3.9, load: 1.4 },
        { path: "/", rate: 2.5, load: 2.1 },
        { path: "/blog/stripe-mrr-explained", rate: 2.3, load: 1.8 },
        { path: "/features", rate: 1.4, load: 3.6 },
      ],
      offers: [
        { name: "Acme (you)", first: "14-day trial", card: true, form: "5 fields", price: "$58" },
        { name: "Metricly", first: "Free plan", card: false, form: "Google sign-in", price: "$29" },
        { name: "Growthboard", first: "Free plan", card: false, form: "2 fields", price: "$39" },
        { name: "Statsy", first: "7-day trial", card: true, form: "4 fields", price: "$24" },
      ],
    },

    ads: {
      campaigns: [
        { name: "Founders retargeting", network: "Meta", spend: 420, signups: 52, customers: 3 },
        {
          name: "“startup metrics” search",
          network: "Google",
          spend: 510,
          signups: 28,
          customers: 2,
        },
        { name: "Competitor names", network: "Google", spend: 310, signups: 16, customers: 0 },
      ],
      weeks: [
        { label: d(27), spend: 290, customers: 1 },
        { label: d(20), spend: 300, customers: 1 },
        { label: d(13), spend: 320, customers: 2 },
        { label: d(6), spend: 330, customers: 1 },
      ],
      waste: [
        {
          search: "acme analytics",
          rank: "#1",
          spend: "$62",
          verdict: "Already #1",
          tone: "bad" as Tone,
        },
        {
          search: "acme pricing",
          rank: "#1",
          spend: "$38",
          verdict: "Already #1",
          tone: "bad" as Tone,
        },
        {
          search: "stripe mrr calculation",
          rank: "#9",
          spend: "$44",
          verdict: "Keep: you lost rank",
          tone: "good" as Tone,
        },
        {
          search: "startup kpi dashboard",
          rank: "#3",
          spend: "$41",
          verdict: "Test pausing",
          tone: "warn" as Tone,
        },
      ],
      rivalAds: [
        {
          who: "Metricly",
          headline: "Half the price of Acme.",
          text: "All your startup metrics for $29 a month. No card to start.",
          cta: "Start free",
          days: 61,
          note: "long-running: likely works",
        },
        {
          who: "Growthboard",
          headline: "Switching from Acme?",
          text: "Import your dashboards in one click. Free for small teams.",
          cta: "Import now",
          days: 5,
          note: "new: aimed at your customers",
        },
        {
          who: "Metricly",
          headline: "AI that explains your numbers",
          text: "Ask why signups dropped. Get an answer in seconds.",
          cta: "Try AI Insights",
          days: 9,
          note: "copies your main promise",
        },
        {
          who: "Statsy",
          headline: "Analytics for sales teams",
          text: "See which accounts are about to buy.",
          cta: "Book a demo",
          days: 14,
          note: "moving to bigger customers",
        },
      ],
    },

    revenue: {
      movements: [
        { when: d(0), name: "Lumen Labs", kind: "New", amount: 58, tone: "good" as Tone },
        { when: d(1), name: "Orbitly", kind: "Upgrade", amount: 41, tone: "good" as Tone },
        { when: d(1), name: "Pinecrest", kind: "Cancelled", amount: -58, tone: "bad" as Tone },
        { when: d(2), name: "Kitewise", kind: "Downgrade", amount: -29, tone: "warn" as Tone },
        {
          when: d(3),
          name: "Northpeak Labs",
          kind: "Payment failed",
          amount: -180,
          tone: "bad" as Tone,
        },
        { when: d(4), name: "Tessellate", kind: "New", amount: 58, tone: "good" as Tone },
      ],
      reasons: [
        { reason: "Too expensive", count: 7, mrr: 380 },
        { reason: "Moved to another tool", count: 4, mrr: 260, note: "2 named Metricly" },
        { reason: "Checkout or payment failed", count: 3, mrr: 174 },
        { reason: "No longer needed", count: 3, mrr: 120 },
        { reason: "No reason given", count: 2, mrr: 56 },
      ],
      mrr: [
        18020, 18040, 18010, 18060, 18090, 18110, 18100, 18130, 18160, 18150, 18190, 18210, 18230,
        18220, 18250, 18280, 18300, 18290, 18320, 18340, 18350, 18370, 18380, 18360, 18370, 18390,
        18380, 18400,
      ],
      mrrAxis: axis(27),
      pricingPos: 7 / 27,
      bridge: [
        { label: "New customers", value: 1580, note: "44 customers" },
        { label: "Upgrades", value: 540, note: "12 accounts, mostly to the new plan" },
        { label: "Downgrades", value: -750, note: "9 accounts" },
        { label: "Cancelled", value: -990, note: "19 accounts" },
      ],
      atRisk: [
        {
          name: "Brightlane",
          mrr: 290,
          tone: "bad" as Tone,
          signals: [
            "Logins down 70% in 2 weeks",
            `Hit the checkout error on ${events.brightlaneError}`,
          ],
        },
        {
          name: "Northpeak Labs",
          mrr: 180,
          tone: "bad" as Tone,
          signals: ["Card expires this month", "Payment failed once"],
        },
        { name: "Kitewise", mrr: 145, tone: "warn" as Tone, signals: ["Removed 3 of 5 seats"] },
        {
          name: "Foldwork",
          mrr: 120,
          tone: "warn" as Tone,
          signals: ["Opened the cancel page twice"],
        },
        { name: "Quanta HQ", mrr: 95, tone: "warn" as Tone, signals: ["No logins for 18 days"] },
        {
          name: "Tinyloop",
          mrr: 60,
          tone: "warn" as Tone,
          signals: ["Support ticket: “too pricey since the change”"],
        },
      ],
      cohorts: [
        { start: "Jul", kept: [100, 88, 82, 79, 77, 76] },
        { start: "Aug", kept: [100, 86, 80, 77, 75] },
        { start: "Sep", kept: [100, 90, 85, 83] },
        { start: "Oct", kept: [100, 91, 87] },
        { start: "Nov", kept: [100, 93] },
        { start: "Dec", kept: [100] },
      ],
      cancels: [3, 4, 3, 5, 4, 3, 7, 4, 5, 6],
      cancelsHot: [6, 9],
      cancelsAxis: [d(69), d(48), d(27), d(6)],
    },

    health: {
      errorsList: [
        {
          title: "TypeError: cannot read 'plan' of undefined",
          where: "/checkout",
          count: "2,805",
          first: events.deploy,
          status: "New",
          tone: "bad" as Tone,
          step: "Checkout",
        },
        {
          title: "ChunkLoadError on /features",
          where: "/features",
          count: "96",
          first: d(40),
          status: "Recurring",
          tone: "warn" as Tone,
          step: "Landing pages",
        },
        {
          title: "401 from /api/onboarding/sync",
          where: "onboarding",
          count: "41",
          first: d(22),
          status: "Recurring",
          tone: "warn" as Tone,
          step: "Onboarding",
        },
        {
          title: "ResizeObserver loop limit exceeded",
          where: "dashboard",
          count: "1,120",
          first: d(90),
          status: "Harmless",
          tone: "neutral" as Tone,
          step: "In the app",
        },
      ],
      slowPages: [
        { path: "/features", lcp: "3.6 s", visits: "4.1k", gain: "~40 signups a month" },
        { path: "/", lcp: "2.4 s", visits: "18.2k", gain: "~25 signups a month" },
        {
          path: "/blog/stripe-mrr-explained",
          lcp: "2.2 s",
          visits: "6.3k",
          gain: "~8 signups a month",
        },
      ],
      problems: [
        {
          tone: "bad" as Tone,
          title: "Checkout error since deploy v2.14.0",
          detail: "TypeError in /checkout · 14% of checkout visits fail",
          a: "11 trials",
          an: "couldn't pay",
          b: "$570/mo",
          bn: "at risk",
          src: "Sentry + Stripe + Amplitude",
        },
        {
          tone: "warn" as Tone,
          title: "/features loads in 3.6 s on phones",
          detail: "Largest image 1.9 MB · Google says “poor”",
          a: "~40",
          an: "signups lost a month",
          b: "~$110/mo",
          bn: "estimate",
          src: "Cloudflare + Google PageSpeed",
        },
        {
          tone: "warn" as Tone,
          title: "Signup emails land in spam for some",
          detail: "No DMARC record on acme.dev",
          a: "~6%",
          an: "never confirm",
          src: "DNS check + Amplitude",
        },
        {
          tone: "warn" as Tone,
          title: "db-1 disk 78% full",
          detail: "Fills in about 19 days at this rate",
          a: "Outage",
          an: "in about 19 days",
          src: "DigitalOcean",
        },
      ] as {
        tone: Tone;
        title: string;
        detail: string;
        a: string;
        an: string;
        b?: string;
        bn?: string;
        src: string;
      }[],
      services: [
        { name: "Website", bad: null, warn: null, note: "99.98% up" },
        { name: "Checkout", bad: 25, warn: null, note: `Failing since ${events.deploy}` },
        { name: "Payments", bad: 25, warn: null, note: "7 failed a day" },
        { name: "Servers", bad: null, warn: 18, note: "db-1 disk 78%" },
      ] as { name: string; bad: number | null; warn: number | null; note: string }[],
      statusAxis: [d(27), d(0)],
      errors: [120, 129, 138, 120, 129, 138, 120, 129, 138, 120, 129, 940, 905, 960],
      checkouts: [21, 20, 22, 19, 23, 21, 22, 20, 21, 22, 21, 16, 15, 17],
      steps: [
        { name: "Landing pages", pct: 0.1 },
        { name: "Sign-up form", pct: 0.2 },
        { name: "Onboarding", pct: 1.1 },
        { name: "Pricing page", pct: 0.3 },
        { name: "Checkout", pct: 14 },
      ],
      vitals: [
        {
          name: "Acme (you)",
          lcp: ["2.9 s", "warn"],
          inp: ["180 ms", "good"],
          cls: ["0.04", "good"],
          up: "99.92%",
        },
        {
          name: "Metricly",
          lcp: ["1.6 s", "good"],
          inp: ["140 ms", "good"],
          cls: ["0.02", "good"],
          up: "100%",
        },
        {
          name: "Growthboard",
          lcp: ["1.8 s", "good"],
          inp: ["210 ms", "warn"],
          cls: ["0.11", "warn"],
          up: "99.80%",
        },
        {
          name: "Statsy",
          lcp: ["3.4 s", "bad"],
          inp: ["320 ms", "warn"],
          cls: ["0.08", "good"],
          up: "99.95%",
        },
      ] as {
        name: string;
        lcp: [string, Tone];
        inp: [string, Tone];
        cls: [string, Tone];
        up: string;
      }[],
      checklist: [
        { tone: "good" as Tone, name: "Website up", note: "99.92% · 1 incident, 14 min" },
        { tone: "good" as Tone, name: "SSL certificate", note: "renews in 64 days" },
        { tone: "good" as Tone, name: "Domain", note: "renews in 15 months" },
        {
          tone: "bad" as Tone,
          name: "Email: DMARC",
          note: "missing · signup emails may go to spam",
        },
        { tone: "good" as Tone, name: "Email: SPF, DKIM", note: "set" },
        { tone: "warn" as Tone, name: "Backups", note: "last one 26 hours ago" },
        { tone: "warn" as Tone, name: "Status page", note: "none public yet" },
      ],
    },

    competitors: {
      stories: [
        {
          who: "Growthboard",
          importance: "High",
          tone: "bad" as Tone,
          title: "Growthboard is going after your customers",
          what: `Published growthboard.app/vs/acme (${events.growthboardVs}), started a “Switching from Acme?” ad (${events.growthboardVs}), and added a one-click Acme import (${events.growthboardImport}).`,
          effect: `Affects you: clicks on searches for “acme” fell 12% since ${events.growthboardVs}.`,
          evidence: [
            "their /vs/acme page",
            "Meta Ad Library",
            "their changelog",
            "your Search Console",
          ],
        },
        {
          who: "Metricly",
          importance: "High",
          tone: "warn" as Tone,
          title: "Metricly is competing on price",
          what: `Cut Pro from $49 to $29 (${events.metriclyPrice}), and its ads now say “Half the price of Acme”.`,
          effect:
            "Little effect so far: your trials dipped for one week, then recovered. 1 cancellation mentioned price.",
          evidence: ["their pricing page", "Meta Ad Library", "Stripe", "support tickets"],
        },
        {
          who: "Metricly",
          importance: "Medium",
          tone: "neutral" as Tone,
          title: "Metricly launched “AI Insights”",
          what: `#3 on Product Hunt (${events.metriclyAi}). Same promise as your weekly answers.`,
          effect: "Watch: no change in your numbers yet.",
          evidence: ["Product Hunt", "their blog", "Hacker News"],
        },
        {
          who: "Statsy",
          importance: "Medium",
          tone: "good" as Tone,
          title: "Statsy is moving to bigger customers",
          what: `Posted 4 sales roles and a “Book a demo” ad (${events.statsyHiring}).`,
          effect: "Probably good for you: less competition for small startups.",
          evidence: ["Greenhouse job board", "Google Ads Transparency Center"],
        },
      ],
      map: [
        { name: "Metricly", price: 29, score: 78, visits: 125, label: "below" },
        { name: "Growthboard", price: 39, score: 71, visits: 82, label: "right" },
        { name: "Acme (you)", price: 58, score: 64, visits: 72, label: "left" },
        { name: "Statsy", price: 24, score: 52, visits: 20, label: "right" },
      ] as {
        name: string;
        price: number;
        score: number;
        visits: number;
        label: "below" | "right" | "left";
      }[],
      prices: [
        { name: "Metricly", before: 49, after: 29, at: 23 },
        { name: "Growthboard", before: 39, after: 39, at: 0 },
        { name: "Statsy", before: 24, after: 24, at: 0 },
        { name: "Acme (you)", before: 49, after: 58, at: 22 },
      ],
      sentiment: [
        { name: "Acme (you)", pos: 62, neu: 30, neg: 8, count: 23 },
        { name: "Metricly", pos: 48, neu: 34, neg: 18, count: 41 },
        { name: "Growthboard", pos: 55, neu: 37, neg: 8, count: 58 },
        { name: "Statsy", pos: 40, neu: 45, neg: 15, count: 9 },
      ],
      hiring: [
        { name: "Metricly", roles: [4, 3, 1, 1] },
        { name: "Growthboard", roles: [2, 1, 1, 0] },
        { name: "Statsy", roles: [1, 0, 2, 4] },
        { name: "Acme (you)", roles: [2, 0, 0, 0] },
      ],
    },

    impact: {
      signups60: Array.from({ length: 60 }, (_, i) => {
        let v = 62 + 6 * Math.sin(i / 2.3) - (i % 7 === 5 || i % 7 === 6 ? 10 : 0);
        if (i >= 19 && i <= 22) v += [90, 55, 25, 10][i - 19] ?? 0;
        if (i >= 45 && i <= 48) v += [70, 40, 18, 8][i - 45] ?? 0;
        if (i >= 53) v -= 9;
        return Math.round(v);
      }),
      axis: axis(59),
      events: [
        {
          n: 1,
          lane: "You",
          pos: 18 / 59,
          title: "Product Hunt launch",
          date: events.launch,
          mid: "+1,900 visits · 210 signups",
          money: "2 paying · +$104/mo",
          verdict: "Weak",
          tone: "warn" as Tone,
          confidence: "High",
        },
        {
          n: 4,
          lane: "Outside",
          pos: 44 / 59,
          title: "Hacker News thread",
          date: events.hn,
          mid: "+6,200 visits · 186 signups",
          money: "6 paying · +$312/mo",
          verdict: "Worked",
          tone: "good" as Tone,
          confidence: "High",
        },
        {
          n: 2,
          lane: "You",
          pos: 39 / 59,
          title: "Price $49 → $58",
          date: events.pricing,
          mid: "Trial → paid 6.8% → 7.5%",
          money: "+$540/mo from upgrades",
          verdict: "Worked",
          tone: "good" as Tone,
          confidence: "Medium",
        },
        {
          n: 3,
          lane: "Competitors",
          pos: 43 / 59,
          title: "Metricly cuts to $29",
          date: events.metriclyPrice,
          mid: "Trials −40 for one week",
          money: "1 cancellation named price",
          verdict: "Faded",
          tone: "neutral" as Tone,
          confidence: "Medium",
        },
        {
          n: 5,
          lane: "Outside",
          pos: 52 / 59,
          title: "Google core update",
          date: events.googleUpdate,
          mid: "“stripe mrr calculation” #4 → #9",
          money: "−4,100 visits a month",
          verdict: "Hurt",
          tone: "bad" as Tone,
          confidence: "Medium",
        },
        {
          n: 6,
          lane: "Competitors",
          pos: 54 / 59,
          title: "Growthboard /vs/acme",
          date: events.growthboardVs,
          mid: "Clicks on your name −12%",
          money: "too early for revenue",
          verdict: "Hurting",
          tone: "bad" as Tone,
          confidence: "Low",
        },
        {
          n: 7,
          lane: "You",
          pos: 56 / 59,
          title: "Deploy v2.14.0",
          date: events.deploy,
          mid: "Checkout errors 7×",
          money: "11 trials couldn't pay",
          verdict: "Hurt",
          tone: "bad" as Tone,
          confidence: "High",
        },
      ],
      launches: {
        a: { title: `Product Hunt launch · ${events.launch}`, color: "#DA552F" },
        b: { title: `Hacker News thread · ${events.hn}`, color: "#FF6600" },
        rows: [
          { label: "Visits", a: 1900, b: 6200, as: "1.9k", bs: "6.2k" },
          { label: "Signups", a: 210, b: 186, as: "210", bs: "186" },
          { label: "Paying", a: 2, b: 6, as: "2", bs: "6" },
          { label: "MRR added", a: 104, b: 312, as: "$104", bs: "$312" },
        ],
      },
    },
  };
}

export type Sample = ReturnType<typeof sample>;
