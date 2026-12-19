import "server-only";
import { listCompetitors } from "@signalyst/db";
import { aiStatus, askAi, parseJson } from "@/lib/ai/engine";
import { type JobState, jobState, runJob } from "@/lib/ai/jobs";
import { appStore } from "@/lib/rival-facts";
import { db } from "@/lib/server";
import { checkLink, pool } from "@/lib/web-checks";

/**
 * Mentions: what people say about the product, and what it is rated, across the
 * web. Free public APIs first (Hacker News, Bluesky, App Store reviews), then one
 * AI web search for X, Reddit, blogs, YouTube and review sites. Every link the AI
 * finds is opened to confirm it is real, except on sites that refuse bots.
 * No author names are kept.
 */

export type MentionProof = "api" | "verified" | "search";
export type Sentiment = "positive" | "neutral" | "negative";
export type MentionKind = "praise" | "complaint" | "question" | "request" | "mention";

export interface Mention {
  source: string;
  url: string;
  title: string;
  snippet: string;
  date: string | null;
  sentiment: Sentiment;
  kind: MentionKind;
  proof: MentionProof;
}

export interface ReviewSite {
  site: string;
  rating: number | null;
  count: number | null;
  url: string;
  proof: MentionProof;
}

export interface Mentions {
  checkedAt: string;
  summary: string;
  mood: { positive: number; neutral: number; negative: number };
  mentions: Mention[];
  reviews: ReviewSite[];
  praise: string[];
  complaints: string[];
  requests: string[];
  actions: { text: string; why: string }[];
}

type P = { id: string; workspaceId: string; name: string; url: string | null; currency: string };

const UA = "SignalystBot/0.1 (+https://github.com/signalyst-hq/signalyst)";
/** Sites that block bots: links there are kept as search results, not opened. */
const NO_FETCH =
  /(^|\.)(x\.com|twitter\.com|reddit\.com|linkedin\.com|facebook\.com|instagram\.com|tiktok\.com|g2\.com|capterra\.com|trustpilot\.com)$/;

