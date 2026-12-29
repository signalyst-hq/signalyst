import "server-only";
import { getProject, listCompetitors } from "@signalyst/db";
import { aiStatus, askAi, parseJson } from "@/lib/ai/engine";
import {
  type JobState,
  jobState,
  type ProductProfile,
  runJob,
  type Visibility,
} from "@/lib/ai/jobs";
import type { MentionProof } from "@/lib/ai/mentions";
import { projectStatus, statusBlock } from "@/lib/ai/stage";
import {
  type SearchDemand,
  searchDemand,
  strikingDistance,
  youtubeDemand,
} from "@/lib/search-demand";
import { db } from "@/lib/server";
import { siteScan } from "@/lib/site-scan";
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
  /** A suggested honest reply, ready to adapt. */
  reply?: string;
  /** Best time to reply, in the project's time zone. */
  when?: string;
  kind: ThreadKind;
  date: string | null;
  replies: number | null;
  proof: MentionProof;
}

export interface PostIdea {
  title: string;
  /** The search it targets, word for word from the demand list. */
  keyword?: string;
  /** Short proofs people want it: "Google: 202 views a month, position 18". */
  evidence?: string[];
  demand?: "high" | "medium" | "low";
  /** An existing page of yours to improve instead of writing a new one. */
  update?: string;
  /** The question or search it answers. */
  answers: string;
  /** Proof people want it: threads, searches, gaps. */
  why: string;
  outline: string[];
  shareIn: string[];
  kind: "blog" | "guide" | "comparison" | "answer";
}

/** A subreddit worth being part of, with the rules that decide what you may post. */
export interface Subreddit {
  name: string;
  why: string;
  /** "1.2M members", as the search showed it. */
  size?: string;
  selfPromo: "allowed" | "limited" | "banned";
  /** The posting rules that matter: self-promo ratio, flair, weekly threads. */
  rules: string;
  /** Account age / karma needed before posts show up, if the sub says. */
  minKarma?: string;
}

/** A Reddit post written as an honest story, not an ad. */
export interface RedditPost {
  subreddit: string;
  title: string;
  /** The post text, first person, ready to paste. */
  body: string;
  flair?: string;
  /** Best time to post in the project's time zone, with a one-line reason. */
  when: string;
}

export interface RedditPlan {
  subreddits: Subreddit[];
  posts: RedditPost[];
  /** How to build karma first when the account is new. */
  karma: string;
  timezone: string;
}

/** A post for one platform: dev.to, Show HN, Indie Hackers, X, LinkedIn, Product Hunt… */
export interface ChannelPost {
  platform: string;
  title: string;
  /** The story or point of view that makes it worth reading there. */
  angle: string;
  outline: string[];
  /** The platform's rules and norms that matter (self-promo, format, timing). */
  rules: string;
  when: string;
  why: string;
  effort?: Effort;
  /** The same idea on other platforms, each with its own tweak. */
  alsoOn?: { platform: string; tweak: string }[];
}

export type Effort = "quick" | "medium" | "big";

/** A video or social post idea: YouTube, Shorts, Instagram Reels, TikTok, Pinterest… */
export interface MediaIdea {
  platform: string;
  format: string;
  title: string;
  /** The first 3 seconds / first line. */
  hook: string;
  outline: string[];
  caption?: string;
  hashtags?: string[];
  /** Searches it targets (YouTube autocomplete, word for word). */
  keywords?: string[];
  why: string;
  when: string;
  effort?: Effort;
  alsoOn?: { platform: string; tweak: string }[];
}

/** A place to earn a link: awesome list, directory, guest post, podcast, roundup. */
export interface LinkTarget {
  type:
    | "awesome-list"
    | "directory"
    | "guest-post"
    | "podcast"
    | "roundup"
    | "newsletter"
    | "other";
  name: string;
  url: string;
  why: string;
  /** How to apply: PR, form, email pitch. */
  how: string;
  effort: "low" | "medium" | "high";
  proof: MentionProof;
}

