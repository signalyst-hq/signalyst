import { declareFeature, registerPlugin } from "@signalyst/plugins";

/** Where "Learn more" on an Enterprise feature goes. */
const ENTERPRISE_URL =
  process.env.SIGNALYST_ENTERPRISE_URL || "https://github.com/signalyst-hq/signalyst#enterprise";

// Places in the app that Signalyst Enterprise fills. Without the Enterprise
// plugins they show a short "in Enterprise" screen instead of a broken page.
declareFeature({
  id: "reach",
  name: "Reach out",
  description:
    "Launch sites, lists, communities and people to contact for your stage, each with a ready-to-send draft.",
  learnMoreUrl: ENTERPRISE_URL,
});
declareFeature({
  id: "backlinks",
  name: "Backlinks",
  description:
    "Directories, lists that name competitors but not you, awesome lists, newsletters, podcasts and pages AI cites, with how to get on each.",
  learnMoreUrl: ENTERPRISE_URL,
});
declareFeature({
  id: "battlecards",
  name: "Battlecards",
  description:
    "One page per competitor for sales calls: where you win, questions to ask and answers to the usual objections. Editable and shareable.",
  learnMoreUrl: ENTERPRISE_URL,
});

/**
 * The app's own sidebar and settings tabs, registered like any other plugin.
 * Pages for these paths live in app/(app)/p/[id]/…; a plugin's pages live under
 * /p/<id>/x/<slug> (see docs/PLUGINS.md).
 */
declareFeature({
  id: "reviews-buzz",
  name: "Reviews & buzz",
  description:
    "Reviews and mentions of you and each competitor over time: volume, sentiment and star rating, a you-vs-them chart, and the top praises and complaints with links. Battlecards use them too.",
  learnMoreUrl: ENTERPRISE_URL,
});
declareFeature({
  id: "ai-engines",
  name: "More AI assistants",
  description:
    "Ask Perplexity, ChatGPT, Gemini and Google AI Overviews too, next to the AI you connected, and compare share of voice across them.",
  learnMoreUrl: ENTERPRISE_URL,
});
declareFeature({
  id: "share-links",
  name: "Read-only dashboard link",
  description:
    "A link anyone can open to see this project's key numbers vs the period before, nothing else. Revoke it any time.",
  learnMoreUrl: ENTERPRISE_URL,
  settingsTab: "project",
});
declareFeature({
  id: "scheduled-reports",
  name: "Scheduled report",
  description: "The KPI report posted to your Slack channel every week or month.",
  learnMoreUrl: ENTERPRISE_URL,
  settingsTab: "project",
});
declareFeature({
  id: "sso",
  name: "Single sign-on",
  description:
    "People sign in with their company Google account; anyone from your allowed domains joins the workspace automatically.",
  learnMoreUrl: ENTERPRISE_URL,
  settingsTab: "general",
});
declareFeature({
  id: "audit-log",
  name: "Audit log",
  description: "Who changed what and when: sources, members, tokens, settings and projects.",
  learnMoreUrl: ENTERPRISE_URL,
  settingsTab: "general",
});
declareFeature({
  id: "teams",
  name: "My team: several teams",
  description:
    "Create more teams, switch between them and give each its own projects and members. Owners can hand over ownership.",
  learnMoreUrl: ENTERPRISE_URL,
  settingsTab: "members",
});
declareFeature({
  id: "roles",
  name: "Member roles",
  description:
    "Give teammates a Viewer role: they see every page but can't change sources, settings or opportunities.",
  learnMoreUrl: ENTERPRISE_URL,
  settingsTab: "members",
});

registerPlugin({
  id: "core",
  name: "Signalyst core",
  // Most useful from day one at the top; "later" things under More.
  nav: [
    {
      path: "",
      label: "Overview",
      hint: "This week · Weekly brief",
      icon: "LayoutDashboard",
      group: "main",
      dataPage: true,
    },
    {
      path: "/sources",
      label: "Sources",
      hint: "The tools connected to this project",
      icon: "Plug",
      group: "data",
    },
    {
      path: "/ask",
      label: "Ask AI",
      hint: "Ask anything about your numbers",
      icon: "Sparkles",
      group: "main",
    },
    {
      path: "/competitors",
      label: "Competitors",
      hint: "Gap · Compare · Battlecards · Changes",
      icon: "Swords",
      group: "watch",
    },
    {
      path: "/opportunities",
      label: "Opportunities",
      hint: "Where to post, reply and get listed to bring visitors",
      icon: "Lightbulb",
      group: "grow",
    },
    {
      path: "/discovery",
      label: "Traffic & search",
      hint: "Where visitors come from: Google, AI answers and your site",
      icon: "Globe",
      group: "grow",
      needs: ["gsc", "ga4", "cloudflare"],
      dataPage: true,
    },
    {
      path: "/strategy",
      label: "Launch plan",
      hint: "Your positioning and go-to-market plan",
      icon: "Target",
      group: "grow",
    },
    {
      path: "/ads",
      label: "Ads",
      hint: "Paid campaigns and what they bring",
      icon: "Megaphone",
      group: "grow",
      needs: ["google_ads", "meta_ads"],
      dataPage: true,
      sampleOnly: true,
    },
    {
      path: "/conversion",
      label: "Conversion & funnels",
      hint: "Which visitors sign up and pay, and where they drop off",
      icon: "Users",
      group: "keep",
      needs: ["ga4", "amplitude", "posthog", "stripe"],
      dataPage: true,
      activeOn: ["/funnels"],
    },
    {
      path: "/funnels",
      label: "Funnels",
      hint: "Where people drop off between steps",
      icon: "Filter",
      group: "hidden",
      dataPage: true,
    },
    {
      path: "/features",
      label: "Features",
      hint: "Which parts of your app people use, and where they hit errors",
      icon: "Boxes",
      group: "keep",
      needs: ["amplitude", "posthog", "sentry", "ga4"],
    },
    {
      path: "/health",
      label: "App errors",
      hint: "Errors and site performance",
      icon: "Server",
      group: "keep",
      needs: ["sentry", "cloudflare"],
      dataPage: true,
    },
    {
      path: "/revenue",
      label: "Revenue",
      hint: "MRR, churn and revenue by channel (connect Stripe to see revenue)",
      icon: "DollarSign",
      group: "keep",
      needs: ["stripe"],
      dataPage: true,
    },
    {
      path: "/impact",
      label: "Impact",
      hint: "What your launches and changes did",
      icon: "Rocket",
      group: "keep",
      needs: ["ga4", "stripe"],
      dataPage: true,
      sampleOnly: true,
    },
    {
      path: "/alerts",
      label: "Alerts",
      hint: "Sudden drops and spikes, and your goals",
      icon: "Bell",
      group: "bottom",
    },
    {
      path: "/actions",
      label: "To-do list",
      hint: "Every suggestion from every page, in one checklist",
      icon: "ListChecks",
      group: "hidden",
    },
    {
      path: "/brief",
      label: "Weekly brief",
      hint: "Competitor moves worth acting on, each week",
      icon: "Newspaper",
      group: "hidden",
    },
  ],
  settingsTabs: [
    { id: "project", label: "This project", group: "project" },
    { id: "general", label: "Organization", group: "org" },
    { id: "projects", label: "Projects", group: "org" },
    { id: "members", label: "Members", group: "org" },
    { id: "appearance", label: "Appearance", group: "org" },
    { id: "ai", label: "AI", group: "org" },
    { id: "google", label: "Google", group: "org" },
  ],
});
