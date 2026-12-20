/**
 * Site scan: reads a public website the way search engines and AI assistants do
 * and turns it into a short list of checks. No keys, no browser, plain fetch.
 * Reads robots.txt, the sitemap, up to MAX_PAGES pages, llms.txt and (optionally)
 * Google PageSpeed. Respects robots.txt for its own user agent.
 */

export type ScanGroup = "search" | "ai" | "speed" | "trust";
export type ScanStatus = "pass" | "warn" | "fail" | "info";

export interface ScanCheck {
  id: string;
  group: ScanGroup;
  label: string;
  status: ScanStatus;
  detail: string;
  fix?: string;
  /** Example pages this check is about (max 8). */
  pages?: string[];
}

export interface ScanPage {
  url: string;
  status: number;
  ms: number;
  title?: string;
  description?: string;
  h1: number;
  canonical?: string;
  noindex: boolean;
  words: number;
  schema: string[];
  imagesNoAlt: number;
}

export interface ScanTool {
  id: string;
  name: string;
  /** Signalyst source that can read this tool's data, if any. */
  source?: string;
  detail?: string;
}

export interface SiteScan {
  url: string;
  host: string;
  startedAt: string;
  finishedAt: string;
  score: number;
  groups: Record<ScanGroup, number>;
  checks: ScanCheck[];
  pages: ScanPage[];
  tools: ScanTool[];
  speed?: { score: number; lcp?: number; cls?: number; tbt?: number };
  aiBots: { name: string; owner: string; allowed: boolean }[];
}

export const MAX_PAGES = 40;
const UA = "SignalystBot/0.1 (site scan)";

// ---------- fetching ----------

async function get(url: string, timeoutMs = 15000) {
  const t0 = Date.now();
  try {
    const res = await fetch(url, {
      headers: { "user-agent": UA, accept: "text/html,application/xml,text/plain,*/*" },
      redirect: "follow",
      signal: AbortSignal.timeout(timeoutMs),
    });
    const text = await res.text();
    return {
      ok: res.ok,
      status: res.status,
      text,
      headers: res.headers,
      url: res.url,
      ms: Date.now() - t0,
    };
  } catch {
    return { ok: false, status: 0, text: "", headers: new Headers(), url, ms: Date.now() - t0 };
  }
}

async function pool<T, R>(items: T[], n: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, items.length) }, async () => {
      while (i < items.length) {
        const k = i++;
        out[k] = await fn(items[k] as T);
      }
    }),
  );
  return out;
}

// ---------- robots.txt ----------

interface RobotsGroup {
  agents: string[];
  allow: string[];
  disallow: string[];
}