/** Someone or somewhere to reach out to, with a ready-to-send draft. */
export interface ReachItem {
  group: "launch" | "list" | "community" | "people";
  name: string;
  /** "Newsletter writer", "Podcast host", "Launch site", "Subreddit"… */
  kind: string;
  url: string;
  why: string;
  /** The post or message to send, ready to adapt. */
  draft: string;
  when?: string;
  effort?: Effort;
}

export interface Community {
  checkedAt: string;
  summary: string;
  threads: Thread[];
  posts: PostIdea[];
  /** Where on Reddit to show up, what to post and when. */
  reddit?: RedditPlan;
  /** Posts for other platforms (dev.to, Show HN, Indie Hackers, X, LinkedIn…). */
  channels?: ChannelPost[];
  /** Video and social ideas (YouTube, Shorts, Reels…). */
  media?: MediaIdea[];
  /** What people search on YouTube around the topic. */
  youtube?: SearchDemand[];
  /** Places to earn links beyond directory listings. */
  links?: LinkTarget[];
  /** Launch sites, lists, communities and people to contact, with drafts. */
  reach?: ReachItem[];
  /** The time zone the "when" times are in. */
  timezone?: string;
  /** The stage the plan was made for. */
  stage?: string;
  /** The searches the post ideas were chosen from. */
  demand?: SearchDemand[];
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
/** Clip to whole sentences, so a note never ends mid-word. */
const sentences = (s: string, n: number) => {
  const t = s.replace(/\s+/g, " ").trim();
  if (t.length <= n) return t;
  const cut = t.slice(0, n);
  const end = cut.lastIndexOf(". ");
  return end > n / 2 ? cut.slice(0, end + 1) : `${cut.replace(/\s+\S*$/, "")}…`;
};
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

1. threads: search for open conversations from the last 6 months where someone asks for what this product does, asks for an alternative to a competitor, or complains about a problem the product solves. Look on Reddit (the subreddits where these buyers are), Hacker News comments (above all Ask HN), Indie Hackers, Quora, Stack Overflow and Stack Exchange, X replies, LinkedIn posts with comments, GitHub Discussions and Issues of related open-source projects, Product Hunt discussions, public Discord or Slack community forums, niche forums, and blog posts with open comment sections. Up to 15, the best fit first, from at least 4 different sites. Skip the product's own site and threads that already recommend the product.
   Each: {site, url, title (max 120), ask (what they want, max 140), fit (why this product is a real answer, max 120), angle (how to reply so it helps first; max 180), reply (a suggested reply, 50-110 words, first person: answer their question first with real help, then mention the product once and say plainly you made it; no marketing words), when (best time to reply in the TIME ZONE given: "Now, the thread is active" for threads under 2 days old, else when that community is busiest), kind (question|alternative|complaint|discussion|comments), date (YYYY-MM-DD or null), replies (number or null)}.
2. labels: you also get threads found through APIs, by index. For each: {i, fit (true only if the product genuinely answers it), ask, why (max 120), angle (max 180), reply (as above), when (as above), kind}.
3. posts: 5-8 posts worth writing, chosen from SEARCH DEMAND below, not from guesses. Every post targets one search from that list (keyword, copied word for word), most promising first:
   - First, Google searches the site already shows up for at position 8-30 with impressions: one strong page on that exact search is the fastest way to get visits. If one of the site's own pages (listed below) already covers it, set update to that page's URL: improve it rather than write a new one.
   - Then autocomplete searches that came up from several starting phrases (higher hits = more common), above all questions ("how to", "best", "vs", "alternative").
   - Back each with the threads where people ask the same thing, when there are any.
   Each: {title (max 90), keyword, evidence (2-3 short proofs, max 70 each, with the numbers: "Google: 202 views/month, position 18", "Autocomplete from 3 phrases", "Asked in the Yogurt Show HN thread"), demand (high|medium|low), update (URL or omit), answers (the question it answers, max 120), why (one sentence, max 160), outline (3-4 points, max 80 each), shareIn (2-4 places to share it, the threads above first), kind (blog|guide|comparison|answer)}.
4. searches: the autocomplete searches from the list that are really about this product's problem, copied word for word. Drop other meanings (food, places), typos of the brand, and other languages.
5. summary: 2 sentences: where the conversations about this problem happen, then the one place to start this week.
Plain words. Reply with JSON only: {summary, threads, labels, posts, searches}.`;

const REDDIT_SYSTEM = `You help a founder show up on Reddit honestly. Use live web search on reddit.com (subreddit pages, their rules and wiki, recent posts) and never name a subreddit you did not see.

1. subreddits: 5-8 subreddits where this product's buyers talk about the problem it solves, the most useful first. Mix big general ones with small focused ones. Each: {name ("r/macapps"), why (who is there and what they ask, max 120), size ("230k members" as shown, or omit), selfPromo (allowed|limited|banned from the sub's rules: limited = only in a weekly thread, or a 10:1 ratio, or with a flair), rules (the posting rules that matter for a founder, max 180: self-promo ratio, required flair, weekly promo thread name, "no links in the first post"), minKarma (account age or karma the sub or its automod needs, if stated; omit if not)}.
2. posts: 3 posts, each for one of those subreddits where self-promo is allowed or limited. Write them as honest first-person stories from the founder, not ads: the problem they had, what they tried, what they built or learned, real details from the product facts given, an open question to the community at the end. Mention the product once, near the end, and say plainly they made it. No marketing words, no emojis, no hashtags. Respect the sub's rules (flair, link rules). Each: {subreddit, title (max 120, a story or a question, never a pitch), body (120-220 words, plain paragraphs separated by blank lines), flair (if the sub needs one), when (the best day and time to post in the TIME ZONE given, from when that sub's audience is most active, e.g. "Tue or Wed, 7:30-9:00 PM IST (US East Coast morning)")}.
3. karma: 2-3 sentences for a new account: comment helpfully for 1-2 weeks in these subs first, which threads to answer, what karma and account age most automods want, and never to ask for upvotes.
Plain words. Reply with JSON only: {subreddits, posts, karma}.`;

async function redditPlan(p: P, facts: string, timezone: string): Promise<RedditPlan | undefined> {
  try {
    const text = await askAi(p.workspaceId, {
      system: REDDIT_SYSTEM,
      web: true,
      timeoutMs: 600_000,
      prompt: `${facts}
