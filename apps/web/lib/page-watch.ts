import "server-only";
import { addCompetitorEvents, getSetting, listCompetitors, setSetting } from "@signalyst/db";
import { diffText, pageText, SCOPES, type WatchScope } from "@signalyst/shared";
import { aiStatus, askAi, parseJson } from "@/lib/ai/engine";
import { jobState, runJob } from "@/lib/ai/jobs";
import { type Area, type Decision, eventLabels } from "@/lib/decisions";
import { db } from "@/lib/server";

/**
 * Noise-free page watch: each competitor's pricing, product, home, changelog and
 * careers pages as plain text, compared with the last check. Dates, counters,
 * cookie banners and footers are dropped as noise; what's left goes to one AI
 * call that keeps only Watch or Act changes. Manual, or on the user's schedule.
 */

type P = { id: string; workspaceId: string; name: string; url: string | null; currency: string };
type Scopes = Record<WatchScope, boolean>;

export const DEFAULT_SCOPES: Scopes = {
  pricing: true,
  product: true,
  positioning: true,
  changelog: true,
  careers: false,
};

interface Snap {
  url: string;
  lines: string[];
  at: string;
}

export interface WatchStats {
  at: string;
  pages: number;
  noise: number;
  ignored: number;
  kept: number;
  baselines: number;
}

const UA = "Mozilla/5.0 (compatible; SignalystBot/0.1; +https://github.com/signalyst-hq/signalyst)";
const MAX_CANDIDATES = 25;

export async function watchScopes(p: { workspaceId: string }, cid: string): Promise<Scopes> {
  return {
    ...DEFAULT_SCOPES,
    ...((await getSetting<Partial<Scopes> | null>(db(), p.workspaceId, `watch_scopes:${cid}`)) ??
      {}),
  };
}

export async function setWatchScopes(p: { workspaceId: string }, cid: string, s: Scopes) {
  await setSetting(db(), p.workspaceId, `watch_scopes:${cid}`, s);
}

export async function watchStats(p: { id: string; workspaceId: string }) {
  return getSetting<WatchStats | null>(db(), p.workspaceId, `watch_noise:${p.id}`);
}

export function pageWatchState(p: { id: string; workspaceId: string }) {
  return jobState<WatchStats>(p, "page_watch");
}

async function fetchText(url: string): Promise<string[] | null> {
  try {
    const r = await fetch(url, {
      headers: { "user-agent": UA, accept: "text/html" },
      redirect: "follow",
      signal: AbortSignal.timeout(12000),
    });
    if (!r.ok || !(r.headers.get("content-type") ?? "").includes("html")) return null;
    const lines = pageText(await r.text());
    return lines.length >= 5 ? lines.slice(0, 600) : null;
  } catch {
    return null;
  }
}

const KIND: Record<WatchScope, "pricing" | "launch" | "page" | "hiring"> = {
  pricing: "pricing",
  product: "launch",
  positioning: "page",
  changelog: "launch",
  careers: "hiring",
};

const SYSTEM = `You judge text changes on competitors' web pages for a founder. Each item shows lines added (+) and removed (-) on one page. Decide:
- act: changes a price comparison or a buyer's choice this month.
- watch: a real change worth noting (new feature, new positioning, new plan).
- ignore: wording tweaks, reordering, testimonials, blog teasers, anything routine.
Be strict. Each: {i, d (act|watch|ignore), area (pricing|positioning|product|hiring|other), title (what changed, max 90, e.g. "Pro plan up from $10 to $12"), why (max 110), move (for act/watch, max 110)}.
Reply with JSON only: {items: [...]}.`;

