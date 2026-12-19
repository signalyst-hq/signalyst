import { getJob } from "@signalyst/db";
import { Cron } from "croner";
import { dailySync, type JobDeps } from "./index";

const DAY_MS = 86_400_000;

/**
 * Self-host scheduler. Runs the daily sync at 03:00 local time and catches up
 * on start if the last run is older than a day (laptop was off, server restarted).
 * Cloudflare later: a Cron Trigger calls dailySync() instead.
 */
export function startScheduler(getDeps: () => Promise<JobDeps>): void {
  const g = globalThis as unknown as { __signalystCron?: Cron };
  if (g.__signalystCron) return;

  const run = async () => {
    try {
      await dailySync(await getDeps());
    } catch (err) {
      console.error("[signalyst] daily sync failed", err);
    }
  };

  g.__signalystCron = new Cron("0 3 * * *", { protect: true }, run);

  void (async () => {
    const deps = await getDeps();
    const last = await getJob(deps.db, "daily-sync");
    const lastAt = last?.lastRunAt ? Date.parse(last.lastRunAt) : 0;
    if (Date.now() - lastAt > DAY_MS) await run();
  })();
}
