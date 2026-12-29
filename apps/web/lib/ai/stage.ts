import "server-only";
import { getSetting } from "@signalyst/db";
import type { MetricKey } from "@signalyst/shared";
import { visibility } from "@/lib/ai/jobs";
import { mentionsState } from "@/lib/ai/mentions";
import { metricWithPrevious, period } from "@/lib/data";
import { inputLines, projectInputs } from "@/lib/project-inputs";
import { db } from "@/lib/server";

/**
 * Where a project is today, inferred from its own data, so Opportunities can pick
 * what fits: a week-old app with no audience needs comments and directory
 * listings, not a podcast tour or a big launch.
 */
export type Stage = "pre-launch" | "just launched" | "growing" | "established";

export interface ProjectStatus {
  stage: Stage;
  /** The numbers the stage came from, in plain words, for the AI and the page. */
  facts: string[];
  /** One line on what fits this stage. */
  focus: string;
  /** What the founder told Signalyst (Overview → About this project). */
  founder: string[];
}

const FOCUS: Record<Stage, string> = {
  "pre-launch":
    "No audience yet: build presence where buyers already talk (helpful replies, karma, small communities), collect a waitlist, get listed in free directories. Skip launches and press until there is something to try.",
  "just launched":
    "Small audience, little brand: answer threads where people ask for this, earn karma before posting, free directory listings and awesome lists, a few honest build-in-public posts, long-tail searches with little competition. Big launches (Product Hunt, Show HN) once, when the product is ready to be tried; no paid ads, podcasts or guest posts on big sites yet.",
  growing:
    "Some traction: turn what works into a habit, write for searches you already rank 8-30 for, comparison and alternative pages, guest posts and podcasts in the niche, launches on bigger sites.",
  established:
    "Known brand: defend and widen, comparison pages against every rival, partnerships, podcasts and conferences, roundups and press, user stories.",
};

async function sum(projectId: string, metric: MetricKey) {
  const k = await metricWithPrevious(projectId, metric, period("28d")).catch(() => null);
  return k ? { now: Math.round(k.current), before: Math.round(k.previous) } : null;
}

export async function projectStatus(p: {
  id: string;
  workspaceId: string;
  createdAt?: string;
}): Promise<ProjectStatus> {
  const [visits, users, active, impressions, clicks, vis, men, inputs, tplId] = await Promise.all([
    sum(p.id, "traffic.visits"),
    sum(p.id, "traffic.users"),
    sum(p.id, "product.active_users" as MetricKey),
    sum(p.id, "search.impressions"),
    sum(p.id, "search.clicks"),
    visibility(p).catch(() => ({ v: undefined })),
    mentionsState(p).catch(() => null),
    projectInputs(p),
    getSetting<string | null>(db(), p.workspaceId, `stage_template:${p.id}`),
  ]);
  const listed = (vis.v?.listings ?? []).filter((l) => l.listed).length;
  const listings = vis.v?.listings?.length ?? 0;
  const links = vis.v?.backlinks?.length ?? 0;
  const mentions = men?.items?.[0]?.mentions?.length ?? 0;

  const traffic = Math.max(visits?.now ?? 0, users?.now ?? 0);
  const audience = Math.max(traffic, active?.now ?? 0);
  const seen = !!(visits || users || active || impressions);
  const launched = inputs.launched ? Date.parse(inputs.launched) : Number.NaN;
  const daysLive = Number.isNaN(launched) ? null : (Date.now() - launched) / 86400_000;
  // With no data yet, trust the stage picked at setup.
  const fromTemplate: Stage =
    tplId === "revenue" ? "growing" : tplId === "launched" ? "just launched" : "pre-launch";
  let stage: Stage = !seen
    ? fromTemplate
    : audience < 1000 && (impressions?.now ?? 0) < 20000 && mentions < 15
      ? audience < 30 && (impressions?.now ?? 0) < 500 && mentions === 0
        ? "pre-launch"
        : "just launched"
      : audience < 30000
        ? "growing"
        : "established";
  // The founder's launch date beats a guess from thin data.
  if (daysLive !== null && daysLive < 0) stage = "pre-launch";
  else if (daysLive !== null && daysLive < 120 && stage === "pre-launch") stage = "just launched";

  const line = (label: string, x: { now: number; before: number } | null) =>
    x ? `${label}: ${x.now} in the last 28 days (${x.before} the 28 days before)` : null;
  const facts = [
    line("Website visits", visits),
    line("Website visitors", users),
    line("Active users in the app", active),
    line("Google search impressions", impressions),
    line("Google search clicks", clicks),
    listings ? `Listed on ${listed} of ${listings} directories that matter` : null,
    vis.v ? `Pages linking to the site found: ${links}` : null,
    men ? `Mentions found on the web: ${mentions}` : null,
    p.createdAt ? `Tracked in Signalyst since ${p.createdAt.slice(0, 10)}` : null,
  ].filter((x): x is string => !!x);
  return { stage, facts, focus: FOCUS[stage], founder: inputLines(inputs) };
}

/** The block every Opportunities prompt starts from. */
export function statusBlock(s: ProjectStatus) {
  return `CURRENT STATUS (pick and rank everything for this, not for a generic product)
Stage: ${s.stage}
${s.facts.map((f) => `- ${f}`).join("\n")}
What fits this stage: ${s.focus}
${s.founder.length ? `From the founder:\n${s.founder.map((f) => `- ${f}`).join("\n")}` : "The founder has not answered the project questions yet."}
Assume the founder's Reddit, X and Hacker News accounts are new with little karma or following unless the numbers say otherwise: favour places that welcome new members, flag where karma or account age is needed, and suggest helpful replies there first.`;
}
