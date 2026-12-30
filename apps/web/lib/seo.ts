import "server-only";
import { gscRows } from "@signalyst/connectors";
import { getSetting, listConnections, setSetting } from "@signalyst/db";
import {
  addDays,
  decryptJson,
  type SeoOpportunity,
  seoOpportunities,
  todayIso,
} from "@signalyst/shared";
import { db, key } from "@/lib/server";

type P = { id: string; workspaceId: string };
const TTL = 6 * 3600_000;

export interface SeoState {
  at: string;
  items: SeoOpportunity[];
  site: string;
  error?: string;
}

/**
 * SEO opportunities from Search Console: the last 28 days against the 28 before,
 * by query and by page. Read live from Google, kept for 6 hours.
 */
export async function seoState(p: P, fresh = false): Promise<SeoState | null> {
  const gsc = (await listConnections(db(), p.id)).find(
    (c) => c.source === "gsc" && c.status !== "paused",
  );
  if (!gsc) return null;
  const cacheKey = `seo_gsc:${p.id}`;
  const cached = await getSetting<SeoState>(db(), p.workspaceId, cacheKey);
  if (!fresh && cached && Date.now() - Date.parse(cached.at) < TTL) return cached;
  const site = gsc.accountRef ?? "";
  try {
    const config = await decryptJson(await key(), gsc.credentials);
    // Search Console data lags ~2 days.
    const to = addDays(todayIso(), -2);
    const from = addDays(to, -27);
    const pTo = addDays(from, -1);
    const pFrom = addDays(pTo, -27);
    const [q, pg, pq, ppg] = await Promise.all([
      gscRows(config, "query", from, to),
      gscRows(config, "page", from, to),
      gscRows(config, "query", pFrom, pTo),
      gscRows(config, "page", pFrom, pTo),
    ]);
    const state: SeoState = {
      at: new Date().toISOString(),
      site,
      items: seoOpportunities({ query: q, page: pg }, { query: pq, page: ppg }),
    };
    await setSetting(db(), p.workspaceId, cacheKey, state);
    return state;
  } catch (err) {
    const state: SeoState = {
      at: new Date().toISOString(),
      site,
      items: cached?.items ?? [],
      error: (err as Error).message.slice(0, 160),
    };
    return state;
  }
}
