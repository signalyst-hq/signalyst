import "server-only";
import { type HnPost, hnPosts } from "@/lib/web-checks";

/**
 * Public facts about any product's website, from the page itself and free official
 * APIs. The same collector runs for you and for each competitor, so both sides of
 * a comparison are measured the same way. No logins, no bot checks, no scraping
 * of sites that forbid it (LinkedIn, G2, Capterra).
 */

const UA = "SignalystBot/0.1 (competitor check)";

export interface SocialLink {
  platform: string;
  url: string;
  handle?: string;
  followers?: number | null;
  /** api = counted by the platform's public API; search = AI estimate; link = found on their site. */
  proof: "api" | "search" | "link";
}

export interface AppListing {
  store: "App Store" | "Mac App Store";
  name: string;
  url: string;
  rating: number | null;
  ratings: number;
  price: string;
  version?: string;
  updated?: string;
}

export interface FeedPost {
  title: string;
  url: string;
  date: string;
}

export interface RivalFacts {
  domain: string;
  checkedAt: string;
  home: {
    ok: boolean;
    title?: string;
    description?: string;
    h1?: string;
    headings: string[];
    text: string;
  };
  pricing?: { url: string; text: string };
  socials: SocialLink[];
  apps: AppListing[];
  jobs?: { count: number; board: string; url: string; titles: string[] };
  feed?: { url: string; posts: FeedPost[]; last90: number };
  hn: HnPost[] | null;
  /** Domain registered (RDAP), first archived (Wayback). */
  registered?: string;
  firstSeen?: string;
  /** Tranco top-sites rank: lower is more popular. */
  popularity?: number;
}

const strip = (html: string) =>
  html
    .replace(
      /<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<noscript[\s\S]*?<\/noscript>/gi,
      " ",
    )
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();

const decode = (s: string) =>
  s
    .replace(/&amp;/g, "&")
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .trim();

async function get(url: string, ms = 12000): Promise<{ ok: boolean; url: string; body: string }> {
  try {
    const res = await fetch(url, {
      headers: { "user-agent": UA, accept: "text/html,application/json,*/*" },
      redirect: "follow",
      signal: AbortSignal.timeout(ms),
    });
    return { ok: res.ok, url: res.url || url, body: res.ok ? await res.text() : "" };
  } catch {
    return { ok: false, url, body: "" };
  }
}