TIME ZONE: ${timezone}

Search Reddit now and reply with JSON only.`,
    });
    const out = parseJson<Partial<RedditPlan>>(text);
    const subreddits = (out.subreddits ?? [])
      .filter((x) => /^r\/[A-Za-z0-9_]{2,21}$/.test(x?.name ?? ""))
      .slice(0, 8)
      .map((x) => ({
        ...x,
        why: clip(x.why ?? "", 160),
        rules: clip(x.rules ?? "", 220),
        selfPromo: (["allowed", "limited", "banned"] as const).includes(x.selfPromo)
          ? x.selfPromo
          : "limited",
      }));
    const posts = (out.posts ?? [])
      .filter((x) => x?.title && x.body && /^r\//.test(x.subreddit ?? ""))
      .slice(0, 4)
      .map((x) => ({ ...x, title: clip(x.title, 140), body: x.body.trim().slice(0, 2400) }));
    if (!subreddits.length && !posts.length) return undefined;
    return { subreddits, posts, karma: sentences(out.karma ?? "", 700), timezone };
  } catch (err) {
    console.error("[signalyst] reddit plan", err);
    return undefined;
  }
}

const CHANNELS_SYSTEM = `You plan where a founder should post to get seen and bring organic visits, for THIS product at its CURRENT STATUS. Use live web search to check each platform's current rules and what does well there in this niche. Never invent numbers.

