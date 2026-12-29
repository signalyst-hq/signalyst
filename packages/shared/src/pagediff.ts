/**
 * Text-only page diffs for competitor watch. No screenshots or pixels: the page's
 * readable text, with boilerplate stripped and churn (dates, counters, cookie
 * banners, footers) ignored, so only real copy changes count.
 */

export type WatchScope = "pricing" | "product" | "positioning" | "changelog" | "careers";

export const SCOPES: { id: WatchScope; label: string; paths: string[] }[] = [
  { id: "pricing", label: "Pricing", paths: ["/pricing", "/plans", "/price"] },
  { id: "product", label: "Product & features", paths: ["/features", "/product", "/how-it-works"] },
  { id: "positioning", label: "Positioning (home page)", paths: ["/"] },
  {
    id: "changelog",
    label: "Changelog",
    paths: ["/changelog", "/releases", "/whats-new", "/updates"],
  },
  { id: "careers", label: "Careers", paths: ["/careers", "/jobs"] },
];

const DROP_BLOCKS =
  /<(script|style|noscript|svg|template|iframe|head|nav|footer|form)\b[\s\S]*?<\/\1>/gi;
/** Elements whose id or class says cookie banner, consent, newsletter popup, chat widget… */
const NOISE_ATTR =
  /<(div|section|aside|dialog|header)\b[^>]*(?:id|class)\s*=\s*["'][^"']*(cookie|consent|gdpr|banner|popup|modal|newsletter|intercom|crisp|drift|chat-widget|announcement)[^"']*["'][^>]*>[\s\S]*?<\/\1>/gi;

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

/** Readable text of a page, one block per line. */
export function pageText(html: string): string[] {
  const body = html
    .replace(DROP_BLOCKS, " ")
    .replace(NOISE_ATTR, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/tr|\/section|\/article)\b[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e: string) => {
      if (e[0] === "#") {
        const n =
          e[1]?.toLowerCase() === "x" ? Number.parseInt(e.slice(2), 16) : Number(e.slice(1));
        return Number.isFinite(n) ? String.fromCodePoint(n) : m;
      }
      return ENTITIES[e.toLowerCase()] ?? m;
    });
  return body
    .split("\n")
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter((l) => l.length > 0);
}

const MONTHS = "jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec";
const CHURN: RegExp[] = [
  /©|\(c\)\s*\d{4}|copyright|all rights reserved/i,
  /\b(cookie|cookies|consent|privacy preferences|accept all|we use cookies)\b/i,
  /\b\d+\s*(seconds?|minutes?|mins?|hours?|hrs?|days?|weeks?)\s+ago\b/i,
  /^(updated|last updated|posted|published)\b/i,
  new RegExp(`^(${MONTHS})[a-z]*\\.?\\s+\\d{1,2},?\\s+\\d{4}$`, "i"),
  /^\d{4}-\d{2}-\d{2}$/,
  /^(sign in|log in|login|sign up|get started|book a demo|contact|menu|skip to content)$/i,
];

/** Lines that change on every visit or say nothing about the business. */
export function isChurn(line: string): boolean {
  if (line.length < 4) return true;
  if (!/[a-z]{3}/i.test(line)) return true; // numbers or symbols only
  return CHURN.some((re) => re.test(line));
}

/** Compare two snapshots line by line; churn is counted, not reported. */
export function diffText(
  before: string[],
  after: string[],
): { added: string[]; removed: string[]; noise: number } {
  const norm = (l: string) =>
    l
      .toLowerCase()
      .replace(/\d{4}-\d{2}-\d{2}/g, "")
      .trim();
  const a = new Set(before.map(norm));
  const b = new Set(after.map(norm));
  let noise = 0;
  const added: string[] = [];
  const removed: string[] = [];
  for (const l of after)
    if (!a.has(norm(l))) {
      if (isChurn(l)) noise++;
      else added.push(l);
    }
  for (const l of before)
    if (!b.has(norm(l))) {
      if (isChurn(l)) noise++;
      else removed.push(l);
    }
  return { added: [...new Set(added)], removed: [...new Set(removed)], noise };
}
