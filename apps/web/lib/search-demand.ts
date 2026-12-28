import "server-only";
import { googleQueries } from "@/lib/web-checks";

/**
 * What people search for around a product, from free sources only:
 * - Search Console: real Google searches the site already shows up for, with
 *   impressions and position. Position 8 to 30 with impressions is the best sign
 *   that one good article would start bringing visits.
 * - Autocomplete (Google, then DuckDuckGo): what people type around the topic.
 *   No volumes, but a suggestion that shows up from several starting phrases is
 *   a common search.
 * Google Trends and keyword-volume tools have no free API, so they aren't used.
 */

export interface SearchDemand {
  query: string;
  source: "google" | "suggest";
  impressions?: number;
  clicks?: number;
  position?: number;
  /** For autocomplete: how many starting phrases suggested it. */
  hits?: number;
}

const UA = "Mozilla/5.0 (compatible; SignalystBot/0.1; +https://github.com/signalyst-hq/signalyst)";

async function suggest(q: string): Promise<string[]> {
  const get = async (url: string) => {
    try {
      const r = await fetch(url, {
        headers: { "user-agent": UA },
        signal: AbortSignal.timeout(8000),
      });
      return r.ok ? ((await r.json()) as unknown) : null;
    } catch {
      return null;
    }
  };
  const g = await get(
    `https://suggestqueries.google.com/complete/search?client=firefox&hl=en&q=${encodeURIComponent(q)}`,
  );
  if (Array.isArray(g) && Array.isArray(g[1])) return (g[1] as string[]).slice(0, 10);
  const d = await get(`https://duckduckgo.com/ac/?type=list&q=${encodeURIComponent(q)}`);
  return Array.isArray(d) && Array.isArray(d[1]) ? (d[1] as string[]).slice(0, 10) : [];
}

const short = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^\w\s'-]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .slice(0, 4)
    .join(" ");

/**
 * `seeds`: short phrases about the product (buyer searches, category, "X alternative").
 * `brand`: the product's name, so its own branded searches aren't used as seeds.
 */
export async function searchDemand(
  projectId: string,
  seeds: string[],
  brand = "",
): Promise<SearchDemand[]> {
  const gsc = (await googleQueries(projectId)) ?? [];
  const own = brand.toLowerCase().replace(/\s+/g, "");
  const nonBrand = gsc
    .filter((q) => q.query.length <= 60 && !/[":]/.test(q.query))
    .filter((q) => !own || !q.query.toLowerCase().replace(/\s+/g, "").includes(own))
    .sort((a, b) => b.impressions - a.impressions)
    .slice(0, 4)
    .map((q) => q.query);
  const base = [...new Set([...nonBrand, ...seeds].map(short).filter((s) => s.length > 3))].slice(
    0,
    10,
  );
  const phrases = base.flatMap((s) => [s, `best ${s}`, `${s} for`, `${s} vs`]);
  const count = new Map<string, number>();
  for (const q of phrases) {
    for (const s of await suggest(q)) {
      const k = s.toLowerCase().trim();
      count.set(k, (count.get(k) ?? 0) + 1);
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  const suggested: SearchDemand[] = [...count.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 40)
    .map(([query, hits]) => ({ query, source: "suggest", hits }));

  const google: SearchDemand[] = gsc
    .filter((q) => q.impressions > 0 && humanQuery(q.query))
    .sort((a, b) => b.impressions - a.impressions)
    .slice(0, 40)
    .map((q) => ({
      query: q.query,
      source: "google",
      impressions: q.impressions,
      clicks: q.clicks,
      position: Math.round(q.position * 10) / 10,
    }));
  return [...google, ...suggested];
}

/** Searches you already appear for, low on the page: one good article away from visits. */
export const strikingDistance = (d: SearchDemand) =>
  d.source === "google" && (d.position ?? 0) >= 8 && (d.position ?? 99) <= 30;

/** Searches with operators (site:, -site:, inurl:) come from bots and scrapers, not buyers. */
export const humanQuery = (q: string) =>
  q.length <= 80 && !/(^|\s)-?(site|inurl|intitle|intext):/i.test(q);

/**
 * What people type into YouTube's search box around the topic (YouTube autocomplete).
 * A suggestion that comes up from several starting phrases is a common search.
 */
export async function youtubeDemand(seeds: string[], brand: string): Promise<SearchDemand[]> {
  const b = brand.toLowerCase();
  // YouTube suggests little for long phrases: try each seed's last 3 and last 2 words too.
  const variants = seeds.flatMap((seed) => {
    const w = short(seed).split(" ").filter(Boolean);
    return [w.join(" "), w.slice(-3).join(" "), w.slice(-2).join(" ")];
  });
  const starts = [...new Set(variants.filter((s) => s.length > 2))].slice(0, 14);
  const hits = new Map<string, number>();
  await Promise.all(
    starts.map(async (s) => {
      try {
        const r = await fetch(
          `https://suggestqueries.google.com/complete/search?client=firefox&ds=yt&hl=en&q=${encodeURIComponent(s)}`,
          { headers: { "user-agent": UA }, signal: AbortSignal.timeout(8000) },
        );
        const j = r.ok ? ((await r.json()) as unknown) : null;
        const list = Array.isArray(j) && Array.isArray(j[1]) ? (j[1] as string[]) : [];
        for (const q of list.slice(0, 10)) {
          const k = q.toLowerCase().trim();
          if (k && !k.includes(b)) hits.set(k, (hits.get(k) ?? 0) + 1);
        }
      } catch {
        // autocomplete is best effort
      }
    }),
  );
  return [...hits]
    .sort((a, b2) => b2[1] - a[1])
    .slice(0, 25)
    .map(([query, n]) => ({ query, source: "suggest" as const, hits: n }));
}
