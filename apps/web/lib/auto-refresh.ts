import "server-only";
import { getSetting, listConnections, schema, setSetting } from "@signalyst/db";
import { syncConnection } from "@signalyst/jobs";
import { addDays, todayIso } from "@signalyst/shared";
import { aiStatus } from "@/lib/ai/engine";
import { db, deps } from "@/lib/server";

/**
 * Automatic refresh, per workspace, off by default: pulling fresh numbers is cheap,
 * but the AI checks that follow (competitors, mentions, features, opportunities)
 * spend AI credits. With it off, nothing runs until someone clicks a refresh button.
 */
export type RefreshEvery = "off" | "6h" | "12h" | "24h";

export const REFRESH_OPTIONS: { value: RefreshEvery; label: string }[] = [
  { value: "off", label: "Off: only when I click refresh" },
  { value: "6h", label: "Every 6 hours" },
  { value: "12h", label: "Every 12 hours" },
  { value: "24h", label: "Once a day" },
];

const HOURS: Record<Exclude<RefreshEvery, "off">, number> = { "6h": 6, "12h": 12, "24h": 24 };
const KEY = "auto_refresh";
const LAST = "auto_refresh_last";

export async function autoRefresh(workspaceId: string): Promise<RefreshEvery> {
  const v = await getSetting<{ every?: RefreshEvery } | null>(db(), workspaceId, KEY);
  return v?.every && v.every in HOURS ? v.every : "off";
}

export async function setAutoRefresh(workspaceId: string, every: RefreshEvery) {
  await setSetting(db(), workspaceId, KEY, { every });
}

/** A project's own choice, or "inherit" to follow the workspace default. */
export type ProjectRefresh = RefreshEvery | "inherit";

export async function projectRefresh(p: { id: string; workspaceId: string }) {
  const v = await getSetting<{ every?: ProjectRefresh } | null>(
    db(),
    p.workspaceId,
    `${KEY}:${p.id}`,
  );
  return v?.every && (v.every === "inherit" || v.every in HOURS || v.every === "off")
    ? v.every
    : "inherit";
}

export async function setProjectRefresh(
  p: { id: string; workspaceId: string },
  every: ProjectRefresh,
) {
  await setSetting(db(), p.workspaceId, `${KEY}:${p.id}`, { every });
}

/** What actually applies to a project: its override, else the workspace default. */
export async function effectiveRefresh(p: { id: string; workspaceId: string }) {
  const own = await projectRefresh(p);
  return own === "inherit" ? autoRefresh(p.workspaceId) : own;
}

export async function lastAutoRefresh(
  workspaceId: string,
  projectId?: string,
): Promise<string | null> {
  return getSetting<string | null>(db(), workspaceId, projectId ? `${LAST}:${projectId}` : LAST);
}

/** Sync every tool, then the AI checks that are due, for one project. */
async function refreshProject(p: typeof schema.projects.$inferSelect) {
  const d = await deps();
  for (const c of await listConnections(db(), p.id)) {
    if (c.status === "paused") continue;
    const to = todayIso();
    const from = c.lastSyncAt ? addDays(c.lastSyncAt.slice(0, 10), -3) : addDays(to, -89);
    await syncConnection(d, c.id, { from, to }).catch((err) =>
      console.error("[signalyst] auto refresh sync", err),
    );
  }
  if (!(await aiStatus(p.workspaceId)).ready) return;
  const { monitorProject } = await import("@/lib/monitor");
  await monitorProject(p);
  // Plugin jobs run only here, so they also stay off unless refresh is on.
  const { jobs } = await import("@/lib/plugins");
  for (const j of jobs())
    await j.run(p).catch((err) => console.error(`[signalyst] plugin job ${j.id}`, err));
}

let ticking = false;

async function tick() {
  if (ticking) return;
  ticking = true;
  try {
    const projects = (await db().select().from(schema.projects)).filter((p) => !p.demo);
    for (const p of projects) {
      const every = await effectiveRefresh(p);
      if (every === "off") continue;
      const last = await lastAutoRefresh(p.workspaceId, p.id);
      if (last && Date.now() - Date.parse(last) < HOURS[every] * 3600_000) continue;
      const now = new Date().toISOString();
      await setSetting(db(), p.workspaceId, `${LAST}:${p.id}`, now);
      await setSetting(db(), p.workspaceId, LAST, now);
      await refreshProject(p);
    }
  } catch (err) {
    console.error("[signalyst] auto refresh", err);
  } finally {
    ticking = false;
  }
}

/** Checks every 15 minutes whether a project with auto-refresh on is due. */
export function startAutoRefresh() {
  const g = globalThis as unknown as { __signalystAuto?: NodeJS.Timeout };
  if (g.__signalystAuto) return;
  g.__signalystAuto = setInterval(() => void tick(), 15 * 60_000);
  setTimeout(() => void tick(), 120_000);
}
