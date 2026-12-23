import "server-only";
import {
  addCompetitorEvents,
  getSetting,
  listCompetitors,
  setCompetitorMetric,
  setSetting,
} from "@signalyst/db";
import { METRICS } from "@signalyst/shared";
import { projectContext } from "@/lib/ai/context";
import { aiStatus, askAi, parseJson } from "@/lib/ai/engine";
import { db } from "@/lib/server";
import { siteScan } from "@/lib/site-scan";
import {
  checkLink,
  type GscQuery,
  googleQueries,
  type HnPost,
  hnPosts,
  pool,
  takeShot,
} from "@/lib/web-checks";

type P = { id: string; workspaceId: string; name: string; url: string | null; currency: string };

export interface JobState<T> {
  status: "running" | "done" | "error";
  startedAt: string;
  finishedAt?: string;
  items?: T[];
  error?: string;
}

const running = new Set<string>();

export async function runJob<T>(p: P, kind: string, work: () => Promise<T[]>) {
  const k = `${kind}:${p.id}`;
  if (running.has(k)) return;
  running.add(k);
  const prev = await getSetting<JobState<T> | null>(db(), p.workspaceId, k);
  const startedAt = new Date().toISOString();
  await setSetting(db(), p.workspaceId, k, {
    ...prev,
    status: "running",
    startedAt,
    error: undefined,
  });
  void work()
    .then((items) =>
      setSetting(db(), p.workspaceId, k, {
        status: "done",
        startedAt,
        finishedAt: new Date().toISOString(),
        items,
      }),
    )
    .catch((err) =>
      setSetting(db(), p.workspaceId, k, {
        ...prev,
        status: "error",
        startedAt,
        error: err instanceof Error ? err.message.slice(0, 300) : String(err),
      }),
    )
    .finally(() => running.delete(k));
}

export async function jobState<T>(p: { id: string; workspaceId: string }, kind: string) {
  const s = await getSetting<JobState<T> | null>(db(), p.workspaceId, `${kind}:${p.id}`);
  if (
    s?.status === "running" &&
    !running.has(`${kind}:${p.id}`) &&
    Date.now() - Date.parse(s.startedAt) > 10 * 60_000
  )
    return { ...s, status: "error" as const, error: "Stopped before finishing. Try again." };
  return s;
}

// ---------- insights ----------

export interface Insight {
  title: string;
  area: "search" | "ai" | "traffic" | "product" | "revenue" | "competitors" | "site";
  priority: "high" | "medium" | "low";
  what: string;
  why: string;
  evidence: string[];
  action: string;
  /** The one metric this is about, so the page can show its chart. */
  metric?: string | null;
}

const INSIGHTS_SYSTEM = `You are Signalyst, a sharp growth analyst for a small startup. You get the startup's numbers from its analytics tools, a scan of its website, and its competitors. Pick the 4 to 6 moves that matter most this week.

Rules:
- Use only the data given. Never invent numbers.
- Short. A busy founder reads this on a phone. title max 60 characters. what, why and action: one sentence each, max 140 characters.
- Each insight ties to one number when possible: set metric to its key from the list given, else null.
- evidence: 1-3 tiny chips with the exact numbers, like "Visitors 120 → 84".
- Rank by money or growth impact. Problems first, then opportunities.
- If data is thin, say so in one insight and still give the best actions from the site scan.
- When numbers are split by platform (iOS app, Android app, Web) and one platform drives most of a change, name it in the title and evidence, like "Active users (iOS app) down 25%".
- Plain words, no hype, no emojis.
- Reply with JSON only: an array of {title, area, priority, what, why, evidence, action, metric}. area is one of search, ai, traffic, product, revenue, competitors, site. priority is high, medium or low.`;

