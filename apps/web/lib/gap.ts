import "server-only";
import {
  competitorFeed,
  competitorSeries,
  getSetting,
  listCompetitors,
  setSetting,
} from "@signalyst/db";
import { addDays, compare, type GapRow, gapText, todayIso, trendOf } from "@signalyst/shared";
import { aiStatus, askAi, parseJson } from "@/lib/ai/engine";
import { jobState, type ProductProfile, visibility } from "@/lib/ai/jobs";
import { CAT_LABEL, CATS, rivalState } from "@/lib/ai/rivals";
import { metricWithPrevious, period } from "@/lib/data";
import { type Decision, eventLabels } from "@/lib/decisions";
import type { RivalFacts } from "@/lib/rival-facts";
import { db } from "@/lib/server";

/**
 * Head-to-head: us vs one competitor on every dimension Signalyst has data for,
 * who's ahead and by how much, whether the gap is widening or closing, where
 * they moved ahead this week, and the five things to do next.
 */

type P = { id: string; workspaceId: string; name: string; url: string | null; currency: string };

export interface GapAction {
  title: string;
  why: string;
  effort: "low" | "medium" | "high";
  impact: "low" | "medium" | "high";
  d: Decision;
}

export interface GapActions {
  at: string;
  items: GapAction[];
}

const n = (x: number | null | undefined) => (x == null ? "—" : Math.round(x).toLocaleString("en"));
const sumFollowers = (xs: { followers?: number | null }[] | undefined) => {
  const v = (xs ?? []).map((s) => s.followers ?? 0).filter((x) => x > 0);
  return v.length ? v.reduce((a, b) => a + b, 0) : null;
};
const firstPrice = (s: string | undefined) => {
  const m = /\$\s?(\d+(?:\.\d+)?)/.exec(s ?? "");
  return m ? Number(m[1]) : null;
};
const posts30 = (f: RivalFacts | null | undefined) => {
  const since = addDays(todayIso(), -30);
  return f?.feed ? f.feed.posts.filter((x) => x.date >= since).length : null;
};

async function seriesAt(cid: string, metric: string, daysAgo: number) {
  const rows = await competitorSeries(db(), cid, metric, addDays(todayIso(), -(daysAgo + 7)));
  const target = addDays(todayIso(), -daysAgo);
  const before = rows.filter((r) => r.date <= target);
  return { now: rows.at(-1)?.value ?? null, past: before.at(-1)?.value ?? null };
}

