import "server-only";
import { getConnection, getProject, getSetting, setSetting } from "@signalyst/db";
import { syncConnection } from "@signalyst/jobs";
import { addDays, todayIso } from "@signalyst/shared";
import { db, deps } from "./server";

/** One Google source being caught up after a reconnect. */
export interface ResyncItem {
  id: string;
  projectId: string;
  project: string;
  source: string;
  status: "waiting" | "running" | "done" | "error";
  rows?: number;
  error?: string;
}

/** Progress of the catch-up that follows "Reconnect Google", one per workspace. */
export interface ResyncState {
  status: "running" | "done" | "error";
  startedAt: string;
  finishedAt?: string;
  /** Set when the sign-in itself failed, before any sync. */
  error?: string;
  items: ResyncItem[];
}

const KEY = "google_resync";
let running = false;

async function save(workspaceId: string, s: ResyncState) {
  await setSetting(db(), workspaceId, KEY, s);
}

export async function googleResyncState(workspaceId: string): Promise<ResyncState | null> {
  const s = await getSetting<ResyncState | null>(db(), workspaceId, KEY);
  if (s?.status === "running" && !running && Date.now() - Date.parse(s.startedAt) > 10 * 60_000)
    return {
      ...s,
      status: "error",
      error: "The catch-up stopped before finishing. Reconnect again.",
    };
  return s;
}

/** The sign-in failed: say so where the reconnect banner is. */
export async function failGoogleResync(workspaceId: string, error: string) {
  const now = new Date().toISOString();
  await save(workspaceId, { status: "error", startedAt: now, finishedAt: now, error, items: [] });
}

/** Sync every relinked Google source now, one by one, recording progress as it goes. */
export async function startGoogleResync(workspaceId: string, connectionIds: string[]) {
  const items: ResyncItem[] = [];
  for (const id of connectionIds) {
    const c = await getConnection(db(), id);
    if (!c) continue;
    const p = await getProject(db(), c.projectId);
    items.push({
      id,
      projectId: c.projectId,
      project: p?.name ?? "Project",
      source: c.source,
      status: "waiting",
    });
  }
  const state: ResyncState = { status: "running", startedAt: new Date().toISOString(), items };
  if (!items.length) {
    state.status = "done";
    state.finishedAt = state.startedAt;
  }
  await save(workspaceId, state);
  if (!items.length) return;

  running = true;
  void (async () => {
    try {
      const d = await deps();
      for (const item of state.items) {
        item.status = "running";
        await save(workspaceId, state);
        try {
          const c = await getConnection(db(), item.id);
          const to = todayIso();
          const from = c?.lastSyncAt ? addDays(c.lastSyncAt.slice(0, 10), -3) : addDays(to, -89);
          const r = await syncConnection(d, item.id, { from, to });
          item.status = "done";
          item.rows = r.rows;
        } catch (err) {
          item.status = "error";
          item.error = err instanceof Error ? err.message.slice(0, 200) : "Sync failed";
        }
        await save(workspaceId, state);
      }
      state.status = state.items.some((i) => i.status === "error") ? "error" : "done";
    } catch (err) {
      state.status = "error";
      state.error = err instanceof Error ? err.message.slice(0, 200) : "Sync failed";
    } finally {
      running = false;
      state.finishedAt = new Date().toISOString();
      await save(workspaceId, state);
    }
  })();
}
