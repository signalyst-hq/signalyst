import "server-only";
import { scanSite } from "@signalyst/connectors";
import {
  addCompetitor,
  addCompetitorEvents,
  getSetting,
  listCompetitors,
  setCompetitorMetric,
  setSetting,
} from "@signalyst/db";
import { aiStatus, askAi, parseJson } from "@/lib/ai/engine";
import {
  type FoundCompetitor,
  jobState,
  visibility as ownVisibility,
  type ProductProfile,
} from "@/lib/ai/jobs";
import { collectFacts, type RivalFacts, type SocialLink } from "@/lib/rival-facts";
import { db } from "@/lib/server";
import { siteScan } from "@/lib/site-scan";
import { checkLink, googleQueries, pool, takeShot } from "@/lib/web-checks";

/**
 * Competitor intelligence. One template of 8 categories, filled the same way for
 * every competitor and for you: public facts from free APIs and their own pages,
 * one AI web-search pass for the rest, every AI link opened to check it, then a
 * diff against the last pull that becomes the Monitoring feed.
 */

export const CATS = [
  "product",
  "pricing",
  "website",
  "visibility",
  "search",
  "social",
  "reviews",
  "momentum",
] as const;
export type Cat = (typeof CATS)[number];

export const CAT_LABEL: Record<Cat, string> = {
  product: "Product",
  pricing: "Pricing",
  website: "Website & SEO",
  visibility: "Visibility",
  search: "Search",
  social: "Social",
  reviews: "Reviews",
  momentum: "Momentum",
};

export type Proof = "api" | "verified" | "search" | "you";

export interface Score {
  you: number;
  them: number;
  why: string;
}

export interface RivalProfile {
  checkedAt: string;
  match: number;
  threat: "high" | "medium" | "low";
  summary: string;
  product: {
    oneLiner: string;
    audience: string;
    platforms: string[];
    features: string[];
    edge: string;
  };
  pricing: {
    free: boolean | null;
    trial: string | null;
    entry: number | null;
    plans: { name: string; price: string }[];
    url?: string;
  };
  listings: { site: string; url: string; proof: Proof }[];
  reviews: {
    site: string;
    rating: number | null;
    count: number | null;
    url: string;
    proof: Proof;
  }[];
  praise: string[];
  complaints: string[];
  social: SocialLink[];
  news: { title: string; url: string; date: string; kind: string; proof: Proof }[];
  keywords: string[];
  scores: Record<Cat, Score>;
  suggestions: { category: Cat; text: string; url?: string }[];
  site?: { score: number; speed?: number; pages: number };
  facts: Omit<RivalFacts, "home" | "pricing"> & {
    home: Omit<RivalFacts["home"], "text">;
    pricingUrl?: string;
  };
}

export interface RivalState {
  status: "running" | "done" | "error";
  startedAt: string;
  finishedAt?: string;
  profile?: RivalProfile;
  error?: string;
}

type P = { id: string; workspaceId: string; name: string; url: string | null; currency: string };

const key = (cid: string) => `competitor_profile:${cid}`;
const running = new Set<string>();

export async function rivalState(workspaceId: string, cid: string): Promise<RivalState | null> {
  const s = await getSetting<RivalState | null>(db(), workspaceId, key(cid));
  if (
    s?.status === "running" &&
    !running.has(cid) &&
    Date.now() - Date.parse(s.startedAt) > 15 * 60_000
  )
    return { ...s, status: "error", error: "Stopped before finishing. Pull again." };
  return s;
}

export const isPulling = (cid: string) => running.has(cid);

// ---------- your own side, same collector ----------

async function ownFacts(p: P): Promise<RivalFacts | null> {
  if (!p.url) return null;
  const k = `own_facts:${p.id}`;
  const prev = await getSetting<RivalFacts | null>(db(), p.workspaceId, k);
  if (prev && Date.now() - Date.parse(prev.checkedAt) < 3 * 86400_000) return prev;
  const f = await collectFacts(p.name, p.url);
  await setSetting(db(), p.workspaceId, k, f);
  return f;
}