export function parseRobots(txt: string): { groups: RobotsGroup[]; sitemaps: string[] } {
  const groups: RobotsGroup[] = [];
  const sitemaps: string[] = [];
  let cur: RobotsGroup | null = null;
  let lastWasAgent = false;
  for (const raw of txt.split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, "").trim();
    const m = /^([a-z-]+)\s*:\s*(.*)$/i.exec(line);
    if (!m) continue;
    const key = (m[1] ?? "").toLowerCase();
    const val = (m[2] ?? "").trim();
    if (key === "sitemap") {
      sitemaps.push(val);
      continue;
    }
    if (key === "user-agent") {
      if (!cur || !lastWasAgent) {
        cur = { agents: [], allow: [], disallow: [] };
        groups.push(cur);
      }
      cur.agents.push(val.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (!cur) continue;
    if (key === "allow") cur.allow.push(val);
    if (key === "disallow" && val) cur.disallow.push(val);
  }
  return { groups, sitemaps };
}

/** Is the site root closed to this crawler? (Disallow: / without Allow: /) */
export function robotsBlocksRoot(groups: RobotsGroup[], agent: string): boolean {
  const a = agent.toLowerCase();
  const g =
    groups.find((x) => x.agents.some((n) => n !== "*" && a.includes(n))) ??
    groups.find((x) => x.agents.includes("*"));
  if (!g) return false;
  return g.disallow.includes("/") && !g.allow.includes("/");
}

function robotsAllowsPath(groups: RobotsGroup[], path: string): boolean {
  const g =
    groups.find((x) => x.agents.some((n) => n.startsWith("signalyst"))) ??
    groups.find((x) => x.agents.includes("*"));
  if (!g) return true;
  const longest = (rules: string[]) =>
    Math.max(
      -1,
      ...rules.filter((r) => path.startsWith(r.replace(/\*.*$/, ""))).map((r) => r.length),
    );
  return longest(g.allow) >= longest(g.disallow);
}

export const AI_BOTS = [
  { name: "GPTBot", owner: "OpenAI (training)" },
  { name: "OAI-SearchBot", owner: "ChatGPT search" },
  { name: "ChatGPT-User", owner: "ChatGPT browsing" },
  { name: "ClaudeBot", owner: "Anthropic (training)" },
  { name: "Claude-SearchBot", owner: "Claude search" },
  { name: "PerplexityBot", owner: "Perplexity" },
  { name: "Google-Extended", owner: "Gemini" },
  { name: "Applebot-Extended", owner: "Apple Intelligence" },
];

// ---------- HTML ----------

const attr = (tag: string, name: string) =>
  new RegExp(`${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, "i").exec(tag)?.slice(2).find(Boolean);

function metaContent(html: string, key: string): string | undefined {
  for (const m of html.matchAll(/<meta\b[^>]*>/gi)) {
    const tag = m[0];
    const n = attr(tag, "name") ?? attr(tag, "property");
    if (n?.toLowerCase() === key) return attr(tag, "content")?.trim();
  }
  return undefined;
}

const NAMED: Record<string, string> = {
  amp: "&",
  quot: '"',
  apos: "'",
  lt: "<",
  gt: ">",
  nbsp: " ",
  ndash: "–",
  mdash: "—",
  hellip: "…",
  rsquo: "’",
  lsquo: "‘",
  rdquo: "”",
  ldquo: "“",
  middot: "·",
  copy: "©",
  reg: "®",
  trade: "™",
};

/** Text as a reader sees it: entities decoded (&#x27; &#39; &amp; …), spaces collapsed. */
export const decode = (s: string) =>
  s
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(Number.parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z]+);/gi, (m, n: string) => NAMED[n.toLowerCase()] ?? m)
    .replace(/\s+/g, " ")
    .trim();

export function parsePage(url: string, status: number, ms: number, html: string): ScanPage {
  const title = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1];
  const canonicalTag = /<link\b[^>]*rel\s*=\s*["']canonical["'][^>]*>/i.exec(html)?.[0];
  const robots = metaContent(html, "robots") ?? "";
  const schema: string[] = [];
  for (const m of html.matchAll(
    /<script[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
  )) {
    for (const t of (m[1] ?? "").matchAll(/"@type"\s*:\s*(?:"([^"]+)"|\[([^\]]+)\])/g)) {
      const types = t[1] ? [t[1]] : (t[2] ?? "").split(",").map((x) => x.replace(/["\s]/g, ""));
      for (const x of types) if (x && !schema.includes(x)) schema.push(x);
    }
  }
  const body = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ");
  const words = decode(body)
    .split(" ")
    .filter((w) => /[a-z0-9]/i.test(w)).length;
  const imgs = [...html.matchAll(/<img\b[^>]*>/gi)].map((m) => m[0]);
  return {
    url,
    status,
    ms,
    title: title ? decode(title) : undefined,
    description: metaContent(html, "description"),
    h1: (html.match(/<h1[\s>]/gi) ?? []).length,
    canonical: canonicalTag ? attr(canonicalTag, "href") : undefined,
    noindex: /noindex/i.test(robots),
    words,
    schema,
    imagesNoAlt: imgs.filter((t) => !/\balt\s*=/i.test(t)).length,
  };
}

function sameSiteLinks(html: string, base: URL): string[] {
  const out = new Set<string>();
  for (const m of html.matchAll(/<a\b[^>]*href\s*=\s*["']([^"'#]+)["']/gi)) {
    try {
      const u = new URL(m[1] ?? "", base);
      if (u.host !== base.host || !/^https?:$/.test(u.protocol)) continue;
      if (/\.(png|jpe?g|gif|svg|webp|pdf|zip|dmg|exe|mp4|mp3|xml|txt)$/i.test(u.pathname)) continue;
      u.hash = "";
      u.search = "";
      out.add(u.toString());
    } catch {
      // bad href
    }
  }
  return [...out];
}

// ---------- tools found on the site ----------

const TOOLS: { id: string; name: string; source?: string; re: RegExp }[] = [
  {
    id: "ga4",
    name: "Google Analytics 4",
    source: "ga4",
    re: /\bG-[A-Z0-9]{6,12}\b|googletagmanager\.com\/gtag/,
  },
  { id: "gtm", name: "Google Tag Manager", re: /\bGTM-[A-Z0-9]{4,10}\b/ },
  {
    id: "cloudflare",
    name: "Cloudflare Web Analytics",
    source: "cloudflare",
    re: /static\.cloudflareinsights\.com|cf-beacon/,
  },
  { id: "amplitude", name: "Amplitude", source: "amplitude", re: /amplitude\.com|@amplitude\//i },
  { id: "posthog", name: "PostHog", source: "posthog", re: /posthog/i },
  {
    id: "stripe",
    name: "Stripe",
    source: "stripe",
    re: /js\.stripe\.com|buy\.stripe\.com|checkout\.stripe\.com/,
  },
  { id: "sentry", name: "Sentry", source: "sentry", re: /sentry(-cdn)?\.io|@sentry\//i },
  { id: "plausible", name: "Plausible", re: /plausible\.io\/js/ },
  { id: "clarity", name: "Microsoft Clarity", re: /clarity\.ms/ },
  { id: "hotjar", name: "Hotjar", re: /static\.hotjar\.com/ },
  { id: "metapixel", name: "Meta Pixel", re: /connect\.facebook\.net\/[^"']*fbevents/ },
  { id: "gads", name: "Google Ads", re: /\bAW-\d{6,}\b/ },
  { id: "linkedin", name: "LinkedIn Insight", re: /snap\.licdn\.com/ },
  { id: "intercom", name: "Intercom", re: /widget\.intercom\.io/ },
  { id: "crisp", name: "Crisp", re: /client\.crisp\.chat/ },
  { id: "lemonsqueezy", name: "Lemon Squeezy", re: /lemonsqueezy\.com/ },
  { id: "razorpay", name: "Razorpay", re: /checkout\.razorpay\.com/ },
  { id: "nextjs", name: "Next.js", re: /\/_next\/static\// },
];

function detectTools(blob: string, headers: Headers): ScanTool[] {
  const found: ScanTool[] = [];
  for (const t of TOOLS) {
    const m = t.re.exec(blob);
    if (m)
      found.push({
        id: t.id,
        name: t.name,
        source: t.source,
        detail: t.id === "ga4" && /^G-/.test(m[0]) ? m[0] : undefined,
      });
  }
  const server = `${headers.get("server") ?? ""} ${headers.get("cf-ray") ? "cloudflare" : ""}`;
  if (/cloudflare/i.test(server) && !found.some((t) => t.id === "cloudflare"))
    found.push({ id: "cloudflare-cdn", name: "Cloudflare (CDN)", source: "cloudflare" });
  if (/vercel/i.test(`${headers.get("server") ?? ""} ${headers.get("x-vercel-id") ?? ""}`))
    found.push({ id: "vercel", name: "Vercel" });
  return found;
}

// ---------- PageSpeed ----------

async function pageSpeed(url: string, key?: string) {
  const api = new URL("https://www.googleapis.com/pagespeedonline/v5/runPagespeed");
  api.searchParams.set("url", url);
  if (key) api.searchParams.set("key", key);
  api.searchParams.set("strategy", "mobile");
  api.searchParams.set("category", "performance");
  try {
    const res = await fetch(api, { signal: AbortSignal.timeout(90000) });
    if (!res.ok) return undefined;
    const j = (await res.json()) as {
      lighthouseResult?: {
        categories?: { performance?: { score?: number } };
        audits?: Record<string, { numericValue?: number }>;
      };
    };
    const lr = j.lighthouseResult;
    const score = lr?.categories?.performance?.score;
    if (score == null) return undefined;
    return {
      score: Math.round(score * 100),
      lcp: lr?.audits?.["largest-contentful-paint"]?.numericValue,
      cls: lr?.audits?.["cumulative-layout-shift"]?.numericValue,
      tbt: lr?.audits?.["total-blocking-time"]?.numericValue,
    };
  } catch {
    return undefined;
  }
}

// ---------- the scan ----------

export async function scanSite(
  input: string,
  opts: { pageSpeed?: boolean; pageSpeedKey?: string; maxPages?: number } = {},
): Promise<SiteScan> {
  const startedAt = new Date().toISOString();
  const base = new URL(/^https?:\/\//.test(input) ? input : `https://${input}`);
  base.pathname = "/";
  base.search = "";
  base.hash = "";
  const max = opts.maxPages ?? MAX_PAGES;

  const [home, robotsRes, llms, httpHome] = await Promise.all([
    get(base.toString()),
    get(new URL("/robots.txt", base).toString()),
    get(new URL("/llms.txt", base).toString()),
    get(`http://${base.host}/`, 10000),
  ]);
  const finalBase = home.url ? new URL(home.url) : base;
  const robots = robotsRes.ok ? parseRobots(robotsRes.text) : { groups: [], sitemaps: [] };
  const speedPromise =
    opts.pageSpeed === false
      ? Promise.resolve(undefined)
      : pageSpeed(finalBase.toString(), opts.pageSpeedKey);

  // Pages: sitemap first, links from the home page as a fallback.
  const sitemapUrls = robots.sitemaps.length
    ? robots.sitemaps
    : [new URL("/sitemap.xml", finalBase).toString()];
  const urls = new Set<string>();
  let sitemapFound = false;
  for (const sm of sitemapUrls.slice(0, 3)) {
    const r = await get(sm);
    if (!r.ok || !/<(urlset|sitemapindex)/i.test(r.text)) continue;
    sitemapFound = true;
    const locs = [...r.text.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map((m) =>
      decode(m[1] ?? ""),
    );
    if (/<sitemapindex/i.test(r.text)) {
      for (const child of locs.slice(0, 3)) {
        const c = await get(child);
        for (const m of c.text.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi))
          urls.add(decode(m[1] ?? ""));
      }
    } else for (const l of locs) urls.add(l);
  }
  const homeLinks = sameSiteLinks(home.text, finalBase);
  if (urls.size < 5) for (const l of homeLinks) urls.add(l);
  const list = [
    finalBase.toString(),
    ...[...urls].filter((u) => {
      try {
        const x = new URL(u);
        return (
          x.host === finalBase.host &&
          x.toString() !== finalBase.toString() &&
          robotsAllowsPath(robots.groups, x.pathname)
        );
      } catch {
        return false;
      }
    }),
  ].slice(0, max);

  const pages = await pool(list, 4, async (u) => {
    if (u === finalBase.toString()) return parsePage(u, home.status, home.ms, home.text);
    const r = await get(u);
    return parsePage(u, r.status, r.ms, r.ok ? r.text : "");
  });

  // Tools: home HTML, a few same-site scripts (tags often live in JS bundles), headers.
  const scripts = [...home.text.matchAll(/<script\b[^>]*src\s*=\s*["']([^"']+)["']/gi)]
    .map((m) => {
      try {
        return new URL(m[1] ?? "", finalBase).toString();
      } catch {
        return "";
      }
    })
    .filter(Boolean);
  const ownScripts = scripts.filter((s) => new URL(s).host === finalBase.host).slice(0, 15);
  const bundles = await pool(ownScripts, 4, async (s) => (await get(s, 10000)).text);
  const tools = detectTools([home.text, scripts.join(" "), ...bundles].join("\n"), home.headers);

  const speed = await speedPromise;
  const aiBots = AI_BOTS.map((b) => ({ ...b, allowed: !robotsBlocksRoot(robots.groups, b.name) }));
  const checks = buildChecks({
    base: finalBase,
    home: pages[0],
    pages,
    robotsFound: robotsRes.ok,
    googleBlocked: robotsBlocksRoot(robots.groups, "Googlebot"),
    sitemapFound,
    llms: llms.ok && llms.text.trim().length > 20 && !/<html/i.test(llms.text),
    https: finalBase.protocol === "https:",
    httpRedirects: httpHome.url.startsWith("https://"),
    homeHtml: home.text,
    hsts: Boolean(home.headers.get("strict-transport-security")),
    aiBots,
    speed,
    homeOk: home.ok,
  });

  const groups = { search: 0, ai: 0, speed: 0, trust: 0 } as Record<ScanGroup, number>;
  for (const g of Object.keys(groups) as ScanGroup[]) {
    const scored = checks.filter((c) => c.group === g && c.status !== "info");
    const pts = scored.reduce(
      (s, c) => s + (c.status === "pass" ? 1 : c.status === "warn" ? 0.5 : 0),
      0,
    );
    groups[g] = scored.length ? Math.round((pts / scored.length) * 100) : 0;
  }
  const score = Math.round((groups.search + groups.ai + groups.speed + groups.trust) / 4);

  return {
    url: finalBase.toString(),
    host: finalBase.host,
    startedAt,
    finishedAt: new Date().toISOString(),
    score,
    groups,
    checks,
    pages,
    tools,
    speed,
    aiBots,
  };
}

function buildChecks(x: {
  base: URL;
  home: ScanPage | undefined;
  pages: ScanPage[];
  robotsFound: boolean;
  googleBlocked: boolean;
  sitemapFound: boolean;
  llms: boolean;
  https: boolean;
  httpRedirects: boolean;
  homeHtml: string;
  hsts: boolean;
  aiBots: { name: string; owner: string; allowed: boolean }[];
  speed?: { score: number; lcp?: number; cls?: number; tbt?: number };
  homeOk: boolean;
}): ScanCheck[] {
  const c: ScanCheck[] = [];
  const ok = x.pages.filter((p) => p.status >= 200 && p.status < 300);
  const path = (u: string) => new URL(u).pathname || "/";
  const some = (ps: ScanPage[]) => ps.slice(0, 8).map((p) => path(p.url));
  const n = (k: number, w: string) => `${k} ${w}${k === 1 ? "" : "s"}`;

  if (!x.homeOk)
    c.push({
      id: "home",
      group: "search",
      label: "Home page loads",
      status: "fail",
      detail: "The home page didn't load for us.",
      fix: "Check the site is up and doesn't block unknown visitors.",
    });

  // --- search ---
  c.push({
    id: "google",
    group: "search",
    label: "Google can crawl the site",
    status: x.googleBlocked ? "fail" : "pass",
    detail: x.googleBlocked
      ? "robots.txt blocks Googlebot from the whole site."
      : "robots.txt lets Google in.",
    fix: x.googleBlocked ? "Remove `Disallow: /` for Googlebot in robots.txt." : undefined,
  });
  c.push({
    id: "sitemap",
    group: "search",
    label: "Sitemap",
    status: x.sitemapFound ? "pass" : "warn",
    detail: x.sitemapFound
      ? `Found, ${n(x.pages.length, "page")} scanned.`
      : "No sitemap.xml found.",
    fix: x.sitemapFound
      ? undefined
      : "Publish /sitemap.xml and list it in robots.txt and Search Console.",
  });
  const broken = x.pages.filter((p) => p.status >= 400 || p.status === 0);
  c.push({
    id: "broken",
    group: "search",
    label: "Pages that don't load",
    status: broken.length ? "fail" : "pass",
    detail: broken.length
      ? `${n(broken.length, "page")} in the sitemap return an error.`
      : "Every scanned page loads.",
    fix: broken.length ? "Fix or redirect them, and drop them from the sitemap." : undefined,
    pages: some(broken),
  });
  const noTitle = ok.filter((p) => !p.title);
  const longTitle = ok.filter((p) => (p.title?.length ?? 0) > 60);
  const titleCount = new Map<string, number>();
  for (const p of ok) if (p.title) titleCount.set(p.title, (titleCount.get(p.title) ?? 0) + 1);
  const dupTitle = ok.filter((p) => p.title && (titleCount.get(p.title) ?? 0) > 1);
  c.push({
    id: "titles",
    group: "search",
    label: "Page titles",
    status: noTitle.length ? "fail" : dupTitle.length || longTitle.length ? "warn" : "pass",
    detail: noTitle.length
      ? `${n(noTitle.length, "page")} have no title.`
      : dupTitle.length
        ? `${n(dupTitle.length, "page")} share the same title, so Google can't tell them apart.`
        : longTitle.length
          ? `${n(longTitle.length, "title")} run past 60 characters and get cut off in results.`
          : "Every page has its own title.",
    fix:
      noTitle.length || dupTitle.length || longTitle.length
        ? "Give each page a unique title under 60 characters that says what it is."
        : undefined,
    pages: some([...noTitle, ...dupTitle, ...longTitle]),
  });
  const noDesc = ok.filter((p) => !p.description);
  c.push({
    id: "descriptions",
    group: "search",
    label: "Meta descriptions",
    status: noDesc.length === 0 ? "pass" : noDesc.length > ok.length / 2 ? "fail" : "warn",
    detail: noDesc.length
      ? `${n(noDesc.length, "page")} of ${ok.length} have no description. Google writes its own, often badly.`
      : "Every page has a description.",
    fix: noDesc.length ? "Add a 120 to 155 character description that sells the click." : undefined,
    pages: some(noDesc),
  });
  const badH1 = ok.filter((p) => p.h1 !== 1);
  c.push({
    id: "h1",
    group: "search",
    label: "One main heading (H1) per page",
    status: badH1.length === 0 ? "pass" : "warn",
    detail: badH1.length
      ? `${n(badH1.length, "page")} have no H1 or more than one.`
      : "Every page has exactly one H1.",
    fix: badH1.length ? "Use a single H1 with the page's main keyword." : undefined,
    pages: some(badH1),
  });
  const noindex = ok.filter((p) => p.noindex);
  if (noindex.length)
    c.push({
      id: "noindex",
      group: "search",
      label: "Pages hidden from Google",
      status: "warn",
      detail: `${n(noindex.length, "page")} in the sitemap say noindex.`,
      fix: "Either remove noindex or take them out of the sitemap.",
      pages: some(noindex),
    });
  const noCanon = ok.filter((p) => !p.canonical);
  c.push({
    id: "canonical",
    group: "search",
    label: "Canonical links",
    status: noCanon.length === 0 ? "pass" : noCanon.length > ok.length / 2 ? "warn" : "pass",
    detail: noCanon.length
      ? `${n(noCanon.length, "page")} have no canonical link.`
      : "Every page names its canonical URL.",
    fix: noCanon.length
      ? 'Add <link rel="canonical"> so copies with tracking links don\'t split rankings.'
      : undefined,
    pages: some(noCanon),
  });
  const thin = ok.filter((p) => p.words < 200);
  c.push({
    id: "thin",
    group: "search",
    label: "Enough text on each page",
    status: thin.length === 0 ? "pass" : thin.length > ok.length / 2 ? "warn" : "pass",
    detail: thin.length
      ? `${n(thin.length, "page")} have under 200 words that search engines can read.`
      : "Pages have enough readable text.",
    fix: thin.length
      ? "Add real text: what it does, who it's for, answers to common questions."
      : undefined,
    pages: some(thin),
  });
  const noAlt = ok.reduce((s, p) => s + p.imagesNoAlt, 0);
  c.push({
    id: "alt",
    group: "search",
    label: "Image descriptions (alt text)",
    status: noAlt === 0 ? "pass" : "warn",
    detail: noAlt ? `${n(noAlt, "image")} have no alt text.` : "All images have alt text.",
    fix: noAlt ? "Describe each image in a few words; it also helps image search." : undefined,
  });

  // --- AI answers (GEO) ---
  const blocked = x.aiBots.filter((b) => !b.allowed);
  const searchBotsBlocked = blocked.filter((b) => /Search|User|Perplexity/.test(b.name));
  c.push({
    id: "ai-crawlers",
    group: "ai",
    label: "AI assistants can read the site",
    status: searchBotsBlocked.length ? "fail" : blocked.length ? "warn" : "pass",
    detail: blocked.length
      ? `robots.txt blocks ${blocked.map((b) => b.name).join(", ")}.`
      : "robots.txt lets ChatGPT, Claude, Perplexity and Gemini in.",
    fix: searchBotsBlocked.length
      ? "Allow the search bots (OAI-SearchBot, ChatGPT-User, Claude-SearchBot, PerplexityBot) or AI answers can't cite you."
      : undefined,
  });
  c.push({
    id: "llms",
    group: "ai",
    label: "llms.txt",
    status: x.llms ? "pass" : "warn",
    detail: x.llms
      ? "Found. AI tools get a clean summary of the site."
      : "No /llms.txt. It gives AI assistants a short, clean summary of your product.",
    fix: x.llms
      ? undefined
      : "Add /llms.txt: one paragraph on what you do, then links to key pages.",
  });
  const homeSchema = x.home?.schema ?? [];
  const useful = homeSchema.filter((s) =>
    /Organization|SoftwareApplication|Product|WebSite|FAQPage|LocalBusiness|Service/.test(s),
  );
  c.push({
    id: "schema",
    group: "ai",
    label: "Structured data on the home page",
    status: useful.length ? "pass" : homeSchema.length ? "warn" : "fail",
    detail: homeSchema.length
      ? `Found: ${homeSchema.join(", ")}.`
      : "No JSON-LD. Search engines and AI have to guess what you sell.",
    fix: useful.length
      ? undefined
      : "Add Organization plus SoftwareApplication (or Product) JSON-LD with name, price and description.",
  });
  const faq = x.pages.some((p) => p.schema.includes("FAQPage"));
  c.push({
    id: "faq",
    group: "ai",
    label: "Question-and-answer content",
    status: faq ? "pass" : "warn",
    detail: faq
      ? "An FAQ with FAQPage markup exists."
      : "No FAQ markup. AI answers love pages that answer buyer questions directly.",
    fix: faq ? undefined : "Add an FAQ (pricing, privacy, how it compares) with FAQPage JSON-LD.",
  });
  c.push({
    id: "readable",
    group: "ai",
    label: "Readable without JavaScript",
    status: (x.home?.words ?? 0) >= 150 ? "pass" : "fail",
    detail:
      (x.home?.words ?? 0) >= 150
        ? `The home page has ${x.home?.words} words in its HTML.`
        : "The home page HTML has almost no text; most AI crawlers don't run JavaScript.",
    fix:
      (x.home?.words ?? 0) >= 150
        ? undefined
        : "Render the main text on the server (SSR or static).",
  });

  // --- speed ---
  if (!x.speed)
    c.push({
      id: "pagespeed",
      group: "speed",
      label: "Mobile speed score (Google PageSpeed)",
      status: "info",
      detail:
        "Not measured this time: Google's free shared quota was used up. Set SIGNALYST_PAGESPEED_KEY (free key, Google Cloud → PageSpeed Insights API) to measure it every scan.",
    });
  if (x.speed) {
    const lcp = x.speed.lcp ? x.speed.lcp / 1000 : undefined;
    c.push({
      id: "pagespeed",
      group: "speed",
      label: "Mobile speed score (Google PageSpeed)",
      status: x.speed.score >= 90 ? "pass" : x.speed.score >= 50 ? "warn" : "fail",
      detail: `${x.speed.score}/100 on mobile.`,
      fix:
        x.speed.score >= 90
          ? undefined
          : "Compress images, cut unused JavaScript, lazy-load below the fold.",
    });
    if (lcp != null)
      c.push({
        id: "lcp",
        group: "speed",
        label: "Main content shows up (LCP)",
        status: lcp <= 2.5 ? "pass" : lcp <= 4 ? "warn" : "fail",
        detail: `${lcp.toFixed(1)} s on mobile. Google wants under 2.5 s.`,
        fix: lcp <= 2.5 ? undefined : "Preload the hero image and font; serve images in WebP/AVIF.",
      });
    if (x.speed.cls != null)
      c.push({
        id: "cls",
        group: "speed",
        label: "Layout stays still (CLS)",
        status: x.speed.cls <= 0.1 ? "pass" : x.speed.cls <= 0.25 ? "warn" : "fail",
        detail: `${x.speed.cls.toFixed(2)}. Google wants under 0.1.`,
        fix:
          x.speed.cls <= 0.1 ? undefined : "Give images and embeds fixed sizes so nothing jumps.",
      });
  }
  const avg = Math.round(x.pages.reduce((s, p) => s + p.ms, 0) / Math.max(1, x.pages.length));
  c.push({
    id: "response",
    group: "speed",
    label: "Server response time",
    status: avg <= 800 ? "pass" : avg <= 1800 ? "warn" : "fail",
    detail: `${avg} ms on average across ${n(x.pages.length, "page")}.`,
    fix: avg <= 800 ? undefined : "Cache pages at the edge (CDN) or make them static.",
  });

  // --- trust ---
  c.push({
    id: "https",
    group: "trust",
    label: "HTTPS",
    status: x.https && x.httpRedirects ? "pass" : x.https ? "warn" : "fail",
    detail: !x.https
      ? "The site isn't on HTTPS."
      : x.httpRedirects
        ? "HTTPS, and http:// redirects to it."
        : "HTTPS, but http:// doesn't redirect.",
    fix: x.https && x.httpRedirects ? undefined : "Force HTTPS with a 301 redirect.",
  });
  const og = /property\s*=\s*["']og:image["']/i.test(x.homeHtml);
  const ogTitle = /property\s*=\s*["']og:title["']/i.test(x.homeHtml);
  c.push({
    id: "og",
    group: "trust",
    label: "Link previews (Open Graph)",
    status: og && ogTitle ? "pass" : "warn",
    detail:
      og && ogTitle
        ? "Shares on X, LinkedIn and Slack show a title and image."
        : "Shared links show no image or title preview.",
    fix: og && ogTitle ? undefined : "Add og:title, og:description and a 1200×630 og:image.",
  });
  const privacy = /href\s*=\s*["'][^"']*privacy/i.test(x.homeHtml);
  const terms = /href\s*=\s*["'][^"']*terms/i.test(x.homeHtml);
  c.push({
    id: "legal",
    group: "trust",
    label: "Privacy policy and terms",
    status: privacy && terms ? "pass" : privacy || terms ? "warn" : "fail",
    detail:
      privacy && terms
        ? "Both are linked from the home page."
        : `Missing from the home page: ${[!privacy && "privacy policy", !terms && "terms"].filter(Boolean).join(" and ")}.`,
    fix:
      privacy && terms
        ? undefined
        : "Link both in the footer. Google sign-in, app stores and ad networks require them.",
  });
  const icon = /rel\s*=\s*["'][^"']*icon/i.test(x.homeHtml);
  c.push({
    id: "favicon",
    group: "trust",
    label: "Favicon",
    status: icon ? "pass" : "warn",
    detail: icon ? "Set." : "No favicon. Google shows it next to your result.",
    fix: icon ? undefined : "Add a 48×48 favicon.",
  });
  c.push({
    id: "lang",
    group: "trust",
    label: "Page language",
    status: /<html[^>]*\blang\s*=/i.test(x.homeHtml) ? "pass" : "warn",
    detail: /<html[^>]*\blang\s*=/i.test(x.homeHtml) ? "Declared." : "No lang attribute on <html>.",
    fix: /<html[^>]*\blang\s*=/i.test(x.homeHtml)
      ? undefined
      : 'Add lang="en" (or yours) to <html>.',
  });
  c.push({
    id: "hsts",
    group: "trust",
    label: "Strict HTTPS header (HSTS)",
    status: x.hsts ? "pass" : "info",
    detail: x.hsts ? "Set." : "Not set. Optional, but stops downgrade attacks.",
  });
  return c;
}
