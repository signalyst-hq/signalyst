import "server-only";
import { getSetting, listCompetitors, setSetting } from "@signalyst/db";
import { aiEngines } from "@signalyst/plugins";
import { type Brand, brandsIn, type Named, urlsIn } from "@signalyst/shared";
import { aiStatus, askAi } from "@/lib/ai/engine";
import { jobState, type ProductProfile, runJob } from "@/lib/ai/jobs";
import { db } from "@/lib/server";
import { pool } from "@/lib/web-checks";

/**
 * AI search visibility: ask AI assistants the questions buyers ask, and record
 * which brands each answer names, in what order, how, and which pages it cites.
 * Engines: the AI connected in Settings, plus assistants added by plugins
 * (aiEngines in the registry). Runs on click or the user's schedule.
 */

type P = { id: string; workspaceId: string; name: string; url: string | null; currency: string };

export interface GeoAnswer {
  prompt: string;
  engine: string;
  named: Named[];
  you: Named | null;
  sources: string[];
  error?: string;
}

export interface GeoRun {
  at: string;
  engines: string[];
  answers: GeoAnswer[];
}

export const MAX_PROMPTS = 30;
const MAX_CALLS = 60;

export interface Engine {
  id: string;
  name: string;
  ready: () => boolean;
  keyName?: string;
  ask: (q: string, ws: string) => Promise<{ text: string; sources: string[] }>;
}

const _json = async <T>(url: string, init: RequestInit): Promise<T> => {
  const r = await fetch(url, { ...init, signal: AbortSignal.timeout(90_000) });
  if (!r.ok) throw new Error(`${new URL(url).hostname} said ${r.status}`);
  return (await r.json()) as T;
};

export const ENGINES: Engine[] = [
  {
    id: "connected",
    name: "Your AI (Settings)",
    ready: () => true,
    ask: async (q, ws) => {
      const text = await askAi(ws, {
        system:
          "Answer the user's question the way you normally would for a buyer, using a web search. Name specific products. End with the source URLs you used, one per line.",
        prompt: q,
        web: true,
        timeoutMs: 180_000,
      });
      return { text, sources: urlsIn(text) };
    },
  },
];

/** The connected AI, plus any assistants plugins add (Enterprise: Perplexity, ChatGPT, Gemini, Google AI Overviews). */
export const allEngines = (): Engine[] => [...ENGINES, ...(aiEngines() as Engine[])];
export const readyEngines = () => allEngines().filter((e) => e.ready());

export async function geoPrompts(p: P): Promise<{ prompts: string[]; suggested: boolean }> {
  const saved = await getSetting<string[] | null>(db(), p.workspaceId, `geo_prompts:${p.id}`);
  if (saved?.length) return { prompts: saved, suggested: false };
  // Until the user writes their own: buyer searches from the product profile.
  const prof = (await jobState<ProductProfile>(p, "product_profile"))?.items?.[0];
  const rivals = await listCompetitors(db(), p.id);
  const out = [
    ...(prof?.category ? [`What is the best ${prof.category.toLowerCase()}?`] : []),
    ...(prof?.searches ?? []).slice(0, 6),
    ...rivals.slice(0, 3).map((r) => `What are the best alternatives to ${r.name}?`),
  ];
  return { prompts: [...new Set(out)].slice(0, 10), suggested: true };
}

export async function saveGeoPrompts(p: { id: string; workspaceId: string }, prompts: string[]) {
  const clean = [...new Set(prompts.map((x) => x.trim()).filter((x) => x.length > 5))].slice(
    0,
    MAX_PROMPTS,
  );
  await setSetting(db(), p.workspaceId, `geo_prompts:${p.id}`, clean);
  return clean;
}

export async function geoRuns(p: { id: string; workspaceId: string }) {
  return (await getSetting<GeoRun[] | null>(db(), p.workspaceId, `geo_runs:${p.id}`)) ?? [];
}

export function geoState(p: { id: string; workspaceId: string }) {
  return jobState<{ answers: number }>(p, "geo");
}

export async function brandsFor(p: P): Promise<Brand[]> {
  const rivals = await listCompetitors(db(), p.id);
  const host = (() => {
    try {
      return p.url ? new URL(p.url).hostname : undefined;
    } catch {
      return undefined;
    }
  })();
  return [
    { name: p.name, domain: host },
    ...rivals.map((r) => ({ name: r.name, domain: r.domain })),
  ];
}

export async function startGeoRun(p: P) {
  if (!(await aiStatus(p.workspaceId)).ready) return;
  await runJob<{ answers: number }>(p, "geo", async () => {
    const { prompts } = await geoPrompts(p);
    const engines = readyEngines();
    const brands = await brandsFor(p);
    const jobs = prompts.flatMap((q) => engines.map((e) => ({ q, e }))).slice(0, MAX_CALLS);
    const answers = await pool(jobs, 3, async ({ q, e }): Promise<GeoAnswer> => {
      try {
        const r = await e.ask(q, p.workspaceId);
        const named = brandsIn(r.text, brands);
        return {
          prompt: q,
          engine: e.name,
          named,
          you: named.find((n) => n.name === p.name) ?? null,
          sources: r.sources.slice(0, 15),
        };
      } catch (err) {
        return {
          prompt: q,
          engine: e.name,
          named: [],
          you: null,
          sources: [],
          error: err instanceof Error ? err.message.slice(0, 120) : "Failed",
        };
      }
    });
    const runs = await geoRuns(p);
    runs.push({ at: new Date().toISOString(), engines: engines.map((e) => e.name), answers });
    await setSetting(db(), p.workspaceId, `geo_runs:${p.id}`, runs.slice(-20));
    return [{ answers: answers.length }];
  });
}

/** Pages AI answers cite when they name a competitor but not you: places to get onto. */
export function citedWithoutYou(run: GeoRun | undefined, you: string) {
  const out = new Map<string, { url: string; competitors: Set<string>; prompts: Set<string> }>();
  for (const a of run?.answers ?? []) {
    if (a.you || !a.named.length) continue;
    for (const url of a.sources) {
      const x = out.get(url) ?? { url, competitors: new Set(), prompts: new Set() };
      for (const n of a.named) if (n.name !== you) x.competitors.add(n.name);
      x.prompts.add(a.prompt);
      out.set(url, x);
    }
  }
  return [...out.values()]
    .map((x) => ({ url: x.url, competitors: [...x.competitors], prompts: [...x.prompts] }))
    .sort(
      (a, b) => b.competitors.length + b.prompts.length - (a.competitors.length + a.prompts.length),
    );
}