async function json<T>(url: string, ms = 12000): Promise<T | null> {
  try {
    const res = await fetch(url, {
      headers: { "user-agent": UA, accept: "application/json" },
      signal: AbortSignal.timeout(ms),
    });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

const SOCIAL: [RegExp, string][] = [
  [/^https?:\/\/(www\.)?(x|twitter)\.com\/(?!intent|share|home)([\w]{2,30})\/?$/i, "X"],
  [/^https?:\/\/(www\.)?linkedin\.com\/(company|in|showcase)\/[\w-]+/i, "LinkedIn"],
  [
    /^https?:\/\/(www\.)?youtube\.com\/(@[\w.-]+|c\/[\w-]+|channel\/[\w-]+|user\/[\w-]+)/i,
    "YouTube",
  ],
  [/^https?:\/\/(www\.)?github\.com\/[\w-]+(\/[\w.-]+)?\/?$/i, "GitHub"],
  [/^https?:\/\/(www\.)?(discord\.gg|discord\.com\/invite)\/[\w-]+/i, "Discord"],
  [/^https?:\/\/(www\.)?instagram\.com\/[\w.]+\/?$/i, "Instagram"],
  [/^https?:\/\/(www\.)?tiktok\.com\/@[\w.]+/i, "TikTok"],
  [/^https?:\/\/(www\.)?facebook\.com\/[\w.-]+\/?$/i, "Facebook"],
  [/^https?:\/\/bsky\.app\/profile\/[\w.-]+/i, "Bluesky"],
  [/^https?:\/\/(www\.)?reddit\.com\/r\/[\w]+/i, "Reddit"],
  [/^https?:\/\/(www\.)?threads\.net\/@[\w.]+/i, "Threads"],
  [/^https?:\/\/(www\.)?producthunt\.com\/(products|posts)\/[\w-]+/i, "Product Hunt"],
];

function links(html: string, base: string): string[] {
  const out = new Set<string>();
  for (const m of html.matchAll(/href=["']([^"'#]+)["']/gi)) {
    try {
      out.add(new URL(decode(m[1] ?? ""), base).toString());
    } catch {
      // bad href
    }
  }
  return [...out];
}

function parseHome(html: string, base: string) {
  const pick = (re: RegExp) => {
    const m = re.exec(html)?.[1];
    return m ? decode(strip(m)).slice(0, 300) : undefined;
  };
  const headings = [...html.matchAll(/<h[23][^>]*>([\s\S]*?)<\/h[23]>/gi)]
    .map((m) => decode(strip(m[1] ?? "")))
    .filter((h) => h.length > 3 && h.length < 120)
    .slice(0, 15);
  const all = links(html, base);
  const socials: SocialLink[] = [];
  const seen = new Set<string>();
  for (const url of all)
    for (const [re, platform] of SOCIAL)
      if (re.test(url) && !seen.has(platform)) {
        seen.add(platform);
        socials.push({ platform, url: url.replace(/\?.*$/, ""), proof: "link" });
      }
  const rss = /<link[^>]+type=["']application\/(rss|atom)\+xml["'][^>]*>/i.exec(html)?.[0];
  const rssHref = rss ? /href=["']([^"']+)["']/i.exec(rss)?.[1] : undefined;
  const host = new URL(base).hostname;
  const same = (u: string) => {
    try {
      return new URL(u).hostname.replace(/^www\./, "") === host.replace(/^www\./, "");
    } catch {
      return false;
    }
  };
  return {
    title: pick(/<title[^>]*>([\s\S]*?)<\/title>/i),
    description: decode(
      /<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i.exec(html)?.[1] ??
        /<meta[^>]+content=["']([^"']*)["'][^>]+name=["']description["']/i.exec(html)?.[1] ??
        "",
    ).slice(0, 300),
    h1: pick(/<h1[^>]*>([\s\S]*?)<\/h1>/i),
    headings,
    text: strip(html).slice(0, 5000),
    socials,
    feed: rssHref ? new URL(decode(rssHref), base).toString() : undefined,
    pricing: all.find(
      (u) => same(u) && /\/(pricing|plans|buy|purchase)\/?$/i.test(new URL(u).pathname),
    ),
    careers: all.find((u) => /\/(careers|jobs|join-us|hiring)\/?$/i.test(u)),
    appIds: [
      ...new Set(
        all
          .map((u) => /apps\.apple\.com\/.*\/id(\d{6,})/.exec(u)?.[1])
          .filter((x): x is string => Boolean(x)),
      ),
    ],
  };
}

// ---------- free official APIs ----------

interface ItunesApp {
  trackName: string;
  trackViewUrl: string;
  averageUserRating?: number;
  userRatingCount?: number;
  formattedPrice?: string;
  version?: string;
  currentVersionReleaseDate?: string;
  sellerUrl?: string;
  kind?: string;
}

function toApp(a: ItunesApp): AppListing {
  return {
    store: a.kind === "mac-software" ? "Mac App Store" : "App Store",
    name: a.trackName,
    url: a.trackViewUrl.replace(/\?.*$/, ""),
    rating: a.averageUserRating ? Math.round(a.averageUserRating * 10) / 10 : null,
    ratings: a.userRatingCount ?? 0,
    price: a.formattedPrice ?? "",
    version: a.version,
    updated: a.currentVersionReleaseDate?.slice(0, 10),
  };
}

/** Apple's public iTunes Search API: rating, rating count, price, last update. */
export async function appStore(ids: string[], name: string, domain: string): Promise<AppListing[]> {
  if (ids.length) {
    const r = await json<{ results: ItunesApp[] }>(
      `https://itunes.apple.com/lookup?id=${ids.slice(0, 4).join(",")}&country=us`,
    );
    if (r?.results.length) return r.results.map(toApp);
  }
  const root = domain.replace(/^www\./, "").split(".")[0] ?? "";
  const found: AppListing[] = [];
  for (const entity of ["macSoftware", "software"]) {
    const r = await json<{ results: ItunesApp[] }>(
      `https://itunes.apple.com/search?term=${encodeURIComponent(name)}&entity=${entity}&limit=8&country=us`,
    );
    const hit = r?.results.find(
      (a) =>
        (a.sellerUrl ?? "").includes(root) ||
        a.trackName.toLowerCase().split(/[\s:–-]/)[0] === name.toLowerCase().split(" ")[0],
    );
    if (hit && (hit.sellerUrl ?? "").includes(root)) found.push(toApp(hit));
  }
  return found;
}

/** Public job boards that publish JSON: Greenhouse, Lever, Ashby. */
async function jobBoards(name: string, domain: string): Promise<RivalFacts["jobs"]> {
  const slugs = [
    ...new Set([
      domain.replace(/^www\./, "").split(".")[0] ?? "",
      name.toLowerCase().replace(/[^a-z0-9]/g, ""),
    ]),
  ].filter(Boolean);
  for (const s of slugs) {
    const gh = await json<{ jobs: { title: string }[] }>(
      `https://boards-api.greenhouse.io/v1/boards/${s}/jobs`,
    );
    if (gh?.jobs)
      return {
        count: gh.jobs.length,
        board: "Greenhouse",
        url: `https://boards.greenhouse.io/${s}`,
        titles: gh.jobs.slice(0, 6).map((j) => j.title),
      };
    const lv = await json<{ text: string }[]>(`https://api.lever.co/v0/postings/${s}?mode=json`);
    if (Array.isArray(lv) && lv.length)
      return {
        count: lv.length,
        board: "Lever",
        url: `https://jobs.lever.co/${s}`,
        titles: lv.slice(0, 6).map((j) => j.text),
      };
    const ab = await json<{ jobs: { title: string }[] }>(
      `https://api.ashbyhq.com/posting-api/job-board/${s}`,
    );
    if (ab?.jobs)
      return {
        count: ab.jobs.length,
        board: "Ashby",
        url: `https://jobs.ashbyhq.com/${s}`,
        titles: ab.jobs.slice(0, 6).map((j) => j.title),
      };
  }
  return undefined;
}

async function readFeed(url: string): Promise<RivalFacts["feed"]> {
  const r = await get(url);
  if (!r.ok) return undefined;
  const items = [...r.body.matchAll(/<(item|entry)[\s>][\s\S]*?<\/\1>/gi)].map((m) => m[0]);
  const posts = items
    .map((it) => {
      const title = decode(
        strip(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(it)?.[1] ?? "").replace(
          /^<!\[CDATA\[|\]\]>$/g,
          "",
        ),
      );
      const link =
        /<link[^>]*href=["']([^"']+)["']/i.exec(it)?.[1] ??
        strip(/<link[^>]*>([\s\S]*?)<\/link>/i.exec(it)?.[1] ?? "");
      const raw = /<(pubDate|published|updated|dc:date)[^>]*>([\s\S]*?)<\/\1>/i.exec(it)?.[2] ?? "";
      const t = Date.parse(strip(raw));
      return {
        title,
        url: decode(link),
        date: Number.isNaN(t) ? "" : new Date(t).toISOString().slice(0, 10),
      };
    })
    .filter((p) => p.title && p.url && p.date)
    .sort((a, b) => b.date.localeCompare(a.date));
  if (!posts.length) return undefined;
  const cutoff = new Date(Date.now() - 90 * 86400_000).toISOString().slice(0, 10);
  return { url, posts: posts.slice(0, 5), last90: posts.filter((p) => p.date >= cutoff).length };
}

async function socialCounts(socials: SocialLink[]) {
  await Promise.all(
    socials.map(async (s) => {
      if (s.platform === "GitHub") {
        const path = new URL(s.url).pathname.split("/").filter(Boolean);
        if (path.length >= 2) {
          const r = await json<{ stargazers_count: number }>(
            `https://api.github.com/repos/${path[0]}/${path[1]}`,
          );
          if (r)
            Object.assign(s, {
              followers: r.stargazers_count,
              handle: `${path[0]}/${path[1]} ★`,
              proof: "api",
            });
        } else if (path[0]) {
          const r = await json<{ followers: number; public_repos: number }>(
            `https://api.github.com/users/${path[0]}`,
          );
          if (r) Object.assign(s, { followers: r.followers, handle: path[0], proof: "api" });
        }
      } else if (s.platform === "Bluesky") {
        const h = /profile\/([\w.-]+)/.exec(s.url)?.[1];
        const r = h
          ? await json<{ followersCount: number }>(
              `https://public.api.bsky.app/xrpc/app.bsky.actor.getProfile?actor=${h}`,
            )
          : null;
        if (r) Object.assign(s, { followers: r.followersCount, handle: h, proof: "api" });
      } else if (s.platform === "Discord") {
        const code = /\/([\w-]+)\/?$/.exec(s.url)?.[1];
        const r = code
          ? await json<{ approximate_member_count: number }>(
              `https://discord.com/api/v10/invites/${code}?with_counts=true`,
            )
          : null;
        if (r) Object.assign(s, { followers: r.approximate_member_count, proof: "api" });
      }
    }),
  );
}

async function registered(domain: string) {
  const r = await json<{ events?: { eventAction: string; eventDate: string }[] }>(
    `https://rdap.org/domain/${domain}`,
  );
  return r?.events?.find((e) => e.eventAction === "registration")?.eventDate?.slice(0, 10);
}

async function firstSeen(domain: string) {
  const r = await json<{ archived_snapshots?: { closest?: { timestamp: string } } }>(
    `https://archive.org/wayback/available?url=${domain}&timestamp=19960101`,
    15000,
  );
  const t = r?.archived_snapshots?.closest?.timestamp;
  return t ? `${t.slice(0, 4)}-${t.slice(4, 6)}-${t.slice(6, 8)}` : undefined;
}

async function popularity(domain: string) {
  const r = await json<{ ranks?: { rank: number }[] }>(
    `https://tranco-list.eu/api/ranks/domain/${domain}`,
  );
  return r?.ranks?.[0]?.rank;
}

/** Everything public about one product. Takes 5–20 s; every lookup may fail on its own. */
export async function collectFacts(name: string, domainOrUrl: string): Promise<RivalFacts> {
  const domain = domainOrUrl
    .replace(/^https?:\/\//, "")
    .replace(/\/.*$/, "")
    .replace(/^www\./, "")
    .toLowerCase();
  const homeRes = await get(`https://${domain}`, 15000);
  const base = homeRes.url || `https://${domain}`;
  const h = homeRes.ok ? parseHome(homeRes.body, base) : null;
  const [pricing, apps, jobs, feed, hn, reg, seen, pop] = await Promise.all([
    (async () => {
      const urls = [h?.pricing, `https://${domain}/pricing`].filter((u): u is string => !!u);
      for (const u of [...new Set(urls)]) {
        const r = await get(u);
        if (r.ok) return { url: r.url, text: strip(r.body).slice(0, 3500) };
      }
      return undefined;
    })(),
    appStore(h?.appIds ?? [], name, domain),
    jobBoards(name, domain),
    h?.feed
      ? readFeed(h.feed)
      : readFeed(`https://${domain}/rss.xml`).then((f) => f ?? readFeed(`https://${domain}/feed`)),
    hnPosts(domain, name),
    registered(domain),
    firstSeen(domain),
    popularity(domain),
  ]);
  const socials = h?.socials ?? [];
  await socialCounts(socials);
  return {
    domain,
    checkedAt: new Date().toISOString(),
    home: {
      ok: Boolean(h),
      title: h?.title,
      description: h?.description,
      h1: h?.h1,
      headings: h?.headings ?? [],
      text: h?.text ?? "",
    },
    pricing,
    socials,
    apps,
    jobs,
    feed,
    hn,
    registered: reg,
    firstSeen: seen,
    popularity: pop,
  };
}
