/**
 * SEO opportunities from Search Console numbers. Plain rules, no AI:
 * - low click-through: shown a lot, clicked little for where it ranks
 * - almost page 1: average position 8 to 20 with real impressions
 * - losing clicks: clicks or impressions fell against the period before
 */

export interface GscRow {
  key: string;
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
}

export type SeoKind = "ctr" | "striking" | "declining";

export interface SeoOpportunity {
  kind: SeoKind;
  dimension: "query" | "page";
  key: string;
  title: string;
  /** The numbers behind it, in one line. */
  why: string;
  /** What to do. */
  action: string;
  /** Bigger first. */
  score: number;
}

/** Typical CTR for an average position on Google (rough, organic results). */
export function expectedCtr(position: number): number {
  const table = [0.28, 0.15, 0.1, 0.07, 0.05, 0.04, 0.03, 0.025, 0.02, 0.018];
  if (position <= 1) return table[0] as number;
  if (position <= 10) return table[Math.round(position) - 1] as number;
  if (position <= 20) return 0.01;
  return 0.005;
}

const pct = (x: number) => `${(x * 100).toFixed(x < 0.01 ? 1 : 0)}%`;
const short = (k: string) => k.replace(/^https?:\/\/(www\.)?/, "").slice(0, 80);

export function seoOpportunities(
  now: { query: GscRow[]; page: GscRow[] },
  before: { query: GscRow[]; page: GscRow[] },
  limit = 30,
): SeoOpportunity[] {
  const out: SeoOpportunity[] = [];
  for (const dimension of ["query", "page"] as const) {
    const what = (k: string) => (dimension === "query" ? `"${k}"` : short(k));
    const prev = new Map(before[dimension].map((r) => [r.key, r]));
    for (const r of now[dimension]) {
      // Low click-through for its position.
      const exp = expectedCtr(r.position);
      if (r.impressions >= 100 && r.position <= 10 && r.ctr < exp * 0.5)
        out.push({
          kind: "ctr",
          dimension,
          key: r.key,
          title: `Rewrite the title and description for ${what(r.key)}`,
          why: `${r.impressions.toLocaleString()} impressions, ${pct(r.ctr)} clicked at position ${r.position} (about ${pct(exp)} is usual)`,
          action:
            dimension === "query"
              ? `Put "${r.key}" near the start of the page title, and write a meta description that answers it and gives a reason to click.`
              : "Make the title say what the page gives in plain words, and write a meta description that matches what people searched for.",
          score: r.impressions * (exp - r.ctr),
        });
      // Almost on page 1.
      if (r.position > 8 && r.position <= 20 && r.impressions >= 30)
        out.push({
          kind: "striking",
          dimension,
          key: r.key,
          title: `Push ${what(r.key)} onto page 1`,
          why: `Average position ${r.position}, ${r.impressions.toLocaleString()} impressions, ${r.clicks} clicks`,
          action:
            dimension === "query"
              ? `Add a section that answers "${r.key}" directly on the page that ranks, and link to it from 2 or 3 of your other pages.`
              : "Expand the page with what people search for, add internal links to it from related pages, and refresh its date.",
          score: r.impressions / r.position,
        });
      // Losing clicks.
      const p = prev.get(r.key);
      if (p && p.clicks >= 5 && r.clicks <= p.clicks * 0.7)
        out.push({
          kind: "declining",
          dimension,
          key: r.key,
          title: `Win back clicks for ${what(r.key)}`,
          why: `${p.clicks} → ${r.clicks} clicks, position ${p.position} → ${r.position}`,
          action:
            r.position > p.position + 1
              ? "It slipped in the ranking: refresh the content, check what now ranks above you, and fix anything outdated."
              : "Fewer people click though it ranks the same: rewrite the title and description, or the demand dropped.",
          score: (p.clicks - r.clicks) * 10,
        });
    }
    // Gone entirely: had clicks before, nothing now.
    const seen = new Set(now[dimension].map((r) => r.key));
    for (const p of before[dimension])
      if (!seen.has(p.key) && p.clicks >= 5)
        out.push({
          kind: "declining",
          dimension,
          key: p.key,
          title: `Win back clicks for ${what(p.key)}`,
          why: `${p.clicks} clicks the period before, none now`,
          action: "Check the page still exists and is indexed (URL Inspection), then refresh it.",
          score: p.clicks * 12,
        });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, limit);
}
