import "server-only";
import { existsSync, mkdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { gscQueries } from "@signalyst/connectors";
import { listConnections } from "@signalyst/db";
import { addDays, decryptJson, todayIso } from "@signalyst/shared";
import { dataDir } from "@signalyst/shared/node";
import { db, key } from "@/lib/server";

/**
 * Checks Signalyst can prove: official APIs (Hacker News, Search Console) and
 * opening the page a claim points to. Never solves challenges or logs in.
 */

const UA = "SignalystBot/0.1 (link check)";

export interface HnPost {
  title: string;
  url: string;
  points: number;
  comments: number;
  date: string;
  show: boolean;
}

interface AlgoliaHit {
  objectID: string;
  title?: string;
  url?: string;
  points?: number;
  num_comments?: number;
  created_at: string;
  _tags?: string[];
}

/** Hacker News stories that link to the domain or name the product (Algolia, HN's own search). */
export async function hnPosts(domain: string, name: string): Promise<HnPost[] | null> {
  const api = "https://hn.algolia.com/api/v1/search";
  const urls = [
    `${api}?query=${encodeURIComponent(domain)}&restrictSearchableAttributes=url&tags=story&hitsPerPage=20`,
    `${api}?query=${encodeURIComponent(`"${name}"`)}&restrictSearchableAttributes=title&tags=story&hitsPerPage=20`,
  ];
  try {
    const res = await Promise.all(
      urls.map((u) =>
        fetch(u, { signal: AbortSignal.timeout(12000) }).then(
          (r) => r.json() as Promise<{ hits: AlgoliaHit[] }>,
        ),
      ),
    );
    const seen = new Set<string>();
    const nameRe = new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
    return res
      .flatMap((r) => r.hits)
      .filter((h) => {
        if (seen.has(h.objectID)) return false;
        seen.add(h.objectID);
        return (h.url ?? "").includes(domain) || nameRe.test(h.title ?? "");
      })
      .map((h) => ({
        title: h.title ?? "",
        url: `https://news.ycombinator.com/item?id=${h.objectID}`,
        points: h.points ?? 0,
        comments: h.num_comments ?? 0,
        date: h.created_at.slice(0, 10),
        show: (h._tags ?? []).includes("show_hn"),
      }))
      .sort((a, b) => b.date.localeCompare(a.date));
  } catch {
    return null;
  }
}

export type LinkCheck = "verified" | "missing" | "blocked" | "dead";

/** Open a page and see whether it really mentions the product. */
export async function checkLink(url: string, needles: string[]): Promise<LinkCheck> {
  try {
    const res = await fetch(url, {
      headers: { "user-agent": UA, accept: "text/html,*/*" },
      redirect: "follow",
      signal: AbortSignal.timeout(12000),
    });
    if (res.status === 404 || res.status === 410) return "dead";
    if (!res.ok) return "blocked";
    const html = (await res.text()).toLowerCase();
    if (/just a moment|cf-chl|captcha|verify you are human/.test(html.slice(0, 4000)))
      return "blocked";
    return needles.some((n) => n && html.includes(n.toLowerCase())) ? "verified" : "missing";
  } catch {
    return "blocked";
  }
}

/** Run checks a few at a time. */
export async function pool<T, R>(items: T[], size: number, fn: (x: T) => Promise<R>) {
  const out: R[] = new Array(items.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(size, items.length) }, async () => {
      while (i < items.length) {
        const n = i++;
        out[n] = await fn(items[n] as T);
      }
    }),
  );
  return out;
}

export interface GscQuery {
  query: string;
  clicks: number;
  impressions: number;
  position: number;
}

/** Google's own numbers for the project's site: queries, impressions, average position. */
export async function googleQueries(projectId: string): Promise<GscQuery[] | null> {
  const conns = await listConnections(db(), projectId);
  const gsc = conns.find((c) => c.source === "gsc" && c.status !== "paused");
  if (!gsc) return null;
  try {
    const config = await decryptJson(await key(), gsc.credentials);
    const to = todayIso();
    return await gscQueries(config, addDays(to, -28), to, 200);
  } catch {
    return null;
  }
}

// ---------- homepage picture ----------

const CHROME = [
  process.env.SIGNALYST_CHROME_PATH,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
  "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
];

export function findChrome(): string | null {
  return CHROME.find((p): p is string => Boolean(p && existsSync(p))) ?? null;
}

export function shotFile(projectId: string) {
  return join(dataDir(), "shots", `${projectId.replace(/[^\w-]/g, "")}.jpg`);
}

const shooting = new Set<string>();
// One Chrome at a time: they share a profile folder.
let queue: Promise<unknown> = Promise.resolve();

/** A picture of a homepage, taken with the Chrome installed on this computer. One at a time. */
export function takeShot(projectId: string, url: string, force = false): Promise<void> {
  const next = queue.then(() => shoot(projectId, url, force));
  queue = next.catch(() => undefined);
  return next;
}

async function shoot(projectId: string, url: string, force: boolean) {
  const file = shotFile(projectId);
  if (shooting.has(projectId)) return;
  if (!force && existsSync(file) && Date.now() - statSync(file).mtimeMs < 7 * 86400_000) return;
  const chrome = findChrome();
  if (!chrome) return;
  shooting.add(projectId);
  try {
    mkdirSync(join(dataDir(), "shots"), { recursive: true });
    const { default: puppeteer } = await import("puppeteer-core");
    const browser = await puppeteer.launch({
      executablePath: chrome,
      headless: true,
      userDataDir: join(dataDir(), "chrome-profile"),
      args: ["--no-first-run", "--no-default-browser-check", "--hide-scrollbars"],
    });
    try {
      const page = await browser.newPage();
      await page.setViewport({ width: 1280, height: 800, deviceScaleFactor: 1 });
      await page.goto(url, { waitUntil: "networkidle2", timeout: 30000 });
      await new Promise((r) => setTimeout(r, 1200));
      await page.screenshot({ path: file as `${string}.jpeg`, type: "jpeg", quality: 78 });
    } finally {
      await browser.close();
    }
  } catch (err) {
    console.error("[signalyst] homepage picture", err instanceof Error ? err.message : err);
  } finally {
    shooting.delete(projectId);
  }
}
