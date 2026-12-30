import "server-only";
import { getSetting, listConnections, setSetting } from "@signalyst/db";
import type { MetricKey } from "@signalyst/shared";
import { addDays, todayIso } from "@signalyst/shared";
import { type Kpi, metricWithPrevious, type Period } from "@/lib/data";
import type { PlatformId } from "@/lib/platform";
import { db } from "@/lib/server";

/**
 * Visitors from every tool that can count them, best first. Google Analytics
 * leads when it has numbers; otherwise Cloudflare, PostHog, Amplitude and
 * Google Search clicks stand in, each labelled with where it comes from.
 */
const CANDIDATES: { source: string; metric: MetricKey; label: string }[] = [
  { source: "ga4", metric: "traffic.users", label: "Google Analytics users" },
  { source: "cloudflare", metric: "traffic.users", label: "Cloudflare unique visitors" },
  { source: "posthog", metric: "traffic.users", label: "PostHog visitors" },
  { source: "amplitude", metric: "product.active_users", label: "Amplitude active users" },
  { source: "gsc", metric: "search.clicks", label: "Visits from Google Search" },
];

export interface VisitorSource {
  source: string;
  label: string;
  kpi: Kpi;
}

export async function visitorSources(
  projectId: string,
  p: Period,
  platform?: PlatformId,
): Promise<VisitorSource[]> {
  const connected = new Set((await listConnections(db(), projectId)).map((c) => c.source));
  const rows = await Promise.all(
    CANDIDATES.filter((c) => connected.has(c.source)).map(async (c) => {
      const kpi = await metricWithPrevious(projectId, c.metric, p, platform, c.source);
      return kpi && (kpi.current > 0 || kpi.previous > 0) ? { ...c, kpi } : null;
    }),
  );
  return rows.filter((r) => r !== null);
}

export interface GaEmpty {
  /** The GA4 tag(s) found on the site, if any were found yet. */
  tags: string[];
}

/**
 * Google Analytics is connected and has synced, but recorded nothing in the
 * last 90 days: usually the site's tag sends to another GA4 property.
 */
export async function gaEmpty(project: {
  id: string;
  workspaceId: string;
  url: string | null;
}): Promise<GaEmpty | null> {
  const ga = (await listConnections(db(), project.id)).find((c) => c.source === "ga4");
  if (!ga?.lastSyncAt) return null;
  const from = addDays(todayIso(), -90);
  const p: Period = { days: 90, from, to: todayIso(), prevFrom: from, prevTo: from };
  for (const m of ["traffic.users", "traffic.visits", "traffic.pageviews"] as MetricKey[]) {
    const k = await metricWithPrevious(project.id, m, p, undefined, "ga4");
    if (k && k.current > 0) return null;
  }
  return { tags: await siteGaTags(project) };
}

const TAG_TTL = 24 * 3600_000;
const inflight = new Set<string>();

/**
 * The GA4 measurement IDs (G-…) the project's site loads, from its HTML and
 * first-party scripts. Cached for a day; the first look runs in the background
 * so the page never waits on someone else's website.
 */
async function siteGaTags(project: { id: string; workspaceId: string; url: string | null }) {
  const key = `site_ga_tags:${project.id}`;
  const cached = await getSetting<{ at: string; tags: string[] }>(db(), project.workspaceId, key);
  const fresh = cached && Date.now() - Date.parse(cached.at) < TAG_TTL;
  if (!fresh && project.url && !inflight.has(project.id)) {
    inflight.add(project.id);
    void findGaTags(project.url)
      .then((tags) =>
        setSetting(db(), project.workspaceId, key, { at: new Date().toISOString(), tags }),
      )
      .catch(() => {})
      .finally(() => inflight.delete(project.id));
  }
  return cached?.tags ?? [];
}

const UA = { "user-agent": "SignalystBot/0.1" };
const get = async (url: string) => {
  const r = await fetch(url, {
    headers: UA,
    redirect: "follow",
    signal: AbortSignal.timeout(6000),
  });
  return r.ok ? (await r.text()).slice(0, 3_000_000) : "";
};

export async function findGaTags(siteUrl: string): Promise<string[]> {
  const site = new URL(siteUrl.startsWith("http") ? siteUrl : `https://${siteUrl}`);
  const html = await get(site.href);
  const tags = new Set(html.match(/\bG-[A-Z0-9]{6,12}\b/g) ?? []);
  const scripts = [...html.matchAll(/<script[^>]+src=["']([^"']+)["']/g)]
    .map((m) => {
      try {
        return new URL(m[1] ?? "", site);
      } catch {
        return null;
      }
    })
    .filter((u): u is URL => u !== null && u.host === site.host)
    .slice(0, 8);
  for (const u of scripts)
    for (const t of (await get(u.href).catch(() => "")).match(/\bG-[A-Z0-9]{6,12}\b/g) ?? [])
      tags.add(t);
  return [...tags].slice(0, 5);
}
