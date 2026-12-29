/** The sections of a project, in sidebar order. Shared by the sidebar and the pages. */
export type SectionKey =
  "discovery" | "conversion" | "ads" | "revenue" | "health" | "competitors" | "impact";

export interface SectionDef {
  key: SectionKey;
  label: string;
  group: "Grow" | "Keep" | "Watch";
  /** What the page is for, in one or two sentences. */
  purpose: string;
  /** Tools that make it work for a real project. */
  needs: string[];
  /** Shown when none of those are connected. */
  connectTitle: string;
  connectBody: string;
  /** Top tabs; the first one is the answer. `sampleBadge` shows on the sample project only. */
  tabs: { id: string; label: string; sampleBadge?: string }[];
}

export const SECTIONS: SectionDef[] = [
  {
    key: "discovery",
    tabs: [
      { id: "overview", label: "Overview" },
      { id: "traffic", label: "Visitors" },
      { id: "search", label: "Search" },
      { id: "ai", label: "AI answers" },
      { id: "backlinks", label: "Backlinks", sampleBadge: "+26" },
      { id: "mentions", label: "Mentions", sampleBadge: "4 new" },
    ],
    label: "Traffic & search",
    group: "Grow",
    purpose:
      "How people find you anywhere on the internet: search, AI assistants, launches, mentions and links, and the visits they bring.",
    needs: ["gsc", "ga4", "cloudflare"],
    connectTitle: "Connect Search Console and your analytics",
    connectBody:
      "Search rankings and the visits each place brings. AI-assistant and mention checks run from public sources once your website is set.",
  },
  {
    key: "conversion",
    tabs: [
      { id: "overview", label: "Overview" },
      { id: "funnel", label: "Funnel" },
      { id: "pages", label: "Landing pages" },
    ],
    label: "Conversion & funnels",
    group: "Grow",
    purpose:
      "Which places send people who sign up and pay, and where the rest drop off. Joins your analytics, product events and Stripe, so you see revenue per source, not just clicks.",
    needs: ["ga4", "amplitude", "posthog", "stripe"],
    connectTitle: "Connect analytics and Stripe",
    connectBody:
      "Signalyst matches visitors to signups and to paying customers, so each source gets a revenue number.",
  },
  {
    key: "ads",
    tabs: [
      { id: "results", label: "Results" },
      { id: "waste", label: "Wasted spend", sampleBadge: "$100/mo" },
      { id: "rivals", label: "Rival ads", sampleBadge: "2 new" },
    ],
    label: "Ads",
    group: "Grow",
    purpose:
      "What your ad money brings back, followed all the way to paying customers in Stripe, not just clicks. Also shows the ads your competitors run.",
    needs: ["google_ads", "meta_ads"],
    connectTitle: "Ad connectors are coming next",
    connectBody:
      "Google Ads and Meta Ads joined with Stripe: cost per paying customer and payback per campaign.",
  },
  {
    key: "revenue",
    tabs: [
      { id: "overview", label: "Overview" },
      { id: "customers", label: "Customers", sampleBadge: "6 at risk" },
      { id: "retention", label: "Retention" },
    ],
    label: "Revenue",
    group: "Keep",
    purpose:
      "Monthly recurring revenue, what moved it, and which customers are about to leave. Joins Stripe with product usage and your Health page, so you see the warning before the cancellation.",
    needs: ["stripe"],
    connectTitle: "Connect Stripe to see revenue",
    connectBody: "MRR, new and cancelled customers, failed payments. Read-only key.",
  },
  {
    key: "health",
    tabs: [
      { id: "overview", label: "Overview" },
      { id: "errors", label: "Errors", sampleBadge: "1 new" },
      { id: "speed", label: "Speed" },
    ],
    label: "App errors",
    group: "Keep",
    purpose:
      "Whether your site, servers, email and payments work, and what each problem costs you in signups and money.",
    needs: ["sentry", "cloudflare"],
    connectTitle: "Connect Sentry or Cloudflare",
    connectBody: "Errors, outages and speed, priced in lost signups and money.",
  },
  {
    key: "competitors",
    tabs: [
      { id: "compare", label: "Compare" },
      { id: "competitors", label: "Competitors" },
      { id: "changes", label: "Changes" },
    ],
    label: "Competitors",
    group: "Watch",
    purpose:
      "What your competitors changed, and whether it affects you. All from public sources: their sites, pricing pages, job boards, ad libraries and mentions.",
    needs: [],
    connectTitle: "Add your competitors",
    connectBody: "Signalyst checks the same public sources for each of them.",
  },
  {
    key: "impact",
    tabs: [
      { id: "overview", label: "Overview" },
      { id: "timeline", label: "Timeline" },
      { id: "launches", label: "Compare launches" },
    ],
    label: "Impact",
    group: "Watch",
    purpose:
      "Did that launch, post, price change, deploy or competitor move matter? Every dated event measured from before to after, all the way to paying customers.",
    needs: ["ga4", "stripe"],
    connectTitle: "Connect analytics and Stripe",
    connectBody: "Impact needs visits and payments to measure each event before and after.",
  },
];

export const SECTION_BY_KEY = Object.fromEntries(SECTIONS.map((s) => [s.key, s])) as Record<
  SectionKey,
  SectionDef
>;