1. channels: 6-9 posts for platforms other than Reddit and the founder's own blog, picked for the stage (a just-launched product: build-in-public stories, dev.to / Hashnode / Medium tutorials, Indie Hackers milestones, a Show HN or Product Hunt or Peerlist Launchpad launch once the product is ready to try, X threads, LinkedIn posts; an established one: case studies, comparisons, launches of big features). Rank them by visits for effort at this stage. Each: {platform (e.g. "dev.to", "Hashnode", "Medium", "Show HN", "Indie Hackers", "Product Hunt", "Peerlist Launchpad", "X thread", "LinkedIn post"), title (max 100), angle (the honest story or point of view, max 160), outline (3-5 points, max 80 each), rules (the platform rules and norms that matter, max 160: "Show HN needs something people can try; no signup wall", "Product Hunt: launch at 12:01 AM PT"), when (best day and time in the TIME ZONE given, with the reason), why (why this fits the current status, max 140), effort (quick = under an hour | medium = half a day | big = a day or more), alsoOn (other platforms the same idea fits, 0-3: [{platform, tweak (how to change it for there, max 120)}])}.
2. media: 5-8 video and social ideas that bring people to the product: YouTube long videos and Shorts first (use the YOUTUBE SEARCHES below: target searches people really type, word for word), then Instagram Reels or posts, and any other channel that brings organic visits for this niche (TikTok, Pinterest, LinkedIn video). Each: {platform ("YouTube", "YouTube Shorts", "Instagram Reel", "Instagram post", …), format (e.g. "8-minute screen-recorded tutorial", "30-second before/after"), title (max 100), hook (the first 3 seconds or first line, max 120), outline (3-5 beats, max 80 each), caption (for social posts, max 220, or omit), hashtags (3-6 for Instagram/TikTok, or omit), keywords (YouTube searches it targets, from the list, or omit), why (why it fits the current status, max 140), when (best day and time in the TIME ZONE given), effort (quick|medium|big), alsoOn (other platforms it fits, 0-3: [{platform, tweak (max 120)}])}.
Plain words. Reply with JSON only: {channels, media}.`;

const LINKS_SYSTEM = `You find places where a founder can earn links and mentions that bring visits and help search ranking, for THIS product at its CURRENT STATUS. Use live web search and only report pages you saw.

links: 8-12 targets that are NOT plain directory listings (those are handled elsewhere): GitHub awesome-lists that fit (add via pull request), roundup and "best tools" articles that list competitors and accept suggestions, newsletters that feature new tools in this niche, podcasts and guest-post spots that take founders at this stage (skip big ones for a just-launched product), broken-link or outdated-list pages worth pitching. Rank by value for effort at this stage. Each: {type (awesome-list|roundup|newsletter|podcast|guest-post|other), name (max 80), url (the exact page), why (why it fits, max 140), how (how to apply: "PR adding a line under ## Note-taking", "email the editor via the contact page", "submit form at …", max 160), effort (low|medium|high)}.
Reply with JSON only: {links}.`;

const REACH_SYSTEM = `You plan outreach for a founder: where to launch, which lists to get into, which communities to join, and which people to contact, for THIS product at its CURRENT STATUS. Use live web search and only name places and people you saw, with the page that proves it. No private emails or phone numbers: link to the public page where they take submissions or contact.

reach: 12-18 items in four groups, picked and ordered for the stage (a just-launched product: small launch sites, awesome lists, communities that welcome new members, niche newsletter writers and small YouTubers or podcasts; skip big press until there is traction):
- launch: Product Hunt, Show HN, Indie Hackers, BetaList, AlternativeTo, SaaSHub, Peerlist and niche launch sites that fit.
- list: GitHub awesome-lists to open a pull request on, AI or MCP tool directories, app or package registries that fit.
- community: specific subreddits, Discord or Slack groups, dev.to / Hashnode / Medium publications, LinkedIn groups or X communities.
- people: newsletter writers, bloggers, YouTubers, podcast hosts, journalists and possible partners who cover this niche.
Each: {group (launch|list|community|people), name (the site, list, community or person, max 80), kind (e.g. "Launch site", "Awesome list", "Subreddit", "Newsletter writer", "Podcast host", max 40), url (the exact public page: submit page, repo, community, or their site or profile), why (why it fits this product now, max 140), draft (the ready-to-send post, PR line or message, 40-120 words, first person, honest, specific to them: mention something real they wrote or cover; say plainly you made the product; no marketing words), when (best time in the TIME ZONE given, or omit), effort (quick|medium|big)}.
Reply with JSON only: {reach}.`;

async function reachPlan(p: P, facts: string, timezone: string, own: string): Promise<ReachItem[]> {
  try {
    const text = await askAi(p.workspaceId, {
      system: REACH_SYSTEM,
      web: true,
      timeoutMs: 600_000,
      prompt: `${facts}
