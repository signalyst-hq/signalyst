import "server-only";
import { schema } from "@signalyst/db";
import { aiStatus } from "@/lib/ai/engine";
import { db } from "@/lib/server";

/**
 * Competitor monitoring: every 6 hours, re-pull any competitor whose last pull is
 * over a week old (a few per project per tick, one at a time). Each pull diffs
 * against the last one, so changes land in Monitoring and suggestions refresh.
 */
let ticking = false;

export async function monitorTick() {
  if (ticking) return;
  ticking = true;
  try {
    const { refreshStale } = await import("@/lib/ai/rivals");
    const all = (await db().select().from(schema.projects)).filter((p) => !p.demo);
    for (const p of all) {
      if (!(await aiStatus(p.workspaceId)).ready) continue;
      await refreshStale(p, 7, 2);
      await refreshWeekly(p);
      // Group copies of the same to-do so ticking one ticks the rest.
      await (await import("@/lib/actions")).collectActions(p);
    }
  } catch (err) {
    console.error("[signalyst] competitor monitor", err);
  } finally {
    ticking = false;
  }
}

/** Mentions, features and places to help are re-checked once a week, like competitors. */
async function refreshWeekly(p: typeof schema.projects.$inferSelect) {
  const week = 7 * 24 * 3600_000;
  const old = (s: { finishedAt?: string; status: string } | null) =>
    !s || (s.status !== "running" && Date.now() - Date.parse(s.finishedAt ?? "1970") > week);
  const { mentionsState, startMentions } = await import("@/lib/ai/mentions");
  const { featuresState, startFeatures } = await import("@/lib/ai/features");
  if (p.url && old(await mentionsState(p))) await startMentions(p);
  if (old(await featuresState(p))) await startFeatures(p);
  const { communityState, startCommunity } = await import("@/lib/ai/community");
  if (p.url && old(await communityState(p))) await startCommunity(p);
}

export function startMonitor() {
  const g = globalThis as unknown as { __signalystMonitor?: NodeJS.Timeout };
  if (g.__signalystMonitor) return;
  g.__signalystMonitor = setInterval(() => void monitorTick(), 6 * 3600_000);
  setTimeout(() => void monitorTick(), 90_000);
}
