import "server-only";
import type { schema } from "@signalyst/db";
import { db } from "@/lib/server";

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
    // Scheduled KPI report to Slack, when due.
    await (await import("@/lib/share")).sendScheduledReport(p).catch(() => false);
    // New alerts to Slack, if a webhook is set.
    await (await import("@/lib/alerts")).sendNewAlertsToSlack(p).catch(() => 0);
    // AI answers once a week (each question × assistant is a web-search call).
    const geo = await import("@/lib/geo");
    const lastGeo = (await geo.geoRuns(p)).at(-1);
    if (!lastGeo || Date.now() - Date.parse(lastGeo.at) > 7 * 86400_000) await geo.startGeoRun(p);
    // Page text diffs (noise dropped), then labels, then the weekly brief once a week.
    await (await import("@/lib/page-watch")).startPageWatch(p);
    const d = await import("@/lib/decisions");
    await d.startLabelling(p);
    const { listBriefs } = await import("@signalyst/db");
    const last = (await listBriefs(db(), p.id, 1))[0];
    if (!last || Date.now() - Date.parse(last.createdAt) > 7 * 86400_000) await d.saveBrief(p);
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
