import "server-only";
import { randomBytes } from "node:crypto";
import { getProject, getSetting, setSetting } from "@signalyst/db";
import { db } from "@/lib/server";

/**
 * Read-only dashboard links: /s/<token> shows a project's KPI snapshot to anyone
 * with the link, nothing else. Revoking deletes the token.
 */
export async function shareToken(p: { id: string; workspaceId: string }) {
  return getSetting<string | null>(db(), p.workspaceId, `share_token:${p.id}`);
}

export async function toggleShareToken(p: { id: string; workspaceId: string }) {
  const cur = await shareToken(p);
  if (cur) {
    await setSetting(db(), "public", `share_dash:${cur}`, { revoked: true });
    await setSetting(db(), p.workspaceId, `share_token:${p.id}`, "");
    return null;
  }
  const t = randomBytes(15).toString("base64url");
  await setSetting(db(), "public", `share_dash:${t}`, { ws: p.workspaceId, pid: p.id });
  await setSetting(db(), p.workspaceId, `share_token:${p.id}`, t);
  return t;
}

export async function sharedProject(token: string) {
  if (!/^[A-Za-z0-9_-]{12,40}$/.test(token)) return null;
  const ref = await getSetting<{ ws?: string; pid?: string } | null>(
    db(),
    "public",
    `share_dash:${token}`,
  );
  if (!ref?.pid || !ref.ws) return null;
  const p = await getProject(db(), ref.pid);
  if (!p || p.workspaceId !== ref.ws) return null;
  return (await shareToken(p)) === token ? p : null;
}

/** Scheduled report to Slack: off, weekly or monthly. */
export type ReportEvery = "off" | "week" | "month";

export async function reportSchedule(p: { id: string; workspaceId: string }): Promise<ReportEvery> {
  const v = await getSetting<{ every?: ReportEvery } | null>(
    db(),
    p.workspaceId,
    `report_schedule:${p.id}`,
  );
  return v?.every === "week" || v?.every === "month" ? v.every : "off";
}

export async function setReportSchedule(
  p: { id: string; workspaceId: string },
  every: ReportEvery,
) {
  await setSetting(db(), p.workspaceId, `report_schedule:${p.id}`, { every });
}

/** Post the KPI report to Slack when it's due. Runs only on the user's refresh schedule. */
export async function sendScheduledReport(p: {
  id: string;
  workspaceId: string;
  name: string;
  currency: string;
}) {
  const every = await reportSchedule(p);
  if (every === "off") return false;
  const lastKey = `report_sent:${p.id}`;
  const last = await getSetting<string | null>(db(), p.workspaceId, lastKey);
  if (last && Date.now() - Date.parse(last) < (every === "week" ? 7 : 30) * 86400_000 - 3600_000)
    return false;
  const { slackWebhook, sendBriefToSlack } = await import("@/lib/decisions");
  const url = await slackWebhook(p);
  if (!url) return false;
  const { kpiSnapshot } = await import("@/lib/kpi");
  await sendBriefToSlack(url, (await kpiSnapshot(p, every)).markdown);
  await setSetting(db(), p.workspaceId, lastKey, new Date().toISOString());
  return true;
}
