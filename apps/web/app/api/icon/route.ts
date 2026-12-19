import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { dataDir } from "@signalyst/shared/node";
import { currentUser } from "@/lib/auth";

/**
 * Site icons for projects, competitors, directories and channels. Downloads the
 * site's own icon first (apple-touch-icon, then <link rel="icon">, then
 * /favicon.ico), then DuckDuckGo's icon service, then a letter tile. Saved in
 * data/icons for a week, and in the browser.
 */
const UA = "SignalystBot/0.1 (site icon)";
const WEEK = 7 * 86400_000;
const mem = new Map<string, { body: Buffer; type: string }>();

function letter(d: string) {
  const c = (d.replace(/^www\./, "")[0] ?? "?").toUpperCase();
  const hue = [...d].reduce((s, ch) => s + ch.charCodeAt(0), 0) % 360;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="hsl(${hue} 45% 92%)"/><text x="16" y="21" font-family="system-ui,sans-serif" font-size="15" font-weight="600" text-anchor="middle" fill="hsl(${hue} 45% 32%)">${c}</text></svg>`;
}

async function image(url: string): Promise<{ body: Buffer; type: string } | null> {
  try {
    const res = await fetch(url, {
      headers: { "user-agent": UA, accept: "image/*,*/*" },
      redirect: "follow",
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return null;
    const body = Buffer.from(await res.arrayBuffer());
    let type = (res.headers.get("content-type") ?? "").split(";")[0]?.trim() ?? "";
    if (!/image/.test(type)) {
      if (/\.svg(\?|$)/i.test(url) || body.subarray(0, 200).toString().includes("<svg"))
        type = "image/svg+xml";
      else if (/\.ico(\?|$)/i.test(url)) type = "image/x-icon";
      else if (body[0] === 0x89 && body[1] === 0x50) type = "image/png";
      else return null;
    }
    return body.byteLength > 60 ? { body, type } : null;
  } catch {
    return null;
  }
}

/** The icons a site declares, best first: apple-touch-icon, then the largest rel=icon. */
async function declared(d: string): Promise<string[]> {
  try {
    const res = await fetch(`https://${d}`, {
      headers: { "user-agent": UA, accept: "text/html" },
      redirect: "follow",
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return [];
    const html = (await res.text()).slice(0, 200_000);
    const base = res.url || `https://${d}`;
    const found: { href: string; score: number }[] = [];
    for (const m of html.matchAll(/<link\b[^>]*>/gi)) {
      const tag = m[0];
      const rel = /rel=["']([^"']+)["']/i.exec(tag)?.[1]?.toLowerCase() ?? "";
      const href = /href=["']([^"']+)["']/i.exec(tag)?.[1];
      if (!href || !/icon/.test(rel) || /mask-icon/.test(rel)) continue;
      const size = Number(/sizes=["'](\d+)x/i.exec(tag)?.[1] ?? 0);
      const score =
        (/apple-touch-icon/.test(rel) ? 1000 : 0) + (/\.svg/i.test(href) ? 500 : 0) + size;
      try {
        found.push({ href: new URL(href.replace(/&amp;/g, "&"), base).toString(), score });
      } catch {}
    }
    return found.sort((a, b) => b.score - a.score).map((f) => f.href);
  } catch {
    return [];
  }
}

async function fetchIcon(d: string) {
  for (const u of [
    ...(await declared(d)).slice(0, 3),
    `https://${d}/favicon.ico`,
    `https://icons.duckduckgo.com/ip3/${d}.ico`,
  ]) {
    const hit = await image(u);
    if (hit) return hit;
  }
  return null;
}

export async function GET(req: Request) {
  if (!(await currentUser())) return new Response("Sign in", { status: 401 });
  const d = (new URL(req.url).searchParams.get("d") ?? "")
    .toLowerCase()
    .trim()
    .replace(/^www\./, "");
  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(d)) return new Response("Bad domain", { status: 400 });
  const dir = join(dataDir(), "icons");
  const file = join(dir, d);
  const meta = `${file}.type`;
  let hit = mem.get(d);
  if (!hit && existsSync(file) && Date.now() - statSync(file).mtimeMs < WEEK)
    hit = { body: readFileSync(file), type: readFileSync(meta, "utf8") };
  if (!hit) {
    hit = (await fetchIcon(d)) ?? { body: Buffer.from(letter(d)), type: "image/svg+xml" };
    try {
      mkdirSync(dir, { recursive: true });
      writeFileSync(file, hit.body);
      writeFileSync(meta, hit.type);
    } catch {}
  }
  if (mem.size > 500) mem.clear();
  mem.set(d, hit);
  return new Response(new Uint8Array(hit.body), {
    headers: {
      "content-type": hit.type,
      "cache-control": "private, max-age=86400",
      "x-content-type-options": "nosniff",
      // SVG icons from other sites: show as images only, never run anything.
      "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    },
  });
}