function factLines(f: RivalFacts | null, label: string) {
  if (!f) return `${label}: no public facts.`;
  const app = f.apps
    .map(
      (a) =>
        `${a.store}: ${a.rating ?? "no"} stars from ${a.ratings} ratings, ${a.price}, v${a.version} updated ${a.updated}`,
    )
    .join("; ");
  return [
    `${label} (${f.domain})`,
    f.home.title && `Title: ${f.home.title}`,
    f.home.description && `Description: ${f.home.description}`,
    f.home.h1 && `Headline: ${f.home.h1}`,
    f.home.headings.length && `Sections: ${f.home.headings.slice(0, 10).join(" | ")}`,
    app && `Apps: ${app}`,
    f.socials.length &&
      `Social: ${f.socials.map((s) => `${s.platform}${s.followers != null ? ` ${s.followers}` : ""}`).join(", ")}`,
    f.jobs && `Open jobs: ${f.jobs.count} on ${f.jobs.board}`,
    f.feed &&
      `Blog/changelog: ${f.feed.last90} posts in 90 days, latest "${f.feed.posts[0]?.title}" ${f.feed.posts[0]?.date}`,
    f.hn?.length &&
      `Hacker News: ${f.hn.length} posts, best ${Math.max(...f.hn.map((h) => h.points))} points`,
    f.registered && `Domain registered ${f.registered}`,
    f.firstSeen && `First archived ${f.firstSeen}`,
    f.popularity && `Tranco popularity rank ${f.popularity}`,
  ]
    .filter(Boolean)
    .join("\n");
}

// ---------- the AI pass ----------

const RIVAL_SYSTEM = `You are a competitive analyst for a small startup. You get public facts about one competitor and about the startup. Search the web to fill in the rest. Public sources only; never invent numbers, URLs or reviews.

Reply with JSON only, one object:
- match: 0-100, how directly a buyer would compare the two (same audience, same job, similar price = high)
- threat: "high" | "medium" | "low"
- summary: one sentence, max 160 characters, how they compete with the startup
- product: {oneLiner (max 12 words), audience (max 8 words), platforms (["Mac","Windows","Web","iOS","Android",...]), features (4-6, max 6 words each), edge (max 14 words: what they do better than anyone)}
- pricing: {free (true/false/null), trial (like "7-day trial" or null), entry (cheapest paid plan in USD per month, number or null), plans ([{name, price}] max 4, price as written like "$12/mo"), url}
- listings: directories and launch sites where they are listed: [{site, url}] (Product Hunt, AlternativeTo, SaaSHub, G2, Capterra, There's An AI For That, Indie Hackers, Mac App Index, MacUpdate, Setapp, Futurepedia, etc.). Only with a real URL to their page. Max 12.
- reviews: [{site, rating (out of 5 or null), count (number or null), url}] from review sites, Product Hunt, Trustpilot, G2, Capterra, Reddit threads. Max 6.
- praise: 3 things users like (max 10 words each); complaints: 3 things users dislike (max 10 words each)
- social: [{platform, url, followers}] for X, LinkedIn, YouTube, Instagram, TikTok only, followers as a number or null if not shown
- news: what they did in the last 90 days: [{title (max 80 chars), url, date (YYYY-MM-DD), kind: launch|pricing|press|hiring|page|review}] max 6, newest first
- keywords: 6-8 searches they clearly target (from their titles, headings and pages)
- scores: for each of product, pricing, website, visibility, search, social, reviews, momentum: {you: 0-100, them: 0-100, why: max 90 characters}. Score both on the same scale using the facts. you = the startup.
- suggestions: 3 specific things the startup should do because of this competitor: [{category (one of the 8 above), text (max 120 characters, starts with a verb), url (source that shows why, optional)}]`;

interface AiRival {
  match?: number;
  threat?: string;
  summary?: string;
  product?: Partial<RivalProfile["product"]>;
  pricing?: Partial<RivalProfile["pricing"]>;
  listings?: { site: string; url: string }[];
  reviews?: { site: string; rating?: number | null; count?: number | null; url: string }[];
  praise?: string[];
  complaints?: string[];
  social?: { platform: string; url: string; followers?: number | null }[];
  news?: { title: string; url: string; date: string; kind: string }[];
  keywords?: string[];
  scores?: Partial<Record<Cat, Partial<Score>>>;
  suggestions?: { category: string; text: string; url?: string }[];
}

