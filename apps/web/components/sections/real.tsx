import { DeviceSplit } from "@/components/device-split";
import { GeoPanel } from "@/components/geo-panel";
import { Funnel } from "@/components/growth";
import { MentionsPanel } from "@/components/mentions-panel";
import { MetricPage, type MetricPageDef } from "@/components/metric-page";
import { SectionPage } from "@/components/sections/page";
import { SiteScanPanel } from "@/components/site-scan";
import { pickTab, Tabs } from "@/components/tabs";
import { PageHeader } from "@/components/ui";
import { VisibilityPanel } from "@/components/visibility-panel";
import { GaEmptyWarning, VisitorsBySource } from "@/components/visitors-panel";
import { gaEmpty, visitorSources } from "@/lib/visitors";

const DISCOVERY_TABS = [
  { id: "visitors", label: "Visitors" },
  { id: "search", label: "Search" },
  { id: "visibility", label: "Visibility" },
  { id: "ai", label: "AI answers" },
  { id: "mentions", label: "Mentions" },
  { id: "scan", label: "Site scan" },
] as const;

const DISCOVERY_DEFS: Record<"visitors" | "search", RealDef> = {
  visitors: {
    needs: ["ga4", "cloudflare", "posthog"],
    metrics: ["traffic.users", "traffic.visits", "traffic.pageviews"],
    breakdowns: [
      // One card per topic: GA4 first, Cloudflare only when GA4 has nothing.
      // Devices and platforms are in the device split card above.
      {
        title: "Channels",
        source: "ga4",
        metric: "traffic.visits",
        dim: "channel",
        topic: "sources",
      },
      {
        title: "Referrers",
        source: "cloudflare",
        metric: "traffic.visits",
        dim: "referrer",
        topic: "sources",
      },
      {
        title: "Landing pages",
        source: "ga4",
        metric: "traffic.visits",
        dim: "landing_page",
        topic: "pages",
      },
      {
        title: "Pages",
        source: "cloudflare",
        metric: "traffic.pageviews",
        dim: "page",
        topic: "pages",
      },
      {
        title: "Countries",
        source: "ga4",
        metric: "traffic.visits",
        dim: "country",
        topic: "countries",
      },
      {
        title: "Countries",
        source: "cloudflare",
        metric: "traffic.visits",
        dim: "country",
        topic: "countries",
      },
    ],
  },
  search: {
    needs: ["gsc"],
    metrics: ["search.impressions", "search.clicks", "search.position"],
    breakdowns: [
      {
        title: "Searches you show up for",
        source: "gsc",
        metric: "search.impressions",
        dim: "query",
        limit: 25,
      },
      {
        title: "Searches that bring clicks",
        source: "gsc",
        metric: "search.clicks",
        dim: "query",
        limit: 15,
      },
      {
        title: "Pages shown in Google",
        source: "gsc",
        metric: "search.impressions",
        dim: "page",
        limit: 15,
      },
    ],
  },
};

import type { MetricKey } from "@signalyst/shared";
import { Card } from "@/components/ui";
import { connectedSources, funnel, metricSources } from "@/lib/data";
import { type PageProps, projectPage } from "@/lib/page";
import type { Sample } from "@/lib/sample";
import { SECTION_BY_KEY, type SectionKey } from "@/lib/sections";
import { projectOr404 } from "@/lib/server";

type RealDef = Omit<MetricPageDef, "path" | "title" | "description" | "emptyTitle" | "emptyBody">;

/** What a real project sees per section once one of its sources is connected. */
const REAL: Partial<Record<SectionKey, RealDef>> = {
  discovery: {
    needs: ["ga4", "gsc", "cloudflare", "posthog"],
    metrics: ["traffic.visits", "traffic.users", "search.clicks", "search.impressions"],
    breakdowns: [
      { title: "Channels", source: "ga4", metric: "traffic.visits", dim: "channel" },
      { title: "Top searches", source: "gsc", metric: "search.clicks", dim: "query" },
      { title: "Landing pages", source: "ga4", metric: "traffic.visits", dim: "landing_page" },
      { title: "Referrers", source: "cloudflare", metric: "traffic.visits", dim: "referrer" },
      { title: "Countries", source: "ga4", metric: "traffic.visits", dim: "country" },
      { title: "Search pages", source: "gsc", metric: "search.clicks", dim: "page" },
    ],
  },
  health: {
    needs: ["sentry"],
    metrics: ["quality.errors", "quality.new_issues", "quality.crash_free"],
    breakdowns: [],
  },
  conversion: {
    needs: ["amplitude", "posthog", "ga4", "stripe"],
    metrics: ["product.active_users", "product.signups", "product.activations", "revenue.new_subs"],
    labels: { "product.activations": "Activated", "revenue.new_subs": "New customers" },
    breakdowns: [
      {
        title: "Active users by platform (summed per day)",
        source: "amplitude",
        metric: "product.active_users",
        dim: "platform",
        limit: 6,
      },
      {
        title: "Signups by platform",
        source: "amplitude",
        metric: "product.signups",
        dim: "platform",
        limit: 6,
      },
      {
        title: "Events by platform",
        source: "amplitude",
        metric: "product.events",
        dim: "platform",
        limit: 6,
      },
      {
        title: "Product events",
        source: "amplitude",
        metric: "product.events",
        dim: "event",
        limit: 40,
        full: true,
      },
    ],
  },
};

