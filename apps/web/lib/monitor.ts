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
    }
  } catch (err) {
    console.error("[signalyst] competitor monitor", err);
  } finally {
    ticking = false;
  }
}

export function startMonitor() {
  const g = globalThis as unknown as { __signalystMonitor?: NodeJS.Timeout };
  if (g.__signalystMonitor) return;
  g.__signalystMonitor = setInterval(() => void monitorTick(), 6 * 3600_000);
  setTimeout(() => void monitorTick(), 90_000);
}