TIME ZONE: ${timezone}

Search the web now and reply with JSON only.`,
    });
    const out = parseJson<{ reach?: ReachItem[] }>(text);
    const GROUPS = ["launch", "list", "community", "people"] as const;
    return (out.reach ?? [])
      .filter(
        (x) =>
          x?.name &&
          x.draft &&
          x.url?.startsWith("http") &&
          host(x.url) !== own &&
          GROUPS.includes(x.group),
      )
      .slice(0, 20)
      .map((x) => ({
        ...x,
        name: clip(x.name, 90),
        kind: clip(x.kind ?? "", 40),
        why: clip(x.why ?? "", 160),
        draft: x.draft.trim().slice(0, 1200),
        when: x.when ? clip(x.when, 120) : undefined,
        effort: effortOf(x.effort),
      }));
  } catch (err) {
    console.error("[signalyst] reach plan", err);
    return [];
  }
}

const effortOf = (e: unknown): Effort | undefined =>
  e === "quick" || e === "medium" || e === "big" ? e : undefined;

async function channelsPlan(
  p: P,
  facts: string,
  timezone: string,
  youtube: SearchDemand[],
): Promise<{ channels: ChannelPost[]; media: MediaIdea[] }> {
  try {
    const text = await askAi(p.workspaceId, {
      system: CHANNELS_SYSTEM,
      web: true,
      timeoutMs: 600_000,
      prompt: `${facts}
TIME ZONE: ${timezone}

YOUTUBE SEARCHES (what people type into YouTube; hits = how many starting phrases suggested it):
${youtube.map((d) => `- "${d.query}" (${d.hits} hits)`).join("\n") || "(none found)"}

Search the web now and reply with JSON only.`,
    });
    const out = parseJson<{ channels?: ChannelPost[]; media?: MediaIdea[] }>(text);
    return {
      channels: (out.channels ?? [])
        .filter((x) => x?.platform && x.title)
        .slice(0, 10)
        .map((x) => ({
          ...x,
          platform: clip(x.platform, 40),
          title: clip(x.title, 120),
          outline: (x.outline ?? []).slice(0, 5),
          rules: clip(x.rules ?? "", 200),
          when: clip(x.when ?? "", 140),
          effort: effortOf(x.effort),
          alsoOn: (x.alsoOn ?? []).filter((a) => a?.platform).slice(0, 3),
        })),
      media: (out.media ?? [])
        .filter((x) => x?.platform && x.title)
        .slice(0, 8)
        .map((x) => ({
          ...x,
          platform: clip(x.platform, 40),
          title: clip(x.title, 120),
          outline: (x.outline ?? []).slice(0, 5),
          hashtags: (x.hashtags ?? []).slice(0, 6),
          keywords: (x.keywords ?? []).slice(0, 4),
          when: clip(x.when ?? "", 140),
          effort: effortOf(x.effort),
          alsoOn: (x.alsoOn ?? []).filter((a) => a?.platform).slice(0, 3),
        })),
    };
  } catch (err) {
    console.error("[signalyst] channels plan", err);
    return { channels: [], media: [] };
  }
}

async function linksPlan(p: P, facts: string, own: string): Promise<LinkTarget[]> {
  try {
    const text = await askAi(p.workspaceId, {
      system: LINKS_SYSTEM,
      web: true,
      timeoutMs: 600_000,
      prompt: `${facts}