const bareHost = (u: string) => {
  try {
    return new URL(u).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
};

async function json<T>(url: string): Promise<T | null> {
  try {
    const r = await fetch(url, {
      headers: { "user-agent": UA, accept: "application/json" },
      signal: AbortSignal.timeout(12000),
    });
    return r.ok ? ((await r.json()) as T) : null;
  } catch {
    return null;
  }
}

const clip = (s: string, n: number) => s.replace(/\s+/g, " ").trim().slice(0, n);
const strip = (s: string) => s.replace(/<[^>]+>/g, " ").replace(/&[a-z#0-9]+;/gi, " ");

type Raw = Omit<Mention, "sentiment" | "kind">;

/** Hacker News stories and comments that name the product (Algolia API). */
async function hackerNews(name: string, domain: string): Promise<Raw[]> {
  const q = encodeURIComponent(`"${name}"`);
  const r = await json<{
    hits: {
      objectID: string;
      title?: string;
      story_title?: string;
      comment_text?: string;
      url?: string;
      created_at: string;
    }[];
  }>(`https://hn.algolia.com/api/v1/search_by_date?query=${q}&tags=(story,comment)&hitsPerPage=30`);
  const re = new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
  return (r?.hits ?? [])
    .filter(
      (h) => re.test(`${h.title ?? ""} ${h.comment_text ?? ""}`) || (h.url ?? "").includes(domain),
    )
    .slice(0, 15)
    .map((h) => ({
      source: "Hacker News",
      url: `https://news.ycombinator.com/item?id=${h.objectID}`,
      title: clip(h.title ?? h.story_title ?? "Comment", 140),
      snippet: clip(strip(h.comment_text ?? h.title ?? ""), 280),
      date: h.created_at.slice(0, 10),
      proof: "api" as const,
    }));
}

/** Public Bluesky posts that name the product. */
async function bluesky(name: string, domain: string): Promise<Raw[]> {
  const out: Raw[] = [];
  for (const q of [domain, `"${name}"`]) {
    const r = await json<{
      posts: {
        uri: string;
        author: { handle: string };
        record: { text?: string; createdAt?: string };
      }[];
    }>(
      `https://api.bsky.app/xrpc/app.bsky.feed.searchPosts?q=${encodeURIComponent(q)}&limit=15&sort=latest`,
    );
    for (const p of r?.posts ?? []) {
      const id = p.uri.split("/").pop();
      const text = p.record.text ?? "";
      if (!text.toLowerCase().includes(name.toLowerCase()) && !text.includes(domain)) continue;
      out.push({
        source: "Bluesky",
        url: `https://bsky.app/profile/${p.author.handle}/post/${id}`,
        title: clip(text, 100),
        snippet: clip(text, 280),
        date: p.record.createdAt?.slice(0, 10) ?? null,
        proof: "api",
      });
    }
  }
  return out;
}

/** Recent App Store reviews of the product's own app (Apple's public RSS feed). */
async function appReviews(name: string, domain: string) {
  const apps = await appStore([], name, domain);
  const reviews: Raw[] = [];
  const sites: ReviewSite[] = [];
  for (const a of apps.slice(0, 2)) {
    sites.push({ site: a.store, rating: a.rating, count: a.ratings, url: a.url, proof: "api" });
    const id = /id(\d+)/.exec(a.url)?.[1];
    if (!id) continue;
    const r = await json<{
      feed?: {
        entry?: {
          title?: { label: string };
          content?: { label: string };
          "im:rating"?: { label: string };
          updated?: { label: string };
        }[];
      };
    }>(`https://itunes.apple.com/us/rss/customerreviews/id=${id}/sortBy=mostRecent/json`);
    for (const e of (r?.feed?.entry ?? []).slice(0, 10))
      reviews.push({
        source: `${a.store} review (${e["im:rating"]?.label ?? "?"}★)`,
        url: a.url,
        title: clip(e.title?.label ?? "Review", 120),
        snippet: clip(e.content?.label ?? "", 280),
        date: e.updated?.label.slice(0, 10) ?? null,
        proof: "api",
      });
  }
  return { reviews, sites };
}

const SYSTEM = `You track what people say about a startup's product on the open web, using live web search. Never report a result you did not see.

Do this:
1. Search for recent mentions (last 12 months) of the product by name and domain on X/Twitter, Reddit, LinkedIn posts, YouTube, blogs, newsletters, forums, Product Hunt and launch sites. Up to 15, newest first. Skip the product's own site.
2. Search review sites (G2, Capterra, Product Hunt reviews, Trustpilot, Chrome Web Store, Google Play, AlternativeTo) for the product's own rating and review count. Only report sites where you saw a listing.
3. You also get mentions found through APIs. Read all of them together.

Then classify and summarise:
- For each mention you found: {source (site name), url, title (max 100 chars), snippet (what was said, max 240 chars, no author names), date (YYYY-MM-DD or null), sentiment (positive|neutral|negative), kind (praise|complaint|question|request|mention)}.
- labels: for each API mention given (by its index), {i, relevant, sentiment, kind}. relevant is false when the post is not about this product (the same word used for something else, a typo, another company with a similar name).
- reviews: [{site, rating (0-5 or null), count (or null), url}].
- praise, complaints, requests: up to 4 short themes each (max 90 chars), from everything above.
- summary: 2 sentences: how people talk about the product overall, then the single most important thing to act on.
- actions: up to 4 {text (max 100 chars), why (max 140 chars)}: replies to write, complaints to fix, review sites to get listed on, requests worth building.
Plain words. Reply with JSON only: {summary, mentions, labels, reviews, praise, complaints, requests, actions}.`;

export async function startMentions(p: P) {
  if (!p.url || !(await aiStatus(p.workspaceId)).ready) return;
  await runJob<Mentions>(p, "mentions", async () => {
    const domain = bareHost(p.url ?? "");
    const [hn, bsky, apps, rivals] = await Promise.all([
      hackerNews(p.name, domain),
      bluesky(p.name, domain),
      appReviews(p.name, domain),
      listCompetitors(db(), p.id),
    ]);
    const found: Raw[] = [...hn, ...bsky, ...apps.reviews];
    const text = await askAi(p.workspaceId, {
      system: SYSTEM,
      web: true,
      timeoutMs: 600_000,
      prompt: `Product: ${p.name} (${p.url})
Competitors (do not count their mentions): ${rivals.map((r) => `${r.name} (${r.domain})`).join(", ") || "none"}

Mentions already found through APIs:
${found.map((m, i) => `[${i}] ${m.source} ${m.date ?? ""}: ${m.title} :: ${m.snippet}`).join("\n") || "(none)"}

Search the web now and reply with JSON only.`,
    });
    const out = parseJson<{
      summary: string;
      mentions?: Omit<Mention, "proof">[];
      labels?: { i: number; relevant?: boolean; sentiment: Sentiment; kind: MentionKind }[];
      reviews?: Omit<ReviewSite, "proof">[];
      praise?: string[];
      complaints?: string[];
      requests?: string[];
      actions?: { text: string; why: string }[];
    }>(text);

    const labelled: Mention[] = [];
    for (const [i, m] of found.entries()) {
      const l = out.labels?.find((x) => x.i === i);
      if (l?.relevant === false || labelled.some((x) => x.url === m.url && x.title === m.title))
        continue;
      labelled.push({ ...m, sentiment: l?.sentiment ?? "neutral", kind: l?.kind ?? "mention" });
    }
    const seen = new Set(labelled.map((m) => m.url));
    const own = bareHost(p.url ?? "");
    const fromSearch = (out.mentions ?? []).filter(
      (m) => m?.url?.startsWith("http") && !seen.has(m.url) && bareHost(m.url) !== own,
    );
    const needles = [p.name, domain];
    const checked = await pool(fromSearch, 4, async (m): Promise<Mention | null> => {
      if (NO_FETCH.test(bareHost(m.url))) return { ...m, proof: "search" };
      const c = await checkLink(m.url, needles);
      if (c === "verified") return { ...m, proof: "verified" };
      return c === "blocked" ? { ...m, proof: "search" } : null;
    });
    const mentions = [...labelled, ...checked.filter((m): m is Mention => m !== null)]
      .sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""))
      .slice(0, 40);

    const reviews: ReviewSite[] = [
      ...apps.sites,
      ...(out.reviews ?? [])
        .filter((r) => r?.url?.startsWith("http") && !/app store/i.test(r.site))
        .map((r) => ({ ...r, proof: "search" as const })),
    ];
    const mood = { positive: 0, neutral: 0, negative: 0 };
    for (const m of mentions) mood[m.sentiment] += 1;
    return [
      {
        checkedAt: new Date().toISOString(),
        summary: out.summary ?? "",
        mood,
        mentions,
        reviews,
        praise: (out.praise ?? []).slice(0, 4),
        complaints: (out.complaints ?? []).slice(0, 4),
        requests: (out.requests ?? []).slice(0, 4),
        actions: (out.actions ?? []).slice(0, 4),
      },
    ];
  });
}

export function mentionsState(p: { id: string; workspaceId: string }) {
  return jobState<Mentions>(p, "mentions") as Promise<JobState<Mentions> | null>;
}
