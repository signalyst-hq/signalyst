import "server-only";
import { listCompetitors } from "@signalyst/db";
import { aiStatus, askAi, parseJson } from "@/lib/ai/engine";
import {
  type JobState,
  jobState,
  type ProductProfile,
  runJob,
  type Visibility,
} from "@/lib/ai/jobs";
import type { MentionProof } from "@/lib/ai/mentions";
import { db } from "@/lib/server";
import { checkLink, pool } from "@/lib/web-checks";

/**
 * Where to help: open conversations where someone is asking for what the product
 * does (Reddit, forums, Stack Exchange, Hacker News, Quora, blog comments), so the
 * founder can answer them, and posts worth writing because people keep asking.
 * Free APIs first (Hacker News, Stack Exchange), then one AI web search. Links
 * found by search are opened to check they exist. Nothing is posted for you.
 */

export type ThreadKind = "question" | "alternative" | "complaint" | "discussion" | "comments";

export interface Thread {
  site: string;
  url: string;
  title: string;
  /** What the person wants, in one line. */
  ask: string;
  /** Why the product is a real answer. */
  fit: string;
  /** How to reply so it helps first. */
  angle: string;
  kind: ThreadKind;
  date: string | null;
  replies: number | null;
  proof: MentionProof;
}

export interface PostIdea {
  title: string;
  /** The question or search it answers. */
  answers: string;
  /** Proof people want it: threads, searches, gaps. */
  why: string;
  outline: string[];
  shareIn: string[];
  kind: "blog" | "guide" | "comparison" | "answer";
}

export interface Community {
  checkedAt: string;
  summary: string;
  threads: Thread[];
  posts: PostIdea[];
}

type P = { id: string; workspaceId: string; name: string; url: string | null; currency: string };
type Raw = Omit<Thread, "ask" | "fit" | "angle" | "kind">;

const UA = "SignalystBot/0.1 (+https://github.com/signalyst-hq/signalyst)";
const NO_FETCH =
  /(^|\.)(x\.com|twitter\.com|reddit\.com|linkedin\.com|facebook\.com|quora\.com|instagram\.com|discord\.com)$/;