export async function startPageWatch(p: P) {
  await runJob<WatchStats>(p, "page_watch", async () => {
    const rivals = (await listCompetitors(db(), p.id)).slice(0, 8);
    const site = (d: string) => `https://${d.replace(/^https?:\/\//, "").replace(/\/.*$/, "")}`;
    const candidates: {
      cid: string;
      competitor: string;
      scope: WatchScope;
      url: string;
      added: string[];
      removed: string[];
    }[] = [];
    let pages = 0;
    let noise = 0;
    let baselines = 0;
    for (const r of rivals) {
      const scopes = await watchScopes(p, r.id);
      for (const s of SCOPES) {
        if (!scopes[s.id]) continue;
        const k = `page_snap:${r.id}:${s.id}`;
        const prev = await getSetting<Snap | null>(db(), p.workspaceId, k);
        let url = prev?.url;
        let lines: string[] | null = null;
        if (url) lines = await fetchText(url);
        else
          for (const path of s.paths) {
            const u = `${site(r.domain)}${path}`;
            lines = await fetchText(u);
            if (lines) {
              url = u;
              break;
            }
          }
        if (!lines || !url) continue;
        pages++;
        await setSetting(db(), p.workspaceId, k, { url, lines, at: new Date().toISOString() });
        if (!prev) {
          baselines++;
          continue;
        }
        const d = diffText(prev.lines, lines);
        noise += d.noise;
        if (d.added.length || d.removed.length)
          candidates.push({ cid: r.id, competitor: r.name, scope: s.id, url, ...d });
      }
    }

    let ignored = 0;
    let kept = 0;
    const todo = candidates.slice(0, MAX_CANDIDATES);
    ignored += candidates.length - todo.length;
    if (todo.length && (await aiStatus(p.workspaceId)).ready) {
      const text = await askAi(p.workspaceId, {
        system: SYSTEM,
        prompt: `Our product: ${p.name} (${p.url ?? ""})

${todo
  .map(
    (c, i) =>
      `[${i}] ${c.competitor} · ${c.scope} page (${c.url})\n${[...c.added.slice(0, 12).map((l) => `+ ${l.slice(0, 200)}`), ...c.removed.slice(0, 12).map((l) => `- ${l.slice(0, 200)}`)].join("\n")}`,
  )
  .join("\n\n")}

Reply with JSON only.`,
      });
      const out = parseJson<{
        items?: { i: number; d: Decision; area: Area; title: string; why: string; move?: string }[];
      }>(text);
      const today = new Date().toISOString().slice(0, 10);
      const keep = (out.items ?? []).filter((x) => todo[x.i] && (x.d === "act" || x.d === "watch"));
      ignored += todo.length - keep.length;
      const events = keep.map((x) => {
        const c = todo[x.i] as (typeof todo)[number];
        return {
          workspaceId: p.workspaceId,
          projectId: p.id,
          competitorId: c.cid,
          kind: KIND[c.scope],
          title: String(x.title || `${c.scope} page changed`).slice(0, 140),
          note: `Page watch (${c.scope}): ${c.added.slice(0, 2).join(" · ").slice(0, 200)}`,
          url: c.url,
          importance: x.d === "act" ? ("high" as const) : ("medium" as const),
          occurredAt: today,
        };
      });
      kept = await addCompetitorEvents(db(), events);
      // Label the new events with the same decision, so the brief picks them up.
      if (kept) {
        const { competitorFeed } = await import("@signalyst/db");
        const fresh = await competitorFeed(db(), p.id, today, 100);
        const labels = await eventLabels(p);
        for (const x of keep) {
          const c = todo[x.i] as (typeof todo)[number];
          const e = fresh.find(
            (f) =>
              f.competitorId === c.cid &&
              f.title === String(x.title || `${c.scope} page changed`).slice(0, 140),
          );
          if (e && !labels[e.id])
            labels[e.id] = {
              d: x.d,
              area: x.area ?? "other",
              why: String(x.why ?? "").slice(0, 160),
              move: x.move ? String(x.move).slice(0, 160) : undefined,
              at: new Date().toISOString(),
            };
        }
        await setSetting(db(), p.workspaceId, `event_labels:${p.id}`, labels);
      }
    } else ignored += todo.length;

    const stats: WatchStats = {
      at: new Date().toISOString(),
      pages,
      noise,
      ignored,
      kept,
      baselines,
    };
    await setSetting(db(), p.workspaceId, `watch_noise:${p.id}`, stats);
    return [stats];
  });
}