export async function gapRows(p: P, cid: string): Promise<GapRow[]> {
  const [state, own, prof, vis, feed, gsc, scoreYou, scoreThem, listings30, social30] =
    await Promise.all([
      rivalState(p.workspaceId, cid),
      getSetting<RivalFacts | null>(db(), p.workspaceId, `own_facts:${p.id}`),
      jobState<ProductProfile>(p, "product_profile"),
      visibility(p),
      competitorFeed(db(), p.id, addDays(todayIso(), -90), 300),
      metricWithPrevious(p.id, "search.clicks", period("28d")).catch(() => null),
      seriesAt(cid, "score.you", 30),
      seriesAt(cid, "score.them", 30),
      seriesAt(cid, "listings", 30),
      seriesAt(cid, "social.followers", 30),
    ]);
  const rp = state?.profile;
  const rows: GapRow[] = [];
  const row = (
    id: string,
    label: string,
    you: number | null,
    them: number | null,
    o: {
      unit?: string;
      higherIsBetter?: boolean;
      fmt?: (x: number | null) => string;
      trend?: GapRow["trend"];
      note?: string;
    } = {},
  ) => {
    const c = compare(you, them, { higherIsBetter: o.higherIsBetter ?? true });
    const f = o.fmt ?? n;
    rows.push({
      id,
      label,
      you: f(you),
      them: f(them),
      verdict: c.verdict,
      gap: gapText(c, o.unit ?? "", { ratios: o.unit !== " pts" }),
      trend: o.trend ?? null,
      note: o.note,
    });
  };

  // Overall and per-area scores (0-100, both sides scored on the same facts).
  if (rp) {
    const gNow =
      scoreYou.now != null && scoreThem.now != null ? scoreYou.now - scoreThem.now : null;
    const gThen =
      scoreYou.past != null && scoreThem.past != null ? scoreYou.past - scoreThem.past : null;
    const avg = (k: "you" | "them") => CATS.reduce((s, c) => s + rp.scores[c][k], 0) / CATS.length;
    row("overall", "Overall score", avg("you"), avg("them"), {
      unit: " pts",
      trend: trendOf(gNow, gThen),
    });
    for (const c of CATS)
      row(`score.${c}`, CAT_LABEL[c], rp.scores[c].you, rp.scores[c].them, {
        unit: " pts",
        note: rp.scores[c].why,
      });
  }

  // Concrete facts, where both sides are known.
  const answers = vis.v?.aiAnswers ?? [];
  const rival = (await listCompetitors(db(), p.id)).find((r) => r.id === cid);
  if (answers.length && rival) {
    const you = answers.filter((a) => a.mentioned).length;
    const them = answers.filter((a) =>
      a.whoIsMentioned.some((w) =>
        w.toLowerCase().includes(rival.name.toLowerCase().split(/[ .]/)[0] ?? ""),
      ),
    ).length;
    row("ai", "AI answers that name you", you, them, {
      fmt: (x) => (x == null ? "—" : `${x} of ${answers.length}`),
    });
  }
  row(
    "price",
    "Cheapest paid plan",
    firstPrice(prof?.items?.[0]?.pricing),
    rp?.pricing.entry ?? null,
    {
      higherIsBetter: false,
      fmt: (x) => (x == null ? "—" : `$${x}`),
      unit: "",
    },
  );
  const listed = (vis.v?.listings ?? []).filter((l) => l.listed).length;
  row("listings", "Directory listings", vis.v ? listed : null, rp?.listings.length ?? null, {
    trend:
      listings30.now != null && listings30.past != null
        ? trendOf(listed - listings30.now, listed - listings30.past)
        : null,
  });
  row(
    "content",
    "Posts in the last 30 days",
    posts30(own),
    posts30(rp?.facts as RivalFacts | undefined),
  );
  const launches = (since: number) =>
    feed.filter(
      (e) =>
        e.competitorId === cid &&
        e.kind === "launch" &&
        e.occurredAt >= addDays(todayIso(), -since),
    ).length;
  rows.push({
    id: "launches",
    label: "Launches and releases (90 days)",
    you: "—",
    them: String(launches(90)),
    verdict: "unknown",
    gap: `${launches(30)} in the last 30 days`,
    trend: null,
  });
  const youSocial = sumFollowers(own?.socials);
  const themSocial = sumFollowers(rp?.social);
  row("social", "Social followers", youSocial, themSocial, {
    trend:
      youSocial != null && social30.now != null && social30.past != null
        ? trendOf(youSocial - social30.now, youSocial - social30.past)
        : null,
  });
  const best = (rp?.reviews ?? [])
    .filter((r) => r.count)
    .sort((a, b) => (b.count ?? 0) - (a.count ?? 0))[0];
  const ownApp = (own?.apps ?? []).sort((a, b) => b.ratings - a.ratings)[0];
  row("reviews", "Reviews", ownApp?.ratings ?? null, best?.count ?? null, {
    note: best ? `${best.site} ${best.rating ?? "?"}/5` : undefined,
  });
  rows.push({
    id: "search",
    label: "Google search clicks (28 days)",
    you: n(gsc?.current ?? null),
    them: rp?.keywords.length ? `${rp.keywords.length} keywords targeted` : "—",
    verdict: "unknown",
    gap: "no traffic data for competitors",
    trend: null,
  });
  return rows;
}

