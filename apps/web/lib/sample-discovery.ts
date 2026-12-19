/** Discovery tabs for the sample project: traffic, search, AI answers, backlinks. */
import type { Tone } from "@/components/viz";
import type { Sample } from "./sample";

function wave(n: number, base: number, amp: number, seed: number, trend = 0) {
  return Array.from({ length: n }, (_, i) => {
    const weekend = i % 7 === 5 || i % 7 === 6 ? 0.75 : 1;
    return Math.max(
      0,
      Math.round((base + trend * i) * weekend * (1 + amp * Math.sin(i * 0.9 + seed))),
    );
  });
}

export function discoverySample(s: Sample) {
  const { d } = s;
  const axis = [d(27), d(20), d(13), d(6), d(0)];
  const drop = (vals: number[], from: number, f: number) =>
    vals.map((v, i) => (i >= from ? Math.round(v * f) : v));
  const hn = (vals: number[]) => vals.map((v, i) => (i === 13 ? v + 1400 : i === 14 ? v + 700 : v));

  const channels = [
    { name: "Google search", color: "#2563EB", values: drop(wave(28, 860, 0.05, 1), 21, 0.72) },
    { name: "Direct", color: "#64748B", values: wave(28, 640, 0.05, 2) },
    { name: "Social", color: "#DB2777", values: wave(28, 290, 0.12, 3) },
    { name: "Referral", color: "#D97706", values: hn(wave(28, 170, 0.1, 4)) },
    { name: "Email", color: "#0D9488", values: wave(28, 180, 0.2, 5) },
    { name: "Paid", color: "#7C3AED", values: wave(28, 120, 0.1, 6) },
  ];

  return {
    axis,
    traffic: {
      merged: [
        { tool: "Google Analytics", role: "Visits, channels, landing pages", used: true },
        { tool: "Cloudflare", role: "Bot-free page views, countries", used: true },
        { tool: "Amplitude", role: "Signups per channel", used: true },
        { tool: "PostHog", role: "Not connected", used: false },
      ],
      kpis: [
        { label: "Visitors", value: "71.9k", pct: -21, note: "people, not page views" },
        { label: "New visitors", value: "78%", pct: 3, note: "first visit in 28 days" },
        { label: "Engaged", value: "54%", pct: -2, note: "stayed 10 s or viewed 2 pages" },
        { label: "Signups", value: "1,932", pct: -13, note: "2.7% of visitors" },
      ],
      channels,
      table: [
        {
          name: "Google search",
          visits: "21.6k",
          pct: -16,
          engaged: "58%",
          signups: "582",
          rate: "2.7%",
        },
        { name: "Direct", visits: "17.3k", pct: -4, engaged: "61%", signups: "520", rate: "3.0%" },
        { name: "Social", visits: "7.9k", pct: -8, engaged: "39%", signups: "160", rate: "2.0%" },
        {
          name: "Referral",
          visits: "10.1k",
          pct: 34,
          engaged: "57%",
          signups: "301",
          rate: "3.0%",
        },
        { name: "Email", visits: "5.0k", pct: 2, engaged: "66%", signups: "210", rate: "4.2%" },
        { name: "Paid", visits: "3.4k", pct: 15, engaged: "48%", signups: "96", rate: "2.8%" },
      ],
      referrers: [
        { site: "news.ycombinator.com", visits: "6.2k", note: "Show HN thread" },
        { site: "reddit.com", visits: "1.1k", note: "r/SaaS, r/startups" },
        { site: "indiestack.dev", visits: "1.1k", note: "blog post" },
        { site: "producthunt.com", visits: "420", note: "launch page" },
        { site: "perplexity.ai", visits: "260", note: "AI answers" },
        { site: "chatgpt.com", visits: "120", note: "AI answers" },
      ],
      pages: [
        { path: "/", visits: "18.2k", signups: "455" },
        { path: "/blog/stripe-mrr-explained", visits: "6.3k", signups: "145" },
        { path: "/pricing", visits: "5.6k", signups: "218" },
        { path: "/features", visits: "4.1k", signups: "57" },
        { path: "/compare/databox", visits: "2.0k", signups: "80" },
      ],
      countries: [
        { name: "United States", share: 38 },
        { name: "India", share: 14 },
        { name: "United Kingdom", share: 9 },
        { name: "Germany", share: 7 },
        { name: "Canada", share: 5 },
        { name: "Other", share: 27 },
      ],
      devices: [
        { name: "Desktop", share: 71 },
        { name: "Phone", share: 27 },
        { name: "Tablet", share: 2 },
      ],
    },
    search: {
      kpis: [
        { label: "Searches you rank for", value: "720", pct: 6, note: "Google top 100" },
        { label: "In the top 10", value: "84", pct: -9, note: "page 1" },
        { label: "Clicks from search", value: "21.6k", pct: -16, note: "Search Console" },
        {
          label: "Avg. position",
          value: "18.4",
          pct: 7,
          better: "down" as const,
          note: "lower is better",
        },
      ],
      positions: [
        { bucket: "1–3", now: 22, before: 26 },
        { bucket: "4–10", now: 62, before: 66 },
        { bucket: "11–20", now: 118, before: 104 },
        { bucket: "21–50", now: 241, before: 229 },
        { bucket: "51–100", now: 277, before: 255 },
      ],
      clicks: drop(wave(28, 860, 0.05, 1), 21, 0.72),
      impressions: drop(wave(28, 31000, 0.04, 2), 21, 0.85),
      keywords: [
        {
          kw: "stripe mrr calculation",
          volume: "2,400",
          pos: 9,
          was: 4,
          clicks: "310",
          tone: "bad" as Tone,
        },
        {
          kw: "acme analytics",
          volume: "880",
          pos: 1,
          was: 1,
          clicks: "2,140",
          tone: "neutral" as Tone,
        },
        {
          kw: "ga4 vs plausible",
          volume: "720",
          pos: 6,
          was: 7,
          clicks: "190",
          tone: "good" as Tone,
        },
        {
          kw: "startup kpi dashboard",
          volume: "590",
          pos: 3,
          was: 3,
          clicks: "160",
          tone: "neutral" as Tone,
        },
        {
          kw: "mrr formula",
          volume: "1,600",
          pos: 12,
          was: 15,
          clicks: "40",
          tone: "good" as Tone,
        },
        {
          kw: "saas metrics template",
          volume: "1,000",
          pos: 23,
          was: 31,
          clicks: "12",
          tone: "good" as Tone,
        },
      ],
      pages: [
        { path: "/blog/stripe-mrr-explained", clicks: "6.1k", pct: -38, kws: 140 },
        { path: "/", clicks: "5.2k", pct: -2, kws: 96 },
        { path: "/compare/databox", clicks: "1.4k", pct: 12, kws: 44 },
        { path: "/blog/ga4-vs-plausible", clicks: "1.1k", pct: 9, kws: 61 },
      ],
      cannibal:
        "Two pages compete for “mrr formula”: /blog/stripe-mrr-explained and /docs/metrics. Merge them.",
    },
    ai: {
      kpis: [
        { label: "Assistants that name you", value: "2 of 4", pct: 0, note: "Claude, Perplexity" },
        { label: "Prompts where you appear", value: "9 of 20", pct: 12, note: "weekly check" },
        { label: "Visits from AI", value: "380", pct: 46, note: "ChatGPT, Perplexity, Gemini" },
        { label: "Share of AI answers", value: "18%", pct: 5, note: "vs Metricly 41%" },
      ],
      prompts: [
        {
          prompt: "best analytics tool for a startup",
          you: [false, true, false, true],
          top: "Metricly",
        },
        { prompt: "how to calculate MRR from Stripe", you: [true, true, false, true], top: "Acme" },
        { prompt: "Databox alternative", you: [false, false, false, true], top: "Metricly" },
        { prompt: "open-source startup dashboard", you: [true, true, true, true], top: "Acme" },
        { prompt: "track competitors' pricing", you: [false, true, false, false], top: "Klue" },
      ],
      cited: [
        { source: "metricly.io/blog/mrr-guide", times: 7, who: "Metricly" },
        { source: "acme.dev/blog/stripe-mrr-explained", times: 5, who: "Acme (you)" },
        { source: "zapier.com/blog/best-analytics-tools", times: 4, who: "Lists rivals" },
        { source: "growthboard.app/vs/acme", times: 2, who: "Growthboard" },
      ],
    },
    backlinks: {
      kpis: [
        { label: "Authority score", value: "38", pct: 6, note: "0–100, like Semrush AS" },
        { label: "Sites linking to you", value: "410", pct: 10, note: "referring domains" },
        { label: "Links", value: "2,960", pct: 8, note: "all backlinks" },
        {
          label: "Lost this month",
          value: "11",
          pct: -27,
          better: "down" as const,
          note: "sites that removed a link",
        },
      ],
      weeks: [
        { label: d(55), gained: 14, lost: 6 },
        { label: d(48), gained: 9, lost: 4 },
        { label: d(41), gained: 22, lost: 5 },
        { label: d(34), gained: 8, lost: 7 },
        { label: d(27), gained: 11, lost: 3 },
        { label: d(20), gained: 7, lost: 2 },
        { label: d(13), gained: 26, lost: 4 },
        { label: d(6), gained: 6, lost: 2 },
      ],
      domains: [
        {
          site: "news.ycombinator.com",
          authority: 91,
          links: 3,
          first: s.events.hn,
          type: "Follow",
        },
        { site: "indiestack.dev", authority: 34, links: 2, first: d(9), type: "Follow" },
        {
          site: "producthunt.com",
          authority: 89,
          links: 1,
          first: s.events.launch,
          type: "Nofollow",
        },
        { site: "alternativeto.net", authority: 72, links: 1, first: d(120), type: "Nofollow" },
        { site: "dev.to", authority: 81, links: 4, first: d(64), type: "Follow" },
      ],
      changes: [
        { site: "saasweekly.io", kind: "New", page: "/blog/stripe-mrr-explained", when: d(3) },
        { site: "indiestack.dev", kind: "New", page: "/", when: d(9) },
        { site: "medium.com/@growthnotes", kind: "Lost", page: "/pricing", when: d(11) },
        { site: "startupstash.com", kind: "Lost", page: "/", when: d(16) },
      ],
      anchors: [
        { text: "acme", share: 34 },
        { text: "acme.dev", share: 21 },
        { text: "open-source analytics", share: 12 },
        { text: "stripe mrr", share: 8 },
        { text: "other", share: 25 },
      ],
      gap: [
        { site: "zapier.com", authority: 93, links: ["Metricly", "Growthboard"] },
        { site: "saashub.com", authority: 70, links: ["Metricly", "Growthboard", "Statsy"] },
        { site: "saasworthy.com", authority: 61, links: ["Metricly", "Statsy"] },
        { site: "indiehackers.com", authority: 78, links: ["Growthboard"] },
      ],
      compare: [
        { name: "Metricly", domains: 1240, authority: 52 },
        { name: "Growthboard", domains: 690, authority: 44 },
        { name: "Acme (you)", domains: 410, authority: 38 },
        { name: "Statsy", domains: 280, authority: 31 },
      ],
    },
  };
}

export type DiscoveryData = ReturnType<typeof discoverySample>;
