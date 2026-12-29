import "server-only";
import { competitorFeed, getSetting, insertBrief, setSetting } from "@signalyst/db";
import {
  AREAS,
  type Area,
  addDays,
  type BriefLabel,
  briefMarkdown,
  type Decision,
  todayIso,
} from "@signalyst/shared";
import { aiStatus, askAi, parseJson } from "@/lib/ai/engine";
import { jobState, type ProductProfile, runJob } from "@/lib/ai/jobs";
import { db } from "@/lib/server";

/**
 * A decision for every competitor change: ignore it, watch it, or act this week,
 * with why and a suggested move. Labelled on click (one AI call, no web search,
 * at most 60 changes), never on a schedule unless automatic refresh is on.
 */
export type { Area, Decision } from "@signalyst/shared";
export { AREA_LABEL, AREAS, DECISION_LABEL } from "@signalyst/shared";

export interface Label extends BriefLabel {
  at: string;
}

type P = { id: string; workspaceId: string; name: string; url: string | null; currency: string };

const key = (pid: string) => `event_labels:${pid}`;

export async function eventLabels(p: { id: string; workspaceId: string }) {
  return (await getSetting<Record<string, Label> | null>(db(), p.workspaceId, key(p.id))) ?? {};
}

export function labelsState(p: { id: string; workspaceId: string }) {
  return jobState<{ labelled: number }>(p, "labels");
}

const SYSTEM = `You triage competitor changes for a founder. For each change decide:
- act: it changes a deal, a price comparison or a buyer's choice this month; do something this week.
- watch: could matter if it continues or grows; note it and look again.
- ignore: routine (small pages, minor releases, listings, generic posts).
Be strict: most changes are ignore; act is rare.
For each: {i, d (act|watch|ignore), area (pricing|positioning|product|hiring|other), why (one line, max 110, about what it means for this product), move (for act or watch: one concrete move, max 110; omit for ignore)}.
Reply with JSON only: {labels: [...]}.`;

/** Label the changes from the last 60 days that have no label yet. */
export async function startLabelling(p: P) {
  if (!(await aiStatus(p.workspaceId)).ready) return;
  await runJob<{ labelled: number }>(p, "labels", async () => {
    const [feed, have, prof] = await Promise.all([
      competitorFeed(db(), p.id, addDays(todayIso(), -60), 300),
      eventLabels(p),
      jobState<ProductProfile>(p, "product_profile"),
    ]);
    const todo = feed.filter((e) => !have[e.id]).slice(0, 60);
    if (!todo.length) return [{ labelled: 0 }];
    const pr = prof?.items?.[0];
    const text = await askAi(p.workspaceId, {
      system: SYSTEM,
      prompt: `Our product: ${p.name} (${p.url ?? "no site"})${pr ? `: ${pr.whatItDoes}. Category: ${pr.category}.` : ""}

Changes:
${todo.map((e, i) => `[${i}] ${e.occurredAt.slice(0, 10)} ${e.competitor} · ${e.kind} · ${e.title}${e.note ? ` (${e.note})` : ""}`).join("\n")}

Reply with JSON only.`,
    });
    const out = parseJson<{
      labels?: { i: number; d: Decision; area: Area; why: string; move?: string }[];
    }>(text);
    const now = new Date().toISOString();
    const next = { ...(await eventLabels(p)) };
    let n = 0;
    for (const l of out.labels ?? []) {
      const e = todo[l.i];
      if (!e || !["act", "watch", "ignore"].includes(l.d)) continue;
      next[e.id] = {
        d: l.d,
        area: AREAS.includes(l.area) ? l.area : "other",
        why: String(l.why ?? "").slice(0, 160),
        move: l.move ? String(l.move).slice(0, 160) : undefined,
        at: now,
      };
      n++;
    }
    await setSetting(db(), p.workspaceId, key(p.id), next);
    return [{ labelled: n }];
  });
}

/**
 * The weekly brief: Act and Watch changes from the last 7 days, grouped by area.
 * Built from labels already saved (no AI here), so it's free to make.
 */
export async function composeBrief(p: P, days = 7) {
  const to = todayIso();
  const from = addDays(to, -(days - 1));
  const { allGapActions } = await import("@/lib/gap");
  const [feed, labels, gaps] = await Promise.all([
    competitorFeed(db(), p.id, from, 300),
    eventLabels(p),
    allGapActions(p),
  ]);
  const b = briefMarkdown(
    p.name,
    feed,
    labels,
    gaps.map((g) => ({ competitor: g.competitor, ...g.a })),
  );
  // Funnels: first-to-last conversion this week vs last week.
  const { funnels, runFunnel } = await import("@/lib/funnels");
  const { overallConversion } = await import("@signalyst/shared");
  const { period } = await import("@/lib/data");
  const fl: string[] = [];
  for (const f of await funnels(p)) {
    const o = overallConversion((await runFunnel(p.id, f, period("7d"))).rows);
    if (o.now == null) continue;
    const pc = (x: number | null) => (x == null ? "—" : `${(x * 100).toFixed(1)}%`);
    fl.push(`- **${f.name}**: ${pc(o.now)} end to end (was ${pc(o.before)})`);
  }
  const content = fl.length ? `${b.content}\n\n### Funnels\n\n${fl.join("\n")}` : b.content;
  return { from, to, ...b, content };
}

export async function saveBrief(p: P) {
  const b = await composeBrief(p);
  return insertBrief(db(), {
    workspaceId: p.workspaceId,
    projectId: p.id,
    periodStart: b.from,
    periodEnd: b.to,
    content: b.content,
  });
}

/** Optional Slack incoming webhook per project, set in Settings → This project. */
export async function slackWebhook(p: { id: string; workspaceId: string }) {
  return (
    (await getSetting<{ url: string } | null>(db(), p.workspaceId, `slack_webhook:${p.id}`))?.url ??
    null
  );
}

export async function setSlackWebhook(p: { id: string; workspaceId: string }, url: string) {
  await setSetting(db(), p.workspaceId, `slack_webhook:${p.id}`, { url });
}

export async function sendBriefToSlack(url: string, content: string) {
  // Slack mrkdwn: **bold** → *bold*, [t](u) → <u|t>, headings → bold.
  const text = content
    .replace(/^#+\s*(.+)$/gm, "*$1*")
    .replace(/\*\*(.+?)\*\*/g, "*$1*")
    .replace(/\[([^\]]+)\]\((https?:[^)]+)\)/g, "<$2|$1>")
    .slice(0, 39000);
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ text }),
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`Slack said ${res.status}`);
}
