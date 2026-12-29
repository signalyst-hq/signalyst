import { registerPlugin } from "@signalyst/plugins";

/**
 * The app's own sidebar and settings tabs, registered like any other plugin.
 * Pages for these paths live in app/(app)/p/[id]/…; a plugin's pages live under
 * /p/<id>/x/<slug> (see docs/PLUGINS.md).
 */
registerPlugin({
  id: "core",
  name: "Signalyst core",
  nav: [
    { path: "", label: "Overview", icon: "LayoutDashboard", group: "main", dataPage: true },
    { path: "/actions", label: "Actions", icon: "ListChecks", group: "main" },
    { path: "/ask", label: "Ask AI", icon: "Sparkles", group: "main" },
    { path: "/strategy", label: "GTM", icon: "Target", group: "main" },
    {
      path: "/discovery",
      label: "Discovery",
      icon: "Globe",
      group: "grow",
      needs: ["gsc", "ga4", "cloudflare"],
      dataPage: true,
    },
    { path: "/opportunities", label: "Opportunities", icon: "Lightbulb", group: "grow" },
    {
      path: "/ads",
      label: "Ads",
      icon: "Megaphone",
      group: "grow",
      needs: ["google_ads", "meta_ads"],
      dataPage: true,
      sampleOnly: true,
    },
    {
      path: "/conversion",
      label: "Conversion",
      icon: "Users",
      group: "keep",
      needs: ["ga4", "amplitude", "posthog", "stripe"],
      dataPage: true,
    },
    {
      path: "/funnels",
      label: "Funnels",
      icon: "Filter",
      group: "keep",
      dataPage: true,
    },
    {
      path: "/features",
      label: "Features",
      icon: "Boxes",
      group: "keep",
      needs: ["amplitude", "posthog", "sentry", "ga4"],
    },
    {
      path: "/revenue",
      label: "Revenue",
      icon: "DollarSign",
      group: "keep",
      needs: ["stripe"],
      dataPage: true,
    },
    {
      path: "/health",
      label: "Health",
      icon: "Server",
      group: "keep",
      needs: ["sentry", "cloudflare"],
      dataPage: true,
    },
    { path: "/competitors", label: "Competitors", icon: "Swords", group: "watch" },
    {
      path: "/impact",
      label: "Impact",
      icon: "Rocket",
      group: "watch",
      needs: ["ga4", "stripe"],
      dataPage: true,
      sampleOnly: true,
    },
    { path: "/sources", label: "Sources", icon: "Plug", group: "data" },
    // Older pages, still reachable by link; not in the sidebar.
    { path: "/alerts", label: "Alerts", icon: "Bell", group: "main" },
    { path: "/brief", label: "Weekly brief", icon: "Newspaper", group: "watch" },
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
