// Serves the recorded Signalyst demo (see snapshot.mjs). Read only: nothing is
// stored, every write is refused, and the AI answers come from pre-written text.

import ai from "./ai.json";
import manifest from "./manifest.json";

const GITHUB = "https://github.com/signalyst-hq/signalyst";
const READ_ONLY = "This is a read-only demo. Self-host Signalyst to use your own data.";

const words = (s) =>
  new Set(
    s
      .toLowerCase()
      .replace(/[^a-z0-9 ]/g, "")
      .split(" ")
      .filter((w) => w.length > 3),
  );

function answer(question) {
  const q = words(question);
  let best = null;
  for (const item of ai.ask) {
    const score = [...words(item.q)].filter((w) => q.has(w)).length;
    if (score > (best?.score ?? 1)) best = { a: item.a, score };
  }
  return (
    best?.a ??
    `This is the read-only demo, so Ask AI only answers the suggested questions here. [Self-host Signalyst](${GITHUB}#run-it) and connect Claude, Gemini or a local model to ask anything about your own numbers.`
  );
}

function stream(text) {
  const parts = text.match(/\S+\s*/g) ?? [text];
  const enc = new TextEncoder();
  const body = new ReadableStream({
    async start(ctrl) {
      for (let i = 0; i < parts.length; i += 3) {
        ctrl.enqueue(
          enc.encode(`${JSON.stringify({ t: "text", d: parts.slice(i, i + 3).join("") })}\n`),
        );
        await new Promise((r) => setTimeout(r, 30));
      }
      ctrl.enqueue(enc.encode(`${JSON.stringify({ t: "done" })}\n`));
      ctrl.close();
    },
  });
  return new Response(body, {
    headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store" },
  });
}

const LLMS = `# Signalyst

> Signalyst is an open-source (AGPL-3.0), self-hosted, AI-first analytics app for startups and small products. It connects to Google Analytics 4, Google Search Console, Stripe, Amplitude, PostHog, Cloudflare, Sentry and Hacker News, has an AI read the numbers together, and explains what changed and what to do this week. It also tracks competitors (pricing, reviews, hiring, listings, search) and writes a 90-day go-to-market plan. It is a free, open-source alternative to Databox, Geckoboard, Klipfolio, Baremetrics and ChartMogul, and its search and competitor tracking overlap with parts of Semrush and Similarweb.

This site is a read-only live demo with a made-up company (Acme). Every number is generated.

## Links
- [Source code and self-hosting guide](${GITHUB})
- [Live demo](/)

## Key facts
- Runs on your own computer or server; data stays in one SQLite file.
- Bring your own AI: Claude Code, Gemini CLI, Anthropic API, Gemini API, or Ollama offline.
- Read-only API keys, stored encrypted.
`;

const NOT_EXPLAINED =
  "### What\nThis demo has a written explanation for the main actions only.\n### Why\nThe public demo never calls a real AI model.\n### Time\n1 minute\n### Run in\nchat assistant\n### Steps\n1. Self-host Signalyst.\n2. Connect Claude, Gemini or a local model.\n3. Open this action again.\n### Prompt\nSelf-host Signalyst to get a prompt for this action.";

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const path = url.pathname;

    if (req.method === "POST" && path === "/api/ai/ask") {
      const b = await req.json().catch(() => null);
      const last = [...(b?.history ?? [])].reverse().find((t) => t.role === "user")?.text ?? "";
      return stream(answer(String(last)));
    }
    if (req.method === "POST" && path === "/api/ai/action") {
      const b = await req.json().catch(() => null);
      const d = ai.actions[String(b?.k ?? "")];
      return d ? Response.json({ cached: d }) : stream(NOT_EXPLAINED);
    }
    if (req.method !== "GET" && req.method !== "HEAD")
      return new Response(READ_ONLY, { status: 403 });

    // Next.js asks for React Server Component data on client navigation. The demo
    // has only full pages, so a 404 here makes the browser load the page normally.
    if (req.headers.get("rsc") || url.searchParams.has("_rsc"))
      return new Response("", { status: 404 });

    if (path === "/robots.txt")
      return new Response(
        `User-agent: *\nAllow: /$\nDisallow: /p/\nSitemap: ${url.origin}/sitemap.xml\n`,
        {
          headers: { "content-type": "text/plain" },
        },
      );
    if (path === "/sitemap.xml")
      return new Response(
        `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${url.origin}/</loc></url></urlset>`,
        { headers: { "content-type": "application/xml" } },
      );
    if (path === "/llms.txt")
      return new Response(LLMS, { headers: { "content-type": "text/plain; charset=utf-8" } });

    if (path.startsWith("/_next/") || /^\/demo\/[\w.-]+$/.test(path)) return env.ASSETS.fetch(req);

    if (path === "/app" || path === "/app/") {
      const first = Object.keys(manifest).find((k) => /^\/p\/[^/?]+$/.test(k));
      return Response.redirect(new URL(`${first ?? "/"}${url.search}`, url).href, 302);
    }
    const entry = manifest[path + url.search] ?? manifest[path];
    if (entry?.redirect) return Response.redirect(new URL(entry.redirect, url).href, 302);
    if (entry?.asset) {
      const res = await env.ASSETS.fetch(new URL(entry.asset, url));
      const h = new Headers(res.headers);
      h.set(
        "content-type",
        entry.type?.startsWith("text/") ? `${entry.type}; charset=utf-8` : entry.type,
      );
      h.set("x-robots-tag", entry.type === "text/html" && path !== "/" ? "noindex" : "all");
      return new Response(res.body, { status: 200, headers: h });
    }
    if (/^\/(login|signup|settings)/.test(path))
      return Response.redirect(new URL("/", url).href, 302);
    return new Response(
      `<!doctype html><meta charset="utf-8"><title>Not in the demo</title><body style="font-family:system-ui;max-width:520px;margin:15vh auto;padding:0 20px;color:#111"><h1>Not part of the demo</h1><p>This page needs your own data. <a href="/">Back to the demo</a> or <a href="${GITHUB}#run-it">self-host Signalyst</a>.</p></body>`,
      { status: 404, headers: { "content-type": "text/html; charset=utf-8" } },
    );
  },
};