const host = (u: string) => {
  try {
    return new URL(u).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
};
const clip = (s: string, n: number) => s.replace(/\s+/g, " ").trim().slice(0, n);
const decodeEntities = (s: string) =>
  s
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");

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

/** Recent Hacker News stories and Ask HNs on the product's topics. */
async function hackerNews(queries: string[]): Promise<Raw[]> {
  const since = Math.floor(Date.now() / 1000) - 30 * 86400;
  const out: Raw[] = [];
  for (const q of queries.slice(0, 3)) {
    const r = await json<{
      hits: {
        objectID: string;
        title?: string;
        created_at: string;
        num_comments?: number;
      }[];
    }>(
      `https://hn.algolia.com/api/v1/search?query=${encodeURIComponent(q)}&tags=(story,ask_hn)&numericFilters=created_at_i>${since}&hitsPerPage=8`,
    );
    for (const h of r?.hits ?? [])
      if (h.title)
        out.push({
          site: "Hacker News",
          url: `https://news.ycombinator.com/item?id=${h.objectID}`,
          title: clip(h.title, 140),
          date: h.created_at.slice(0, 10),
          replies: h.num_comments ?? null,
          proof: "api",
        });
  }
  return out;
}

/** Open Stack Exchange questions, mostly "what software should I use" ones. */
async function stackExchange(queries: string[], sites: string[]): Promise<Raw[]> {
  const since = Math.floor(Date.now() / 1000) - 365 * 86400;
  const out: Raw[] = [];
  for (const site of sites)
    for (const q of queries.slice(0, 2)) {
      const r = await json<{
        items?: {
          title: string;
          link: string;
          creation_date: number;
          answer_count: number;
          is_answered: boolean;
        }[];
      }>(
        `https://api.stackexchange.com/2.3/search/advanced?order=desc&sort=relevance&q=${encodeURIComponent(q)}&site=${site}&closed=False&fromdate=${since}&pagesize=5`,
      );
      for (const i of r?.items ?? [])
        out.push({
          site: site === "softwarerecs" ? "Software Recommendations" : `Stack Exchange (${site})`,
          url: i.link,
          title: clip(decodeEntities(i.title), 140),
          date: new Date(i.creation_date * 1000).toISOString().slice(0, 10),
          replies: i.answer_count,
          proof: "api",
        });
    }
  return out;
}

const SYSTEM = `You help a founder find places on the web where they can genuinely help people with their product, and posts worth writing. Use live web search. Never report a page you did not see.

1. threads: search for open conversations from the last 6 months where someone asks for what this product does, asks for an alternative to a competitor, or complains about a problem the product solves. Look on Reddit (the subreddits where these buyers are), Quora, Stack Exchange, Indie Hackers, Product Hunt discussions, GitHub discussions, niche forums, and blog posts or articles with open comment sections. Up to 12, the best fit first. Skip the product's own site and threads that already recommend the product.
   Each: {site, url, title (max 120), ask (what they want, max 140), fit (why this product is a real answer, max 120), angle (how to reply so it helps first: what to answer, when to mention the product, say you made it; max 180), kind (question|alternative|complaint|discussion|comments), date (YYYY-MM-DD or null), replies (number or null)}.
2. labels: you also get threads found through APIs, by index. For each: {i, fit (true only if the product genuinely answers it), ask, why (max 120), angle (max 180), kind}.
3. posts: 4-6 posts worth writing (blog posts, guides, comparisons, or one long answer to reuse), each answering something people keep asking or searching for. Each: {title (max 90), answers (the question or search, max 120), why (the proof people want it: a thread, a search, a competitor that ranks for it; max 160), outline (3-4 points, max 80 each), shareIn (2-4 places to share it), kind (blog|guide|comparison|answer)}.
4. summary: 2 sentences: where the conversations about this problem happen, then the one place to start this week.
Plain words. Reply with JSON only: {summary, threads, labels, posts}.`;

export async function startCommunity(p: P) {
  if (!p.url || !(await aiStatus(p.workspaceId)).ready) return;
  await runJob<Community>(p, "community", async () => {
    const [prof, vis, rivals] = await Promise.all([
      jobState<ProductProfile>(p, "product_profile"),
      jobState<Visibility>(p, "visibility"),
      listCompetitors(db(), p.id),
    ]);
    const pr = prof?.items?.[0];
    const v = vis?.items?.[0];
    const topics = [
      ...(pr?.searches ?? []),
      ...(pr?.category ? [pr.category] : []),
      ...rivals.slice(0, 2).map((r) => `${r.name} alternative`),
    ];
    const mac = /\b(mac|macos|ios|iphone|apple)\b/i.test(
      `${pr?.category ?? ""} ${pr?.whatItDoes ?? ""}`,
    );
    const [hn, se] = await Promise.all([
      hackerNews(topics),
      stackExchange(topics, mac ? ["softwarerecs", "apple"] : ["softwarerecs", "superuser"]),
    ]);
    const seenUrl = new Set<string>();
    const found = [...hn, ...se].filter((t) => !seenUrl.has(t.url) && seenUrl.add(t.url));

    const text = await askAi(p.workspaceId, {
      system: SYSTEM,
      web: true,
      timeoutMs: 600_000,
      prompt: `Product: ${p.name} (${p.url})
${pr ? `What it does: ${pr.whatItDoes}\nCategory: ${pr.category}\nFor: ${pr.customers.map((c) => `${c.who} (pain: ${c.pain}; found in: ${c.whereTheyAre})`).join("; ")}\nJobs: ${pr.jobs.join(", ")}\nBuyer searches: ${pr.searches.join(", ")}` : ""}
Competitors: ${rivals.map((r) => `${r.name} (${r.domain})`).join(", ") || "none known"}
${
  v?.keywords?.length
    ? `Searches the site already shows up for in Google: ${v.keywords
        .slice(0, 12)
        .map((k) => k.query)
        .join(", ")}`
    : ""
}
${
  v?.gaps?.length
    ? `Lists that name competitors but not the product: ${v.gaps
        .slice(0, 6)
        .map((g) => g.source)
        .join("; ")}`
    : ""
}

Threads found through APIs:
${found.map((t, i) => `[${i}] ${t.site} ${t.date ?? ""} (${t.replies ?? "?"} replies): ${t.title}`).join("\n") || "(none)"}

Search the web now and reply with JSON only.`,
    });
    const out = parseJson<{
      summary?: string;
      threads?: Omit<Thread, "proof">[];
      labels?: {
        i: number;
        fit?: boolean;
        ask?: string;
        why?: string;
        angle?: string;
        kind?: ThreadKind;
      }[];
      posts?: PostIdea[];
    }>(text);

    const labelled: Thread[] = [];
    for (const [i, t] of found.entries()) {
      const l = out.labels?.find((x) => x.i === i);
      if (!l?.fit) continue;
      labelled.push({
        ...t,
        ask: clip(l.ask ?? t.title, 160),
        fit: clip(l.why ?? "", 140),
        angle: clip(l.angle ?? "", 200),
        kind: l.kind ?? "question",
      });
    }
    const own = host(p.url ?? "");
    const fromSearch = (out.threads ?? []).filter(
      (t) => t?.url?.startsWith("http") && !seenUrl.has(t.url) && host(t.url) !== own,
    );
    const checked = await pool(fromSearch, 4, async (t): Promise<Thread | null> => {
      const base = {
        ...t,
        site: clip(t.site || host(t.url), 40),
        title: clip(t.title ?? "", 140),
        replies: typeof t.replies === "number" ? t.replies : null,
      };
      if (NO_FETCH.test(host(t.url))) return { ...base, proof: "search" };
      const words = (t.title ?? "")
        .split(/\W+/)
        .filter((w) => w.length >= 5)
        .slice(0, 6);
      const c = await checkLink(t.url, words);
      if (c === "verified") return { ...base, proof: "verified" };
      return c === "blocked" ? { ...base, proof: "search" } : null;
    });
    const threads = [...labelled, ...checked.filter((t): t is Thread => t !== null)]
      .filter((t, i, a) => a.findIndex((x) => x.url === t.url) === i)
      .sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""))
      .slice(0, 20);

    return [
      {
        checkedAt: new Date().toISOString(),
        summary: out.summary ?? "",
        threads,
        posts: (out.posts ?? [])
          .filter((x) => x?.title)
          .slice(0, 6)
          .map((x) => ({
            ...x,
            outline: (x.outline ?? []).slice(0, 4),
            shareIn: (x.shareIn ?? []).slice(0, 4),
            kind: x.kind ?? "blog",
          })),
      },
    ];
  });
}

export function communityState(p: { id: string; workspaceId: string }) {
  return jobState<Community>(p, "community") as Promise<JobState<Community> | null>;
}

/** The to-do key and wording for a thread or a post idea, shared by every page. */
export const threadTodo = (t: Thread) => ({
  title: `Reply on ${t.site}: ${t.title}`,
  hint: `Someone asks: ${t.ask}. Why you fit: ${t.fit} How to help: ${t.angle} Thread: ${t.url}. Answer the question first, say you made the product, and follow the community's rules on self-promotion.`,
});
export const postTodo = (x: PostIdea) => ({
  title: `Write: ${x.title}`,
  hint: `A ${x.kind} that answers "${x.answers}". Why: ${x.why} Outline: ${x.outline.join("; ")}. Share in: ${x.shareIn.join(", ")}.`,
});