export async function startInsights(p: P) {
  if (!(await aiStatus(p.workspaceId)).ready) return;
  await runJob<Insight>(p, "ai_insights", async () => {
    const ctx = await projectContext(p);
    const keys = Object.entries(METRICS)
      .map(([k, m]) => `${k} (${m.label})`)
      .join(", ");
    const text = await askAi(p.workspaceId, {
      system: INSIGHTS_SYSTEM,
      prompt: `${ctx}\n\nMetric keys: ${keys}\n\nWrite the insights now. JSON only.`,
    });
    const items = parseJson<Insight[]>(text);
    if (!Array.isArray(items) || !items.length) throw new Error("The AI returned no insights.");
    return items
      .slice(0, 6)
      .map((i) => ({ ...i, metric: i.metric && i.metric in METRICS ? i.metric : null }));
  });
}

// ---------- competitor discovery ----------

export interface FoundCompetitor {
  name: string;
  domain: string;
  why: string;
  kind?: "direct" | "indirect" | "alternative";
  /** 0-100: how directly a buyer compares them with you. */
  match?: number;
}

const COMPETITORS_SYSTEM = `You find a startup's real competitors. Search the web: look at how the product describes itself, then search for alternatives, "X vs Y" pages, comparison lists and review sites.

Rules:
- Return 6 to 8 companies that a buyer would actually consider instead of this product. Prefer direct competitors, then close alternatives.
- Only real companies with a working website. Never include the startup itself.
- domain is the bare domain, like "example.com".
- why: one sentence on how they overlap (audience, features, price).
- match: 0-100, how directly a buyer would compare them with this product (same audience, same job, similar price = high).
- Reply with JSON only: an array of {"name","domain","why","kind","match"} where kind is direct, indirect or alternative, sorted by match, highest first.`;

async function homeText(url: string) {
  try {
    const res = await fetch(url, {
      headers: { "user-agent": "SignalystBot/0.1 (site scan)" },
      signal: AbortSignal.timeout(15000),
    });
    const html = await res.text();
    return html
      .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 4000);
  } catch {
    return "";
  }
}