/** Changes from the last 7 days where they gained ground. */
export async function movedAhead(p: { id: string; workspaceId: string }, cid: string) {
  const [feed, labels] = await Promise.all([
    competitorFeed(db(), p.id, addDays(todayIso(), -7), 100),
    eventLabels(p),
  ]);
  return feed
    .filter((e) => e.competitorId === cid)
    .filter((e) => labels[e.id]?.d !== "ignore")
    .filter((e) => labels[e.id] || ["launch", "pricing", "listing", "press"].includes(e.kind))
    .map((e) => ({ ...e, label: labels[e.id] }));
}

const key = (pid: string, cid: string) => `gap_actions:${pid}:${cid}`;

export async function gapActions(p: { id: string; workspaceId: string }, cid: string) {
  return getSetting<GapActions | null>(db(), p.workspaceId, key(p.id, cid));
}

/** All saved gap actions for a project's competitors, for the weekly brief. */
export async function allGapActions(p: { id: string; workspaceId: string }) {
  const rivals = await listCompetitors(db(), p.id);
  const out: { competitor: string; a: GapAction }[] = [];
  for (const r of rivals) {
    const g = await gapActions(p, r.id);
    for (const a of g?.items ?? []) out.push({ competitor: r.name, a });
  }
  return out;
}

const SYSTEM = `You turn a head-to-head comparison into the five most useful things a founder can do next to close gaps or widen leads against this competitor. Concrete only: name the page, keyword, feature, listing or message. Rank by impact for effort.
Each: {title (max 100, an instruction), why (max 140, tied to a row or change below), effort (low|medium|high), impact (low|medium|high), d (act = do this week | watch = keep an eye on | ignore = not worth it now)}.
Reply with JSON only: {items: [...]}.`;

/** One AI call (no web search) on the scorecard, recent moves and suggestions already known. */
export async function generateGapActions(p: P, cid: string): Promise<GapActions> {
  if (!(await aiStatus(p.workspaceId)).ready) throw new Error("Connect an AI first.");
  const rival = (await listCompetitors(db(), p.id)).find((r) => r.id === cid);
  if (!rival) throw new Error("Competitor not found.");
  const [rows, moves, state, vis] = await Promise.all([
    gapRows(p, cid),
    movedAhead(p, cid),
    rivalState(p.workspaceId, cid),
    visibility(p),
  ]);
  const cites = (vis.v?.gaps ?? []).filter((g) =>
    g.competitors.some((c) => c.toLowerCase().includes(rival.name.toLowerCase())),
  );
  const text = await askAi(p.workspaceId, {
    system: SYSTEM,
    prompt: `Us: ${p.name} (${p.url ?? ""}) vs ${rival.name} (${rival.domain})

Scorecard (you | them | verdict | gap | trend):
${rows.map((r) => `- ${r.label}: ${r.you} | ${r.them} | ${r.verdict} | ${r.gap} | ${r.trend ?? "-"}${r.note ? ` (${r.note})` : ""}`).join("\n")}

Their moves this week:
${moves.map((m) => `- ${m.title}${m.label ? ` [${m.label.d}: ${m.label.why}]` : ""}`).join("\n") || "(none)"}

Pages and lists that name them but not us:
${cites.map((g) => `- ${g.source} ${g.url}`).join("\n") || "(none known)"}

Earlier suggestions:
${(state?.profile?.suggestions ?? []).map((s) => `- ${s.text}`).join("\n") || "(none)"}

Reply with JSON only.`,
  });
  const out = parseJson<{ items?: GapAction[] }>(text);
  const L = ["low", "medium", "high"] as const;
  const g: GapActions = {
    at: new Date().toISOString(),
    items: (out.items ?? [])
      .filter((x) => x?.title)
      .slice(0, 5)
      .map((x) => ({
        title: String(x.title).slice(0, 120),
        why: String(x.why ?? "").slice(0, 160),
        effort: L.includes(x.effort) ? x.effort : "medium",
        impact: L.includes(x.impact) ? x.impact : "medium",
        d: x.d === "act" || x.d === "ignore" ? x.d : "watch",
      })),
  };
  await setSetting(db(), p.workspaceId, key(p.id, cid), g);
  return g;
}
