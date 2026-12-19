#!/usr/bin/env node
// Records a running Signalyst in demo mode (SIGNALYST_DEMO=1) into a static site
// for deploy/demo/worker.js. Usage: node deploy/demo/snapshot.mjs [http://127.0.0.1:4600]
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const BASE = process.argv[2] ?? "http://127.0.0.1:4600";
const HERE = import.meta.dirname;
const OUT = join(HERE, "site");
const WEB = join(HERE, "..", "..", "apps", "web");
const MAX = 900;

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
cpSync(join(WEB, ".next", "static"), join(OUT, "_next", "static"), { recursive: true });
if (existsSync(join(WEB, "public"))) cpSync(join(WEB, "public"), OUT, { recursive: true });

const EXT = {
  "text/html": "html",
  "image/svg+xml": "svg",
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/x-icon": "ico",
  "image/vnd.microsoft.icon": "ico",
  "image/webp": "webp",
  "image/gif": "gif",
};

/** request path+query -> asset path */
const manifest = {};
const seen = new Set();
const queue = ["/"];

const keyOf = (u) => u.pathname + u.search;
const skip = (p) => /^\/(_next|login|signup|forgot-password|reset-password|invite)\b/.test(p);

function enqueue(raw, from) {
  if (!raw || raw.startsWith("#") || raw.startsWith("mailto:")) return;
  let u;
  try {
    u = new URL(
      raw
        .replace(/&amp;/g, "&")
        .replace(/&#x27;|&#39;/g, "'")
        .replace(/&quot;/g, '"'),
      from,
    );
  } catch {
    return;
  }
  if (u.origin !== new URL(BASE).origin || skip(u.pathname)) return;
  u.hash = "";
  const k = keyOf(u);
  if (seen.has(k)) return;
  seen.add(k);
  queue.push(k);
}

seen.add("/");
let pages = 0;
while (queue.length && pages < MAX) {
  const k = queue.shift();
  const res = await fetch(BASE + k, { redirect: "manual" });
  if (res.status >= 300 && res.status < 400) {
    const to = new URL(res.headers.get("location"), BASE + k);
    manifest[k] = { redirect: keyOf(to) };
    enqueue(to.href, BASE + k);
    continue;
  }
  if (!res.ok) {
    console.warn(`skip ${res.status} ${k}`);
    continue;
  }
  const type = (res.headers.get("content-type") ?? "").split(";")[0].trim();
  const ext = EXT[type] ?? "bin";
  const body = Buffer.from(await res.arrayBuffer());
  const asset = `/__s/${createHash("sha1").update(k).digest("hex").slice(0, 20)}.${ext}`;
  mkdirSync(dirname(join(OUT, asset)), { recursive: true });
  writeFileSync(join(OUT, asset), body);
  manifest[k] = { asset, type };
  if (ext === "html") {
    pages++;
    const html = body.toString("utf8");
    for (const m of html.matchAll(/\b(?:href|src)="([^"]+)"/g)) enqueue(m[1], BASE + k);
    // Links rendered only in the RSC payload (client components).
    for (const m of html.matchAll(/\\"href\\":\\"(\/[^"\\]+)\\"/g)) enqueue(m[1], BASE + k);
  }
}
writeFileSync(join(HERE, "manifest.json"), JSON.stringify(manifest));
console.log(
  `${pages} pages, ${Object.keys(manifest).length} entries${queue.length ? `, ${queue.length} left unvisited (MAX)` : ""}`,
);