const clamp = (n: unknown) => Math.max(0, Math.min(100, Math.round(Number(n) || 0)));
const http = (u: unknown): u is string => typeof u === "string" && /^https?:\/\/\S+$/.test(u);

async function buildProfile(
  p: P,
  rival: { id: string; name: string; domain: string },
): Promise<{ profile: RivalProfile; facts: RivalFacts }> {
  const [facts, mine, profile, vis, gsc, scanState, theirScan] = await Promise.all([
    collectFacts(rival.name, rival.domain),
    ownFacts(p),
    jobState<ProductProfile>(p, "product_profile"),
    ownVisibility(p),
    googleQueries(p.id),
    siteScan(p.workspaceId, p.id),
    scanSite(rival.domain, {
      maxPages: 8,
      pageSpeedKey: process.env.SIGNALYST_PAGESPEED_KEY,
    }).catch(() => null),
  ]);
  void takeShot(`c-${rival.id}`, `https://${rival.domain}`);
  const me = profile?.items?.[0];
  const v = vis.v;
  const yourScan = scanState?.scan;
  const prompt = [
    `Today: ${new Date().toISOString().slice(0, 10)}`,
    "",
    "THE STARTUP",
    `${p.name} (${p.url})`,
    me && `What it is: ${me.oneLiner}. ${me.whatItDoes}`,
    me && `Pricing: ${me.pricing}`,
    me && `Strengths: ${me.strengths.join("; ")}`,
    me && `Gaps: ${me.gaps.join("; ")}`,
    factLines(mine, "Public facts"),
    yourScan &&
      `Site scan score ${yourScan.score}/100${yourScan.speed ? `, speed ${yourScan.speed.score}` : ""}`,
    v &&
      `Listed on: ${
        v.listings
          .filter((l) => l.listed)
          .map((l) => l.site)
          .join(", ") || "nothing found"
      }`,
    gsc?.length &&
      `Google (Search Console, top): ${gsc
        .slice(0, 10)
        .map((q) => `"${q.query}" #${q.position.toFixed(1)}`)
        .join(", ")}`,
    "",
    "THE COMPETITOR",
    `${rival.name} (${rival.domain})`,
    factLines(facts, "Public facts"),
    theirScan &&
      `Site scan score ${theirScan.score}/100${theirScan.speed ? `, speed ${theirScan.speed.score}` : ""}, ${theirScan.pages.length} pages checked`,
    facts.home.text && `Homepage text: ${facts.home.text.slice(0, 3000)}`,
    facts.pricing && `Pricing page (${facts.pricing.url}): ${facts.pricing.text.slice(0, 2500)}`,
    "",
    "Research the competitor now. JSON only.",
  ]
    .filter((x) => typeof x === "string" && x !== "")
    .join("\n");

  const ai = parseJson<AiRival>(
    await askAi(p.workspaceId, { system: RIVAL_SYSTEM, prompt, web: true, timeoutMs: 600_000 }),
  );

  // Check every URL the AI gave: keep pages that name the competitor, drop the rest.
  const needles = [rival.name, rival.domain];
  const listings = (ai.listings ?? []).filter((l) => l.site && http(l.url)).slice(0, 12);
  const reviews = (ai.reviews ?? []).filter((r) => r.site && http(r.url)).slice(0, 6);
  const news = (ai.news ?? []).filter((n) => n.title && http(n.url)).slice(0, 6);
  const checks = await pool(
    [...listings.map((l) => l.url), ...reviews.map((r) => r.url), ...news.map((n) => n.url)],
    5,
    (u) => checkLink(u, needles),
  );
  let i = 0;
  const proofOf = (): Proof | null => {
    const c = checks[i++];
    return c === "verified" ? "verified" : c === "blocked" ? "search" : null;
  };
  const keptListings = listings
    .map((l) => ({ site: l.site, url: l.url, proof: proofOf() }))
    .filter((l): l is RivalProfile["listings"][number] => l.proof !== null);
  const keptReviews = reviews
    .map((r) => ({
      site: r.site,
      rating: typeof r.rating === "number" ? r.rating : null,
      count: typeof r.count === "number" ? r.count : null,
      url: r.url,
      proof: proofOf(),
    }))
    .filter((r): r is RivalProfile["reviews"][number] => r.proof !== null);
  const keptNews = news
    .map((n) => ({
      ...n,
      date: /^\d{4}-\d{2}-\d{2}$/.test(n.date) ? n.date : "",
      proof: proofOf(),
    }))
    .filter((n): n is RivalProfile["news"][number] => n.proof !== null);

  // Facts from official APIs win over AI guesses.
  if (facts.apps.length)
    for (let n = keptReviews.length - 1; n >= 0; n--)
      if (/app store|apps\.apple\.com/i.test(`${keptReviews[n]?.site} ${keptReviews[n]?.url}`))
        keptReviews.splice(n, 1);
  for (const a of facts.apps)
    keptReviews.unshift({
      site: a.store,
      rating: a.rating,
      count: a.ratings,
      url: a.url,
      proof: "api",
    });
  if (facts.hn?.length && !keptListings.some((l) => /hacker news/i.test(l.site)))
    keptListings.unshift({ site: "Hacker News", url: facts.hn[0]?.url ?? "", proof: "api" });
  const social: SocialLink[] = [...facts.socials];
  for (const s of ai.social ?? []) {
    if (!http(s.url)) continue;
    const have = social.find((x) => x.platform.toLowerCase() === s.platform.toLowerCase());
    if (have && have.followers == null && typeof s.followers === "number")
      Object.assign(have, { followers: s.followers, proof: "search" });
    else if (!have)
      social.push({
        platform: s.platform,
        url: s.url,
        followers: typeof s.followers === "number" ? s.followers : null,
        proof: "search",
      });
  }

  const scores = Object.fromEntries(
    CATS.map((c) => {
      const s = ai.scores?.[c];
      return [c, { you: clamp(s?.you), them: clamp(s?.them), why: (s?.why ?? "").slice(0, 140) }];
    }),
  ) as Record<Cat, Score>;
  // Measured the same way on both sides: trust the scan over the AI.
  if (theirScan && yourScan)
    scores.website = {
      you: yourScan.score,
      them: theirScan.score,
      why: `Site scan: you ${yourScan.score}, them ${theirScan.score} (speed, SEO, AI readiness)`,
    };

  const threat = ["high", "medium", "low"].includes(ai.threat ?? "")
    ? (ai.threat as RivalProfile["threat"])
    : "medium";
  const { text: _t, ...home } = facts.home;
  const profileOut: RivalProfile = {
    checkedAt: new Date().toISOString(),
    match: clamp(ai.match),
    threat,
    summary: (ai.summary ?? "").slice(0, 200),
    product: {
      oneLiner: ai.product?.oneLiner ?? facts.home.description ?? "",
      audience: ai.product?.audience ?? "",
      platforms: (ai.product?.platforms ?? []).slice(0, 6),
      features: (ai.product?.features ?? []).slice(0, 6),
      edge: ai.product?.edge ?? "",
    },
    pricing: {
      free: typeof ai.pricing?.free === "boolean" ? ai.pricing.free : null,
      trial: ai.pricing?.trial ?? null,
      entry: typeof ai.pricing?.entry === "number" ? ai.pricing.entry : null,
      plans: (ai.pricing?.plans ?? []).slice(0, 4),
      url: http(ai.pricing?.url) ? ai.pricing?.url : facts.pricing?.url,
    },
    listings: keptListings,
    reviews: keptReviews,
    praise: (ai.praise ?? []).slice(0, 3),
    complaints: (ai.complaints ?? []).slice(0, 3),
    social,
    news: keptNews,
    keywords: (ai.keywords ?? []).slice(0, 8),
    scores,
    suggestions: (ai.suggestions ?? [])
      .filter((s) => s.text)
      .slice(0, 3)
      .map((s) => ({
        category: (CATS as readonly string[]).includes(s.category)
          ? (s.category as Cat)
          : "product",
        text: s.text.slice(0, 160),
        url: http(s.url) ? s.url : undefined,
      })),
    site: theirScan
      ? { score: theirScan.score, speed: theirScan.speed?.score, pages: theirScan.pages.length }
      : undefined,
    facts: {
      ...facts,
      home,
      pricingUrl: facts.pricing?.url,
      pricing: undefined,
    } as RivalProfile["facts"],
  };
  return { profile: profileOut, facts };
}

// ---------- monitoring: what changed since the last pull ----------

type Ev = Parameters<typeof addCompetitorEvents>[1][number];

function diff(p: P, cid: string, prev: RivalProfile | undefined, next: RivalProfile): Ev[] {
  const today = next.checkedAt.slice(0, 10);
  const out: Ev[] = [];
  const add = (
    kind: Ev["kind"],
    title: string,
    url: string | null | undefined,
    importance: Ev["importance"] = "medium",
    note: string | null = null,
    date = today,
  ) =>
    out.push({
      workspaceId: p.workspaceId,
      projectId: p.id,
      competitorId: cid,
      kind,
      title: title.slice(0, 140),
      note,
      url: url ?? null,
      importance,
      occurredAt: date || today,
    });
  const recent = new Date(Date.now() - (prev ? 30 : 90) * 86400_000).toISOString().slice(0, 10);

  // Things with their own date: news, blog posts, HN posts.
  for (const n of next.news)
    if (!prev?.news.some((o) => o.url === n.url) && (!n.date || n.date >= recent))
      add(
        (["launch", "pricing", "press", "hiring", "page", "review"].includes(n.kind)
          ? n.kind
          : "press") as Ev["kind"],
        n.title,
        n.url,
        n.kind === "launch" || n.kind === "pricing" ? "high" : "medium",
        null,
        n.date,
      );
  for (const post of next.facts.feed?.posts ?? [])
    if (!prev?.facts.feed?.posts.some((o) => o.url === post.url) && post.date >= recent)
      add("page", `New post: ${post.title}`, post.url, "low", null, post.date);
  for (const h of next.facts.hn ?? [])
    if (!prev?.facts.hn?.some((o) => o.url === h.url) && h.date >= recent)
      add(
        "press",
        `On Hacker News: ${h.title} (${h.points} points)`,
        h.url,
        h.points > 50 ? "high" : "low",
        null,
        h.date,
      );

  if (!prev) return out;

  // Differences between two pulls.
  const a = prev.pricing.entry;
  const b = next.pricing.entry;
  if (a != null && b != null && a !== b)
    add(
      "pricing",
      `Cheapest plan ${b > a ? "up" : "down"}: $${a} → $${b}/mo`,
      next.pricing.url,
      "high",
    );
  for (const l of next.listings)
    if (!prev.listings.some((o) => o.site.toLowerCase() === l.site.toLowerCase()))
      add("listing", `Now listed on ${l.site}`, l.url, "medium");
  for (const app of next.facts.apps) {
    const old = prev.facts.apps.find((o) => o.url === app.url);
    if (!old) continue;
    if (app.version && old.version && app.version !== old.version)
      add("launch", `Shipped ${app.name} ${app.version} on the ${app.store}`, app.url, "medium");
    if (app.ratings - old.ratings >= 5 || (app.rating ?? 0) !== (old.rating ?? 0))
      add(
        "review",
        `${app.store}: ${old.rating ?? "–"} → ${app.rating ?? "–"} stars, +${app.ratings - old.ratings} ratings`,
        app.url,
        "low",
      );
  }
  const j0 = prev.facts.jobs?.count;
  const j1 = next.facts.jobs?.count;
  if (j0 != null && j1 != null && Math.abs(j1 - j0) >= 2)
    add("hiring", `Open roles ${j0} → ${j1}`, next.facts.jobs?.url, j1 > j0 ? "medium" : "low");
  for (const s of next.social) {
    const o = prev.social.find((x) => x.platform === s.platform);
    if (o?.followers && s.followers && Math.abs(s.followers - o.followers) / o.followers >= 0.05)
      add(
        "social",
        `${s.platform} followers ${o.followers.toLocaleString()} → ${s.followers.toLocaleString()}`,
        s.url,
        "low",
      );
  }
  if (prev.site && next.site && Math.abs(next.site.score - prev.site.score) >= 5)
    add(
      "seo",
      `Site scan score ${prev.site.score} → ${next.site.score}`,
      `https://${next.facts.domain}`,
      "low",
    );
  if (Math.abs(next.match - prev.match) >= 10)
    add(
      "rank",
      `Match ${next.match > prev.match ? "up" : "down"} ${prev.match} → ${next.match}: ${next.match > prev.match ? "closer" : "further"} competitor`,
      null,
      "medium",
    );
  return out;
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0);