export async function startCompetitorDiscovery(p: P) {
  if (!p.url || !(await aiStatus(p.workspaceId)).ready) return;
  await runJob<FoundCompetitor>(p, "competitor_suggestions", async () => {
    const [scan, tracked, text] = await Promise.all([
      siteScan(p.workspaceId, p.id),
      listCompetitors(db(), p.id),
      homeText(p.url ?? ""),
    ]);
    const home = scan?.scan?.pages[0];
    const prompt = [
      `Product: ${p.name}`,
      `Website: ${p.url}`,
      home?.title ? `Home page title: ${home.title}` : "",
      home?.description ? `Description: ${home.description}` : "",
      text ? `Home page text: ${text}` : "",
      tracked.length
        ? `Already tracked (don't repeat): ${tracked.map((t) => t.domain).join(", ")}`
        : "",
      "Find the competitors now. JSON only.",
    ]
      .filter(Boolean)
      .join("\n");
    const out = await askAi(p.workspaceId, { system: COMPETITORS_SYSTEM, prompt, web: true });
    const own = new URL(p.url ?? "https://x").hostname.replace(/^www\./, "");
    const seen = new Set(tracked.map((t) => t.domain));
    const list = parseJson<FoundCompetitor[]>(out)
      .map((c) => ({
        ...c,
        domain: c.domain
          .toLowerCase()
          .replace(/^https?:\/\//, "")
          .replace(/^www\./, "")
          .replace(/\/.*$/, ""),
      }))
      .filter(
        (c) =>
          c.name &&
          /\.[a-z]{2,}$/.test(c.domain) &&
          c.domain !== own &&
          !seen.has(c.domain) &&
          seen.add(c.domain),
      )
      .map((c) => ({ ...c, match: Math.max(0, Math.min(100, Math.round(Number(c.match) || 0))) }))
      .sort((a, b) => (b.match ?? 0) - (a.match ?? 0))
      .slice(0, 10);
    // Pull the 2 closest matches right away; the rest wait for the founder.
    void import("@/lib/ai/rivals").then((m) => m.autoPullTop(p, list));
    return list;
  });
}

export async function dismissCompetitor(p: { id: string; workspaceId: string }, domain: string) {
  const k = `competitor_suggestions:${p.id}`;
  const s = await getSetting<JobState<FoundCompetitor> | null>(db(), p.workspaceId, k);
  if (!s?.items) return;
  await setSetting(db(), p.workspaceId, k, {
    ...s,
    items: s.items.filter((c) => c.domain !== domain),
  });
}

// ---------- my product (what the AI understands about you) ----------

export interface ProductProfile {
  oneLiner: string;
  whatItDoes: string;
  category: string;
  customers: { who: string; pain: string; whereTheyAre: string }[];
  jobs: string[];
  positioning: string;
  pricing: string;
  strengths: string[];
  gaps: string[];
  vsCompetitors: { name: string; domain?: string; difference: string }[];
  searches: string[];
}

const PROFILE_SYSTEM = `You are a senior product marketer. Read a startup's website (and search the web for reviews, launches or mentions of it) and write down, plainly, what the product is and who it is for. Be specific and honest: name gaps and weak spots too.

Keep every field short: people scan this page, they don't read it.

Reply with JSON only, one object with keys:
oneLiner (max 12 words), whatItDoes (max 2 sentences, 220 characters), category (2-4 words),
customers (2-3 items: {who (max 5 words), pain (max 12 words), whereTheyAre (3-5 places, comma-separated, like "r/productivity, Hacker News, LinkedIn")}),
jobs (3-5 jobs-to-be-done, max 6 words each),
positioning (one sentence: for WHO who NEED, PRODUCT is a CATEGORY that BENEFIT, unlike ALTERNATIVE),
pricing (max 12 words, with the price points found),
strengths (3-5, max 8 words each), gaps (3-5, max 10 words each: what is missing or unclear),
vsCompetitors (for each competitor given: {name, domain, difference (max 14 words)}),
searches (6-8 searches a buyer would type into Google or ChatGPT when looking for this).`;

async function pageText(url: string) {
  try {
    const res = await fetch(url, {
      headers: { "user-agent": "SignalystBot/0.1 (site scan)" },
      signal: AbortSignal.timeout(15000),
    });
    return (await res.text())
      .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  } catch {
    return "";
  }
}

async function siteText(p: P) {
  const scan = await siteScan(p.workspaceId, p.id);
  const pages = scan?.scan?.pages ?? [];
  const key = pages
    .filter((x) =>
      /pricing|about|feature|faq|use-case|how|why|compare|vs|security|privacy-first/i.test(x.url),
    )
    .slice(0, 4)
    .map((x) => x.url);
  const urls = [p.url ?? "", ...key].filter(Boolean);
  const texts = await Promise.all(
    urls.map(async (u) => `### ${u}\n${(await pageText(u)).slice(0, 3000)}`),
  );
  return { scan: scan?.scan, text: texts.join("\n\n") };
}

export async function startProductProfile(p: P) {
  if (!p.url || !(await aiStatus(p.workspaceId)).ready) return;
  void takeShot(p.id, p.url, true);
  await runJob<ProductProfile>(p, "product_profile", async () => {
    const [{ text }, tracked, found] = await Promise.all([
      siteText(p),
      listCompetitors(db(), p.id),
      jobState<FoundCompetitor>(p, "competitor_suggestions"),
    ]);
    const rivals = [
      ...tracked.map((t) => `${t.name} (${t.domain})`),
      ...(found?.items ?? []).map((c) => `${c.name} (${c.domain}): ${c.why}`),
    ].slice(0, 8);
    const out = await askAi(p.workspaceId, {
      system: PROFILE_SYSTEM,
      prompt: `Product: ${p.name}\nWebsite: ${p.url}\n\nCompetitors:\n${rivals.join("\n") || "none known"}\n\nWebsite text:\n${text}\n\nWrite the profile. JSON only.`,
      web: true,
    });
    const profile = parseJson<ProductProfile>(out);
    // First profile: write the first GTM plan right after it.
    const gtm = await jobState<GtmPlan>(p, "gtm_plan");
    if (!gtm) setTimeout(() => void startGtmPlan(p), 5000);
    const vis = await jobState<Visibility>(p, "visibility");
    if (!vis) setTimeout(() => void startVisibility(p), 8000);
    return [profile];
  });
}

// ---------- GTM plan ----------

export interface GtmPlan {
  summary: string;
  /** The single biggest lever, one sentence. */
  lever?: string;
  segments: { name: string; why: string; size: string }[];
  positioning: string;
  messages: string[];
  channels: {
    channel: string;
    why: string;
    how: string;
    effort: "low" | "medium" | "high";
    impact: "low" | "medium" | "high";
  }[];
  marketing: { title: string; detail: string }[];
  sales: { title: string; detail: string }[];
  plan: { when: string; focus: string; tasks: string[] }[];
  experiments: { idea: string; metric: string; target: string }[];
  metrics: string[];
}

const GTM_SYSTEM = `You are a hands-on growth lead (marketing and sales) for an early-stage startup with no big budget. Using the product profile, the real numbers, the site scan and the competitors, write a go-to-market plan the founder can start on Monday. Search the web for the communities, directories, launch sites and partners that fit this exact product and audience.

Rules:
- Specific to this product and its numbers; name real communities, sites, keywords and partners. No generic advice like "use social media".
- Fix what the numbers show first (e.g. activation or errors) before spending on acquisition, and say so if it applies.
- Never invent metrics about the startup. Targets in experiments are goals, label them as such.
- Check "Where ... is already listed": never tell the founder to do what is already done (for example a Show HN that already exists). Build on it instead.
- Plain words. Very short: people scan this page on a phone. Titles max 6 words, tasks max 10 words, every other text field max 120 characters.

Reply with JSON only, one object with keys:
summary (max 2 sentences: where the startup stands, using its real numbers),
lever (one sentence: the single biggest lever right now),
segments (2-3: {name (max 5 words), why, size} - size is a rough description, not a made-up number),
positioning (one sentence), messages (3-4 headline messages to test, max 12 words each),
channels (5-7 ranked by impact for effort: {channel (a name like "Reddit", "Hacker News", "SEO blog"), why, how, effort, impact} with effort/impact one of low, medium, high),
marketing (3-5 concrete plays: {title, detail}),
sales (3-4 concrete plays - pricing, trials, outreach, partnerships: {title, detail}),
plan (exactly 3 items for "Days 1-30", "Days 31-60", "Days 61-90": {when, focus (max 6 words), tasks (3-4)}),
experiments (3-4: {idea, metric, target}),
metrics (4-6 numbers to watch weekly, max 4 words each).`;

export async function startGtmPlan(p: P) {
  if (!(await aiStatus(p.workspaceId)).ready) return;
  await runJob<GtmPlan>(p, "gtm_plan", async () => {
    const [ctx, profile] = await Promise.all([
      projectContext(p),
      jobState<ProductProfile>(p, "product_profile"),
    ]);
    const prof = profile?.items?.[0];
    const out = await askAi(p.workspaceId, {
      system: GTM_SYSTEM,
      prompt: `${prof ? `# Product profile\n${JSON.stringify(prof, null, 1)}\n\n` : ""}${ctx}\n\nWrite the GTM plan. JSON only.`,
      web: true,
      timeoutMs: 360_000,
    });
    return [parseJson<GtmPlan>(out)];
  });
}

// ---------- visibility (Semrush-style, checked) ----------

/** How a claim was checked: an official API, opening the page, or the founder. */
export type Proof = "api" | "verified" | "unverified" | "you";

export interface Visibility {
  summary: string;
  searches: {
    query: string;
    youRank: number | null;
    topSites: string[];
    note?: string;
    /** Google's own numbers for this query from Search Console (last 28 days). */
    google?: { position: number; impressions: number; clicks: number } | null;
  }[];
  listings: {
    site: string;
    domain?: string;
    url?: string;
    submitUrl?: string;
    listed: boolean;
    priority: "high" | "medium" | "low";
    note: string;
    proof?: Proof;
  }[];
  backlinks: { source: string; url: string; type: string; note?: string; proof?: Proof }[];
  gaps: { source: string; url: string; competitors: string[]; why: string }[];
  aiAnswers: { question: string; mentioned: boolean; whoIsMentioned: string[] }[];
  hn?: HnPost[] | null;
  keywords?: GscQuery[] | null;
  checkedAt?: string;
}

const VIS_SYSTEM = `You are an SEO and AI-search (GEO) analyst, like Semrush, using live web search. Measure how visible a startup is on the open web compared with its competitors. Run real searches; never report a result you did not see. Every "found" claim needs the URL where you saw it.

Do this:
1. searches: for each buyer search given, search it and report where the startup's domain appears (1-10, or null if you did not see it on page 1) and the top 3 domains.
2. aiAnswers: for 3-4 buyer questions, report whether the startup is named in the answers/articles that come up, and which products are named.
3. listings: for the directories, launch sites, review sites and communities that matter for THIS category (Product Hunt, AlternativeTo, SaaSHub, There's An AI For That, Hacker News, Reddit, Indie Hackers, YouTube, app stores, category directories), search "site:<directory> <product>" and "<product> <directory>". 8-14 items. listed = true only with the URL of the listing page. If you did not find it, listed = false (it means "not found", not "proven absent"). domain = the directory's bare domain. submitUrl = where to submit, if known. priority = how much it matters for this product.
4. backlinks: pages on other sites that link to or mention the startup's domain or name, excluding its own site. Up to 15, each with type (article, directory, forum, social, review, video, other).
5. gaps: "best X" lists, comparison articles and directories that list competitors but NOT the startup. Up to 10, with which competitors they list.
6. summary: 2 short sentences: overall visibility, then the single fastest win.

Reply with JSON only: {summary, searches, aiAnswers, listings, backlinks, gaps} using keys: searches[{query, youRank, topSites, note}], aiAnswers[{question, mentioned, whoIsMentioned}], listings[{site, domain, url, submitUrl, listed, priority, note}], backlinks[{source, url, type, note}], gaps[{source, url, competitors, why}]. note fields: max 90 characters.`;

const bare = (u: string) => {
  try {
    return new URL(u).hostname.replace(/^www\./, "");
  } catch {
    return u
      .toLowerCase()
      .replace(/^https?:\/\//, "")
      .replace(/^www\./, "")
      .replace(/\/.*$/, "");
  }
};

/** Founder corrections to listings, kept across re-checks. */
export type ListingOverrides = Record<string, { listed: boolean; url?: string }>;

export function applyOverrides(v: Visibility, o: ListingOverrides | null): Visibility {
  if (!o) return v;
  const listings = v.listings.map((l) => {
    const x = o[l.site.toLowerCase()];
    return x ? { ...l, listed: x.listed, url: x.url || l.url, proof: "you" as const } : l;
  });
  return { ...v, listings };
}

export async function startVisibility(p: P) {
  if (!p.url || !(await aiStatus(p.workspaceId)).ready) return;
  await runJob<Visibility>(p, "visibility", async () => {
    const [profile, tracked, found] = await Promise.all([
      jobState<ProductProfile>(p, "product_profile"),
      listCompetitors(db(), p.id),
      jobState<FoundCompetitor>(p, "competitor_suggestions"),
    ]);
    const prof = profile?.items?.[0];
    const rivals = [
      ...tracked.map((t) => t.name),
      ...(found?.items ?? []).map((c) => c.name),
    ].slice(0, 8);
    const domain = bare(p.url ?? "https://x");
    const searches = (prof?.searches ?? [`${prof?.category ?? p.name} app`]).slice(0, 8);

    // Exact sources first, in parallel with the AI's web search.
    const [out, hn, keywords] = await Promise.all([
      askAi(p.workspaceId, {
        system: VIS_SYSTEM,
        prompt: [
          `Startup: ${p.name} (${domain})`,
          prof ? `What it is: ${prof.oneLiner}. Category: ${prof.category}.` : "",
          `Competitors: ${rivals.join(", ") || "unknown"}`,
          `Buyer searches: ${searches.join(" | ")}`,
          "Run the checks now. JSON only.",
        ]
          .filter(Boolean)
          .join("\n"),
        web: true,
        timeoutMs: 600_000,
      }),
      hnPosts(domain, p.name),
      googleQueries(p.id),
    ]);
    const v = parseJson<Visibility>(out);
    const needles = [domain, p.name];

    // Hacker News: HN's own search decides, not the AI.
    if (hn) {
      const i = v.listings.findIndex((l) =>
        /hacker ?news|ycombinator/i.test(`${l.site} ${l.domain ?? ""}`),
      );
      const top = hn[0];
      const row = {
        site: "Hacker News",
        domain: "news.ycombinator.com",
        url: top?.url,
        submitUrl: "https://news.ycombinator.com/submit",
        listed: hn.length > 0,
        priority: "high" as const,
        note: top
          ? `${hn.length} post${hn.length > 1 ? "s" : ""}. Latest: ${top.title} (${top.points} points)`
          : "No stories link to your site yet. A Show HN post fits.",
        proof: "api" as const,
      };
      if (i >= 0) v.listings[i] = row;
      else v.listings.unshift(row);
      const known = new Set(v.backlinks.map((b) => b.url));
      for (const h of hn)
        if (!known.has(h.url))
          v.backlinks.push({
            source: `Hacker News: ${h.title}`,
            url: h.url,
            type: "forum",
            proof: "api",
          });
    }

    // Google: Search Console's real positions for the buyer searches.
    if (keywords) {
      const find = (q: string) => {
        const words = q
          .toLowerCase()
          .split(/\s+/)
          .filter((w) => w.length > 2);
        return (
          keywords.find((k) => k.query.toLowerCase() === q.toLowerCase()) ??
          keywords.find(
            (k) => words.length > 1 && words.every((w) => k.query.toLowerCase().includes(w)),
          )
        );
      };
      v.searches = v.searches.map((s) => {
        const k = find(s.query);
        return {
          ...s,
          google: k ? { position: k.position, impressions: k.impressions, clicks: k.clicks } : null,
          youRank: k ? Math.round(k.position) : s.youRank,
        };
      });
    }

    // Open every page the AI says mentions us, and keep only what holds up.
    const listedRows = v.listings.filter((l) => l.listed && l.url && l.proof !== "api");
    const listedChecks = await pool(listedRows, 6, (l) => checkLink(l.url ?? "", needles));
    listedRows.forEach((l, i) => {
      const c = listedChecks[i];
      if (c === "verified") l.proof = "verified";
      else if (c === "blocked") l.proof = "unverified";
      else {
        l.listed = false;
        l.note = "Search pointed to a page that doesn't mention you.";
        l.url = undefined;
      }
    });
    for (const l of v.listings) {
      if (l.listed && !l.url) {
        l.listed = false;
        l.note = l.note || "No listing page found.";
      }
      l.domain = l.domain ? bare(l.domain) : undefined;
    }
    const linkChecks = await pool(v.backlinks, 6, (b) =>
      b.proof === "api" ? Promise.resolve("verified" as const) : checkLink(b.url, needles),
    );
    v.backlinks = v.backlinks
      .map((b, i) => ({
        ...b,
        proof: b.proof ?? (linkChecks[i] === "verified" ? "verified" : "unverified"),
      }))
      .filter((_, i) => linkChecks[i] === "verified" || linkChecks[i] === "blocked")
      .filter((b) => bare(b.url) !== domain);

    v.hn = hn;
    v.keywords = keywords;
    v.checkedAt = new Date().toISOString();
    const before = (
      await getSetting<JobState<Visibility> | null>(db(), p.workspaceId, `visibility:${p.id}`)
    )?.items?.[0];
    await (await import("@/lib/verify")).verifyListings(p, before, v);
    return [v];
  });
}

/** The founder says a listing is (or isn't) there. Kept for future re-checks. */
export async function setListing(
  p: { id: string; workspaceId: string },
  site: string,
  listed: boolean,
  url?: string,
) {
  const ok = `visibility_overrides:${p.id}`;
  const o = (await getSetting<ListingOverrides | null>(db(), p.workspaceId, ok)) ?? {};
  o[site.toLowerCase()] = { listed, url };
  await setSetting(db(), p.workspaceId, ok, o);
}

export async function visibility(p: { id: string; workspaceId: string }) {
  const [state, o] = await Promise.all([
    jobState<Visibility>(p, "visibility"),
    getSetting<ListingOverrides | null>(db(), p.workspaceId, `visibility_overrides:${p.id}`),
  ]);
  const v = state?.items?.[0];
  return { state, v: v ? applyOverrides(v, o) : undefined };
}

// ---------- done marks (checklists across the app) ----------

/**
 * One to-do can show up on several pages, written a little differently each time
 * (the GTM plan, Visibility, Insights and Mentions can all say "list on
 * AlternativeTo"). The to-do list (lib/todos.ts) groups those copies; a status set
 * on any copy applies to the whole group, so it reads the same everywhere.
 */
export interface TodoGroup {
  id: string;
  title: string;
  keys: string[];
}

export async function todoGroups(p: { id: string; workspaceId: string }) {
  const s = await getSetting<JobState<TodoGroup> | null>(db(), p.workspaceId, `todos:${p.id}`);
  return s?.items ?? [];
}

/** Actions the founder closed: done or ignored. Lists sort them last. */
export async function doneSet(p: { id: string; workspaceId: string }) {
  const s = await actionStatuses(p);
  return new Set([...s.keys()].filter((k) => s.get(k) !== "open"));
}

export type ActionStatus = "open" | "done" | "ignored";

export async function actionStatuses(p: { id: string; workspaceId: string }) {
  const [done, ignored, groups] = await Promise.all([
    getSetting<string[] | null>(db(), p.workspaceId, `done:${p.id}`),
    getSetting<string[] | null>(db(), p.workspaceId, `ignored:${p.id}`),
    todoGroups(p),
  ]);
  const m = new Map<string, ActionStatus>();
  for (const k of done ?? []) m.set(k, "done");
  for (const k of ignored ?? []) m.set(k, "ignored");
  // A copy written after the group was closed takes the group's status.
  for (const g of groups) {
    const st = g.keys.some((k) => m.get(k) === "done")
      ? "done"
      : g.keys.some((k) => m.get(k) === "ignored")
        ? "ignored"
        : null;
    if (st) for (const k of g.keys) m.set(k, st);
  }
  return m;
}

export async function setActionStatus(
  p: { id: string; workspaceId: string },
  k: string,
  status: ActionStatus,
) {
  const group = (await todoGroups(p)).find((g) => g.keys.includes(k));
  const keys = group?.keys ?? [k];
  for (const list of ["done", "ignored"] as const) {
    const sk = `${list}:${p.id}`;
    const cur = new Set((await getSetting<string[] | null>(db(), p.workspaceId, sk)) ?? []);
    for (const x of keys) {
      if (list === status) cur.add(x);
      else cur.delete(x);
    }
    await setSetting(db(), p.workspaceId, sk, [...cur].slice(-800));
  }
}

export async function toggleDone(p: { id: string; workspaceId: string }, k: string) {
  const s = await actionStatuses(p);
  await setActionStatus(p, k, s.get(k) === "done" ? "open" : "done");
}

// ---------- competitor watch (pricing, roles, moves) ----------

interface WatchResult {
  domain: string;
  entryPrice: number | null;
  openRoles: number | null;
  moves: {
    kind: string;
    title: string;
    note: string;
    url?: string;
    importance: string;
    date: string;
  }[];
}

const WATCH_SYSTEM = `You track competitors for a startup, using live web search. For each competitor, find from public sources only (their website, pricing page, blog/changelog, job board, Product Hunt, Hacker News, press):
- entryPrice: the cheapest paid plan in USD per month (convert yearly or one-time to a monthly figure only if it is clearly stated; else null)
- openRoles: number of open job listings on their careers page, or null if you can't see it
- moves: what they did in the last 60 days (pricing change, launch or major feature, hiring push, new page, press/funding, reviews). Max 4 per competitor, newest first. Each: kind (pricing, launch, hiring, page, press, review), title (max 80 chars), note (one line on why it matters to the startup), url (source), importance (high, medium, low), date (YYYY-MM-DD, best estimate).
Never invent moves or numbers. If you found nothing for a competitor, return an empty moves list.
Reply with JSON only: an array of {domain, entryPrice, openRoles, moves}.`;

export async function startCompetitorWatch(p: P) {
  if (!(await aiStatus(p.workspaceId)).ready) return;
  await runJob<{ found: number; checked: number }>(p, "competitor_watch", async () => {
    const rivals = await listCompetitors(db(), p.id);
    if (!rivals.length) return [{ found: 0, checked: 0 }];
    const profile = await jobState<ProductProfile>(p, "product_profile");
    const out = await askAi(p.workspaceId, {
      system: WATCH_SYSTEM,
      prompt: `Startup: ${p.name}${profile?.items?.[0] ? ` (${profile.items[0].oneLiner})` : ""}\nToday: ${new Date().toISOString().slice(0, 10)}\nCompetitors:\n${rivals.map((r) => `- ${r.name} (${r.domain})`).join("\n")}\n\nCheck them now. JSON only.`,
      web: true,
      timeoutMs: 600_000,
    });
    const results = parseJson<WatchResult[]>(out);
    const today = new Date().toISOString().slice(0, 10);
    const byDomain = new Map(rivals.map((r) => [r.domain, r]));
    const KINDS = ["pricing", "launch", "hiring", "page", "press", "review"] as const;
    const LEVELS = ["high", "medium", "low"] as const;
    const events: Parameters<typeof addCompetitorEvents>[1] = [];
    for (const r of results) {
      const c = byDomain.get(r.domain.toLowerCase().replace(/^www\./, ""));
      if (!c) continue;
      if (typeof r.entryPrice === "number")
        await setCompetitorMetric(db(), {
          workspaceId: p.workspaceId,
          competitorId: c.id,
          metric: "price.entry",
          date: today,
          value: r.entryPrice,
        });
      if (typeof r.openRoles === "number")
        await setCompetitorMetric(db(), {
          workspaceId: p.workspaceId,
          competitorId: c.id,
          metric: "jobs.open",
          date: today,
          value: r.openRoles,
        });
      for (const m of r.moves ?? []) {
        events.push({
          workspaceId: p.workspaceId,
          projectId: p.id,
          competitorId: c.id,
          kind: (KINDS as readonly string[]).includes(m.kind)
            ? (m.kind as (typeof KINDS)[number])
            : "page",
          title: m.title.slice(0, 120),
          note: m.note,
          url: m.url ?? null,
          importance: (LEVELS as readonly string[]).includes(m.importance)
            ? (m.importance as (typeof LEVELS)[number])
            : "medium",
          occurredAt: /^\d{4}-\d{2}-\d{2}$/.test(m.date) ? m.date : today,
        });
      }
    }
    const found = await addCompetitorEvents(db(), events);
    return [{ found, checked: rivals.length }];
  });
}
