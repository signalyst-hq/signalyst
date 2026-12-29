import "server-only";
import type { schema } from "@signalyst/db";

/**
 * The AI checks an automatic refresh runs for a project: re-pull competitors whose
 * last pull is over a week old (two at most), re-check mentions, features and
 * opportunities weekly, and group copies of the same to-do. Called only by
 * lib/auto-refresh.ts, which is off unless the workspace turns it on.
 */
export async function monitorProject(p: typeof schema.projects.$inferSelect) {
  try {
    const { refreshStale } = await import("@/lib/ai/rivals");
    await refreshStale(p, 7, 2);
    await refreshWeekly(p);
    await (await import("@/lib/actions")).collectActions(p);
  } catch (err) {
    console.error("[signalyst] monitor", err);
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