Search the web now and reply with JSON only.`,
    });
    const out = parseJson<{ links?: Omit<LinkTarget, "proof">[] }>(text);
    const TYPES = ["awesome-list", "directory", "guest-post", "podcast", "roundup", "newsletter"];
    const raw = (out.links ?? []).filter((x) => x?.url?.startsWith("http") && host(x.url) !== own);
    const checked = await pool(raw.slice(0, 14), 4, async (x): Promise<LinkTarget | null> => {
      const base: LinkTarget = {
        ...x,
        type: (TYPES.includes(x.type) ? x.type : "other") as LinkTarget["type"],
        name: clip(x.name ?? host(x.url), 90),
        why: clip(x.why ?? "", 160),
        how: clip(x.how ?? "", 180),
        effort: (["low", "medium", "high"] as const).includes(x.effort) ? x.effort : "medium",
        proof: "search",
      };
      if (NO_FETCH.test(host(x.url))) return base;
      // The page only has to exist: it is a place to pitch, not a mention to prove.
      const c = await checkLink(x.url, []);
      if (c === "dead") return null;
      return c === "blocked" ? base : { ...base, proof: "verified" };
    });
    return checked.filter((x): x is LinkTarget => x !== null).slice(0, 12);
  } catch (err) {
    console.error("[signalyst] links plan", err);
    return [];
  }
}

/** "Asia/Calcutta" → "IST (Asia/Calcutta)" so the AI writes times people recognise. */
function zoneLabel(tz: string): string {
  try {
    const short = new Intl.DateTimeFormat("en-IN", { timeZone: tz, timeZoneName: "short" })
      .formatToParts(new Date())
      .find((x) => x.type === "timeZoneName")?.value;
    const name = /^(GMT|UTC)\+5:30$/.test(short ?? "") ? "IST" : short;
    return name && name !== tz ? `${name} (${tz})` : tz;
  } catch {
    return tz;
  }
}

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
    const [hn, se, demand, scan] = await Promise.all([
      hackerNews(topics),
      stackExchange(topics, mac ? ["softwarerecs", "apple"] : ["softwarerecs", "superuser"]),
      searchDemand(
        p.id,
        [
          pr?.category ?? "",
          ...rivals.slice(0, 3).map((r) => `${r.name} alternative`),
          ...(pr?.searches ?? []),
          ...(pr?.jobs ?? []).slice(0, 2),
        ],
        p.name,
      ),
      siteScan(p.workspaceId, p.id),
    ]);
    const pages = (scan?.scan?.pages ?? []).map((x) => x.url).slice(0, 40);
    const seenUrl = new Set<string>();
    const found = [...hn, ...se].filter((t) => !seenUrl.has(t.url) && seenUrl.add(t.url));

    const [project, status, youtube] = await Promise.all([
      getProject(db(), p.id),
      projectStatus(p),
      youtubeDemand(
        [pr?.category ?? "", ...(pr?.searches ?? []), ...(pr?.jobs ?? []).slice(0, 2)],
        p.name,
      ),
    ]);
    const timezone = zoneLabel(project?.timezone ?? "UTC");
    const facts = `Product: ${p.name} (${p.url})
${pr ? `What it does: ${pr.whatItDoes}\nCategory: ${pr.category}\nFor: ${pr.customers.map((c) => `${c.who} (pain: ${c.pain}; found in: ${c.whereTheyAre})`).join("; ")}\nJobs: ${pr.jobs.join(", ")}` : ""}
Competitors: ${rivals.map((r) => `${r.name} (${r.domain})`).join(", ") || "none known"}

${statusBlock(status)}`;
    const reddit = redditPlan(p, facts, timezone);
    const channels = channelsPlan(p, facts, timezone, youtube);
    const links = linksPlan(p, facts, host(p.url ?? ""));
    const reach = reachPlan(p, facts, timezone, host(p.url ?? ""));

    const text = await askAi(p.workspaceId, {
      system: SYSTEM,
      web: true,
      timeoutMs: 600_000,
      prompt: `${statusBlock(status)}
TIME ZONE: ${timezone}

Product: ${p.name} (${p.url})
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

SEARCH DEMAND
Google searches this site already shows up for (Search Console, last 28 days):
${
  demand
    .filter((d) => d.source === "google")
    .map(
      (d) =>
        `- "${d.query}": ${d.impressions} views, ${d.clicks} clicks, position ${d.position}${strikingDistance(d) ? " (close to page 1)" : ""}`,
    )
    .join("\n") || "(Search Console not connected)"
}
What people type (autocomplete; hits = how many starting phrases suggested it; ignore ones about something else, like food when the product is software):
${
  demand
    .filter((d) => d.source === "suggest")
    .map((d) => `- "${d.query}" (${d.hits} hits)`)
    .join("\n") || "(none)"
}

