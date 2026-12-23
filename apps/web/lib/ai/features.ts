import "server-only";
import { breakdownDaily } from "@signalyst/db";
import { addDays, todayIso } from "@signalyst/shared";
import { aiStatus, askAi, parseJson } from "@/lib/ai/engine";
import { type JobState, jobState, type ProductProfile, runJob } from "@/lib/ai/jobs";
import { type PlatformId, platformId } from "@/lib/platform";
import { db } from "@/lib/server";

/**
 * Features: the AI groups the product's tracked events, landing pages and error
 * issues into the features a founder would name, then says how each one is doing.
 * The numbers on the page are recomputed from synced data every time it loads.
 */

export interface Feature {
  name: string;
  what: string;
  /** Exact event names (Amplitude/PostHog breakdown). */
  events: string[];
  /** Landing page paths; a trailing * matches the prefix. */
  pages: string[];
  /** Error issue labels (Sentry breakdown), matched exactly or by substring. */
  errors: string[];
  /** The event that means the feature did its job, if any. */
  goal?: string | null;
  status: "healthy" | "watch" | "broken" | "unused";
  summary: string;
  looseEnds: string[];
  action: string;
}

type P = { id: string; workspaceId: string; name: string; url: string | null; currency: string };

const DIMS = [
  { key: "events", metric: "product.events", type: "event" },
  { key: "pages", metric: "traffic.visits", type: "landing_page" },
  { key: "errors", metric: "quality.errors", type: "issue" },
] as const;

type Row = { date: string; label: string; value: number };

async function rows(projectId: string, from: string, to: string) {
  const out = {} as Record<(typeof DIMS)[number]["key"], Row[]>;
  for (const d of DIMS)
    out[d.key] = await breakdownDaily(db(), {
      projectId,
      metric: d.metric,
      dimensionType: d.type,
      from,
      to,
    });
  // Pages: GA4 landing pages when there are enough of them, else Cloudflare's page list.
  if (new Set(out.pages.map((r) => r.label)).size < 4) {
    const cf = await breakdownDaily(db(), {
      projectId,
      metric: "traffic.visits",
      dimensionType: "page",
      from,
      to,
    });
    if (cf.length) out.pages = cf;
  }
  return out;
}

function totals(list: Row[], from: string, to: string) {
  const m = new Map<string, number>();
  for (const r of list)
    if (r.date >= from && r.date <= to) m.set(r.label, (m.get(r.label) ?? 0) + r.value);
  return m;
}

const pageMatch = (pattern: string, page: string) =>
  pattern.endsWith("*") ? page.startsWith(pattern.slice(0, -1)) : page === pattern;
const errorMatch = (pattern: string, label: string) =>
  label === pattern || label.toLowerCase().includes(pattern.toLowerCase());

export interface Series {
  cur: number;
  prev: number;
  /** One value per day of the current window, oldest first. */
  daily: number[];
}

export interface FeatureStats {
  usage: Series | null;
  visits: Series | null;
  errors: Series | null;
  goal: Series | null;
}

/** Usage, visits, errors and goal completions per feature, this window vs the one before. */
export async function featureStats(
  projectId: string,
  features: Feature[],
  days = 28,
  platform?: PlatformId,
): Promise<FeatureStats[]> {
  const to = todayIso();
  const from = addDays(to, -(days - 1));
  const prevFrom = addDays(from, -days);
  const data = await rows(projectId, prevFrom, to);
  if (platform) {
    // Event counts for this platform only; pages are web only; errors aren't split.
    const split = await breakdownDaily(db(), {
      projectId,
      metric: "product.events",
      dimensionType: "event_platform",
      from: prevFrom,
      to,
    });
    if (split.length)
      data.events = split
        .filter((r) => platformId(r.label.slice(r.label.lastIndexOf("|") + 1)) === platform)
        .map((r) => ({ ...r, label: r.label.slice(0, r.label.lastIndexOf("|")) }));
    if (platform !== "web") data.pages = [];
  }
  const dates = Array.from({ length: days }, (_, i) => addDays(from, i));
  const series = (list: Row[], match: (label: string) => boolean): Series | null => {
    const hit = list.filter((r) => match(r.label));
    if (!hit.length) return null;
    const byDate = new Map<string, number>();
    for (const r of hit) byDate.set(r.date, (byDate.get(r.date) ?? 0) + r.value);
    const daily = dates.map((d) => byDate.get(d) ?? 0);
    const prev = hit.filter((r) => r.date < from).reduce((s, r) => s + r.value, 0);
    return { cur: daily.reduce((s, v) => s + v, 0), prev, daily };
  };
  return features.map((f) => ({
    usage: f.events.length ? series(data.events, (l) => f.events.includes(l)) : null,
    visits: f.pages.length ? series(data.pages, (l) => f.pages.some((p) => pageMatch(p, l))) : null,
    errors: f.errors.length
      ? series(data.errors, (l) => f.errors.some((e) => errorMatch(e, l)))
      : null,
    goal: f.goal ? series(data.events, (l) => l === f.goal) : null,
  }));
}