export function overall(s: Record<Cat, Score>) {
  const you = avg(CATS.map((c) => s[c].you));
  const them = avg(CATS.map((c) => s[c].them));
  return { you: Math.round(you), them: Math.round(them), gap: Math.round(you - them) };
}

/** Pull (or re-pull) one competitor. Runs in the background. */
export async function pullRival(p: P, rival: { id: string; name: string; domain: string }) {
  if (running.has(rival.id) || !(await aiStatus(p.workspaceId)).ready) return;
  running.add(rival.id);
  const k = key(rival.id);
  const prev = await getSetting<RivalState | null>(db(), p.workspaceId, k);
  const startedAt = new Date().toISOString();
  await setSetting(db(), p.workspaceId, k, {
    ...prev,
    status: "running",
    startedAt,
    error: undefined,
  });
  try {
    const { profile } = await buildProfile(p, rival);
    const events = diff(p, rival.id, prev?.profile, profile);
    await addCompetitorEvents(db(), events);
    const today = profile.checkedAt.slice(0, 10);
    const o = overall(profile.scores);
    const metrics: [string, number | null | undefined][] = [
      ["match", profile.match],
      ["price.entry", profile.pricing.entry],
      ["jobs.open", profile.facts.jobs?.count],
      ["listings", profile.listings.length],
      ["site.score", profile.site?.score],
      ["score.them", o.them],
      ["score.you", o.you],
      ["app.ratings", profile.facts.apps[0]?.ratings],
      ["app.rating", profile.facts.apps[0]?.rating],
      ["social.followers", profile.social.reduce((s, x) => s + (x.followers ?? 0), 0) || null],
    ];
    for (const [metric, value] of metrics)
      if (typeof value === "number")
        await setCompetitorMetric(db(), {
          workspaceId: p.workspaceId,
          competitorId: rival.id,
          metric,
          date: today,
          value,
        });
    await setSetting(db(), p.workspaceId, k, {
      status: "done",
      startedAt,
      finishedAt: new Date().toISOString(),
      profile,
    } satisfies RivalState);
  } catch (err) {
    await setSetting(db(), p.workspaceId, k, {
      ...prev,
      status: "error",
      startedAt,
      error: err instanceof Error ? err.message.slice(0, 300) : String(err),
    });
  } finally {
    running.delete(rival.id);
  }
}