/**
 * A section route: the sample story for the sample project, real numbers for a
 * project with a source connected, and what to connect otherwise.
 */
export async function SectionRoute({
  props,
  section,
  Sample,
}: {
  props: PageProps;
  section: SectionKey;
  Sample: (props: { s: Sample; projectId: string; tab?: string }) => React.ReactNode;
}) {
  const { id } = await props.params;
  const project = await projectOr404(id);
  const real = REAL[section];
  if (!project.demo && real) {
    const sources = await connectedSources(project.id);
    // Discovery always has the site scan, even before any tool is connected.
    if (section === "discovery" || real.needs.some((s) => sources.has(s))) {
      const def = SECTION_BY_KEY[section];
      const ctx = await projectPage(props);
      if (section === "discovery") {
        const withData = await metricSources(project.id);
        const fallback = ["traffic.visits", "traffic.users"].some((m) =>
          withData.has(m as MetricKey),
        )
          ? "visitors"
          : withData.has("search.impressions")
            ? "search"
            : "visibility";
        const tab = pickTab(DISCOVERY_TABS, ctx.sp.tab ?? fallback);
        const tabs = (
          <Tabs base={`/p/${project.id}/discovery`} active={tab} tabs={[...DISCOVERY_TABS]} />
        );
        if (tab === "scan" || tab === "visibility" || tab === "ai" || tab === "mentions")
          return (
            <div className="flex flex-col gap-5">
              <PageHeader title={def.label} description={def.purpose} />
              {tabs}
              {tab === "scan" ? (
                <SiteScanPanel project={project} />
              ) : tab === "mentions" ? (
                <MentionsPanel p={project} />
              ) : tab === "ai" ? (
                <GeoPanel p={project} />
              ) : (
                <VisibilityPanel p={project} />
              )}
            </div>
          );
        if (tab === "visitors" || tab === "search") {
          const [vRows, gaZero] =
            tab === "visitors"
              ? await Promise.all([
                  visitorSources(project.id, ctx.p, ctx.platform),
                  gaEmpty(project),
                ])
              : [[], null];
          return (
            <MetricPage
              ctx={ctx}
              top={
                <>
                  {tabs}
                  {gaZero && <GaEmptyWarning projectId={project.id} info={gaZero} />}
                  <VisitorsBySource
                    rows={vRows}
                    rangeLabel={ctx.range.label}
                    compareLabel={ctx.compareLabel}
                  />
                  {tab === "visitors" && <DeviceSplit project={project} p={ctx.p} />}
                </>
              }
              def={{
                ...DISCOVERY_DEFS[tab],
                path: "/discovery",
                title: def.label,
                description: def.purpose,
                emptyTitle:
                  tab === "visitors" ? "Connect a traffic source" : "Connect Search Console",
                emptyBody:
                  tab === "visitors"
                    ? "Google Analytics, Cloudflare Web Analytics or PostHog."
                    : "Clicks, impressions and rank from Google Search.",
              }}
            />
          );
        }
      }
      const steps = section === "conversion" ? await funnel(project.id, ctx.p) : [];
      return (
        <MetricPage
          ctx={ctx}
          top={
            section === "conversion" ? (
              <Tabs
                base={`/p/${project.id}`}
                active="conversion"
                tabs={[
                  { id: "conversion", label: "Conversion", href: `/p/${project.id}/conversion` },
                  { id: "funnels", label: "Funnels", href: `/p/${project.id}/funnels` },
                ]}
              />
            ) : undefined
          }
          def={{
            ...real,
            path: `/${section}`,
            title: def.label,
            description: def.purpose,
            emptyTitle: def.connectTitle,
            emptyBody: def.connectBody,
          }}
        >
          {steps.length > 1 && (
            <Card
              title="From visit to customer"
              subtitle={`${ctx.range.label} · change in conversion vs ${ctx.compareLabel}`}
              bodyClass="px-5 py-5"
            >
              <div className="max-w-3xl">
                <Funnel steps={steps} />
              </div>
            </Card>
          )}
        </MetricPage>
      );
    }
  }
  return (
    <SectionPage
      params={props.params}
      searchParams={props.searchParams}
      section={section}
      Sample={Sample}
    />
  );
}