const SYSTEM = `You are a product analyst for a small startup. You get the product's tracked events, landing pages and error issues, each with its total for the last 28 days and the 28 days before. Group them into the 4 to 8 features a founder would name (like "Sign up", "Checkout", "Weekly brief", "Search"), then say how each one is doing.

Rules:
- Use only the labels given, copied exactly. events and errors hold exact labels; pages hold exact paths, or a prefix ending in * (like "/blog/*").
- A label belongs to at most one feature. Skip labels that fit nothing.
- goal: the one event that means the feature did its job (e.g. "checkout_completed"), or null.
- status: broken (errors up sharply or usage collapsed), watch (worrying trend or a loose end), healthy, or unused (almost no usage).
- summary: one sentence with the real numbers, max 140 characters.
- looseEnds: 0-3 concrete problems or gaps the numbers show (an error tied to the feature, a step people drop at, a page that lost visits), each max 110 characters. Never invent numbers.
- action: the single most useful next step, max 110 characters.
- Plain words, no hype.
Reply with JSON only: an array of {name, what, events, pages, errors, goal, status, summary, looseEnds, action}. what: max 12 words.`;

export async function startFeatures(p: P) {
  if (!(await aiStatus(p.workspaceId)).ready) return;
  await runJob<Feature>(p, "features", async () => {
    const to = todayIso();
    const from = addDays(to, -27);
    const prevFrom = addDays(from, -28);
    const prevTo = addDays(from, -1);
    const data = await rows(p.id, prevFrom, to);
    const describe = (list: Row[], limit: number) => {
      const cur = totals(list, from, to);
      const prev = totals(list, prevFrom, prevTo);
      return [...new Set([...cur.keys(), ...prev.keys()])]
        .map((l) => ({ l, c: cur.get(l) ?? 0, p: prev.get(l) ?? 0 }))
        .sort((a, b) => b.c + b.p - (a.c + a.p))
        .slice(0, limit)
        .map((x) => `- ${x.l}: ${Math.round(x.c)} (before: ${Math.round(x.p)})`)
        .join("\n");
    };
    const events = describe(data.events, 90);
    const pages = describe(data.pages, 50);
    const errors = describe(data.errors, 40);
    if (!events && !pages && !errors)
      throw new Error(
        "No per-event, per-page or per-error data yet. Connect Amplitude or PostHog, GA4 and Sentry, then sync.",
      );
    const profile = (await jobState<ProductProfile>(p, "product_profile"))?.items?.[0];
    const text = await askAi(p.workspaceId, {
      system: SYSTEM,
      prompt: `Product: ${p.name}${p.url ? ` (${p.url})` : ""}${profile ? `\n${profile.oneLiner}. ${profile.whatItDoes}` : ""}

Events (last 28 days):
${events || "(none)"}

Landing pages (visits, last 28 days):
${pages || "(none)"}

Error issues (last 28 days; Sentry keeps 14 days per issue):
${errors || "(none)"}

Group these into features and say how each is doing. JSON only.`,
      timeoutMs: 240_000,
    });
    const list = parseJson<Feature[]>(text);
    if (!Array.isArray(list) || !list.length) throw new Error("The AI returned no features.");
    const known = {
      events: new Set(data.events.map((r) => r.label)),
      errors: [...new Set(data.errors.map((r) => r.label))],
    };
    return list.slice(0, 8).map((f) => ({
      ...f,
      events: (f.events ?? []).filter((e) => known.events.has(e)),
      pages: (f.pages ?? []).filter((x) => typeof x === "string" && x.startsWith("/")),
      errors: (f.errors ?? []).filter((e) => known.errors.some((l) => errorMatch(e, l))),
      goal: f.goal && known.events.has(f.goal) ? f.goal : null,
      looseEnds: (f.looseEnds ?? []).slice(0, 3),
    }));
  });
}

export function featuresState(p: { id: string; workspaceId: string }) {
  return jobState<Feature>(p, "features") as Promise<JobState<Feature> | null>;
}