/** After discovery: track and pull the 2 closest matches if nothing is pulled yet. */
export async function autoPullTop(p: P, found: FoundCompetitor[]) {
  const tracked = await listCompetitors(db(), p.id);
  const states = await Promise.all(tracked.map((t) => rivalState(p.workspaceId, t.id)));
  if (states.some((s) => s?.profile || s?.status === "running")) return;
  const top = [...found].sort((a, b) => (b.match ?? 0) - (a.match ?? 0)).slice(0, 2);
  const rows = [];
  for (const c of top) {
    const have = tracked.find((t) => t.domain === c.domain);
    rows.push(
      have ??
        (await addCompetitor(db(), {
          workspaceId: p.workspaceId,
          projectId: p.id,
          name: c.name,
          domain: c.domain,
        })),
    );
  }
  for (const r of rows) await pullRival(p, r);
}

/** Weekly re-pull of every competitor that has been pulled before. */
export async function refreshStale(p: P, maxAgeDays = 7, limit = 3) {
  const rivals = await listCompetitors(db(), p.id);
  let n = 0;
  for (const r of rivals) {
    if (n >= limit) break;
    const s = await rivalState(p.workspaceId, r.id);
    if (!s?.profile || s.status === "running") continue;
    if (Date.now() - Date.parse(s.profile.checkedAt) < maxAgeDays * 86400_000) continue;
    n++;
    await pullRival(p, r);
  }
}
