/**
 * "Open in …" links: the matching report in the tool itself, for the property or
 * site this project is connected to. Built from the connection's account label,
 * so no extra API calls. Returns null when the tool has no stable report URL.
 */

export type Report =
  "home" | "devices" | "acquisition" | "pages" | "countries" | "queries" | "search-pages";

const TOOL: Record<string, string> = {
  ga4: "Google Analytics",
  gsc: "Search Console",
  cloudflare: "Cloudflare",
  amplitude: "Amplitude",
  posthog: "PostHog",
  stripe: "Stripe",
  sentry: "Sentry",
};

/** GA4 report ids (verified against analytics.google.com). */
const GA4_REPORT: Partial<Record<Report, string>> = {
  devices: "user-technology-detail",
  acquisition: "lifecycle-traffic-acquisition-v2",
  pages: "all-pages-and-screens",
  countries: "user-demographics-detail",
};

export function deepLink(
  source: string,
  accountRef: string | null | undefined,
  report: Report = "home",
): { url: string; label: string } | null {
  const label = `Open in ${TOOL[source] ?? source}`;
  const ref = accountRef ?? "";
  switch (source) {
    case "ga4": {
      const id = /GA4 property (\d+)/.exec(ref)?.[1];
      if (!id) return { url: "https://analytics.google.com/analytics/web/", label };
      const r = GA4_REPORT[report];
      return {
        url: `https://analytics.google.com/analytics/web/#/p${id}/reports/${r ? `explorer?r=${r}` : "intelligenthome"}`,
        label,
      };
    }
    case "gsc": {
      const site = ref.split(" · ")[0]?.trim();
      if (!site) return { url: "https://search.google.com/search-console", label };
      const q = new URLSearchParams({ resource_id: site });
      if (report === "search-pages" || report === "pages") q.set("breakdown", "page");
      if (report === "devices") q.set("breakdown", "device");
      if (report === "countries") q.set("breakdown", "country");
      return {
        url: `https://search.google.com/search-console/performance/search-analytics?${q}`,
        label,
      };
    }
    case "cloudflare":
      return { url: "https://dash.cloudflare.com/?to=/:account/web-analytics", label };
    case "amplitude":
      return {
        url: /\(EU\)/.test(ref)
          ? "https://analytics.eu.amplitude.com/"
          : "https://app.amplitude.com/",
        label,
      };
    case "posthog":
      return { url: "https://app.posthog.com/", label };
    case "stripe":
      return { url: "https://dashboard.stripe.com/", label };
    case "sentry":
      return { url: "https://sentry.io/issues/", label };
    default:
      return null;
  }
}

/** Which report fits a breakdown dimension. */
export function reportForDim(dim: string): Report {
  if (dim === "device" || dim === "platform") return "devices";
  if (dim === "channel" || dim === "referrer" || dim === "source") return "acquisition";
  if (dim === "landing_page" || dim === "page") return "pages";
  if (dim === "country") return "countries";
  if (dim === "query") return "queries";
  return "home";
}