The site's own pages:
${pages.join("\n") || "(not scanned)"}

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
        reply?: string;
        when?: string;
        kind?: ThreadKind;
      }[];
      posts?: PostIdea[];
      searches?: string[];
    }>(text);
    const keep = new Set((out.searches ?? []).map((q) => q.toLowerCase().trim()));

    const labelled: Thread[] = [];
    for (const [i, t] of found.entries()) {
      const l = out.labels?.find((x) => x.i === i);
      if (!l?.fit) continue;
      labelled.push({
        ...t,
        ask: clip(l.ask ?? t.title, 160),
        fit: clip(l.why ?? "", 140),
        angle: clip(l.angle ?? "", 200),
        reply: l.reply ? l.reply.trim().slice(0, 1200) : undefined,
        when: l.when ? clip(l.when, 120) : undefined,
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
        reply: t.reply ? t.reply.trim().slice(0, 1200) : undefined,
        when: t.when ? clip(t.when, 120) : undefined,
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
        reddit: await reddit,
        ...(await channels),
        links: await links,
        reach: await reach,
        youtube,
        timezone,
        stage: status.stage,
        threads,
        posts: (out.posts ?? [])
          .filter((x) => x?.title)
          .slice(0, 8)
          .map((x) => ({
            ...x,
            evidence: (x.evidence ?? []).slice(0, 3),
            update: x.update && pages.includes(x.update) ? x.update : undefined,
            outline: (x.outline ?? []).slice(0, 4),
            shareIn: (x.shareIn ?? []).slice(0, 4),
            kind: x.kind ?? "blog",
          })),
        demand: demand.filter((d) => d.source === "google" || !keep.size || keep.has(d.query)),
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
export const redditTodo = (x: RedditPost) => ({
  title: `Post in ${x.subreddit}: ${x.title}`,
  hint: `Post this honest story in ${x.subreddit} ${x.when}.${x.flair ? ` Flair: ${x.flair}.` : ""} Read the sub's rules first, say you made the product, and stay to answer every comment. Text: ${x.body}`,
});
export const channelTodo = (x: ChannelPost) => ({
  title: `Post on ${x.platform}: ${x.title}`,
  hint: `${x.angle} Outline: ${x.outline.join("; ")}. Rules: ${x.rules} When: ${x.when}.`,
});
export const mediaTodo = (x: MediaIdea) => ({
  title: `Make a ${x.platform} ${x.format ? `(${x.format})` : ""}: ${x.title}`.replace("  ", " "),
  hint: `Hook: ${x.hook} Beats: ${x.outline.join("; ")}.${x.keywords?.length ? ` Targets: ${x.keywords.join(", ")}.` : ""}${x.caption ? ` Caption: ${x.caption}` : ""}${x.hashtags?.length ? ` ${x.hashtags.join(" ")}` : ""} When: ${x.when}.`,
});
export const reachTodo = (x: ReachItem) => ({
  title: `Reach out: ${x.name}`,
  hint: `${x.kind}. ${x.why} Where: ${x.url}.${x.when ? ` When: ${x.when}.` : ""} Draft: ${x.draft}`,
});
export const linkTodo = (x: LinkTarget) => ({
  title: `Get a link from ${x.name}`,
  hint: `${x.why} How: ${x.how} Page: ${x.url}`,
});
export const postTodo = (x: PostIdea) => ({
  title: `${x.update ? "Improve" : "Write"}: ${x.title}`,
  hint: `A ${x.kind} that answers "${x.answers}"${x.keyword ? `, aimed at the search "${x.keyword}"` : ""}. ${x.update ? `Improve the existing page ${x.update} rather than writing a new one. ` : ""}Proof people want it: ${(x.evidence ?? []).join("; ") || x.why} Outline: ${x.outline.join("; ")}. Share in: ${x.shareIn.join(", ")}.`,
});
