import { getConnector } from "@signalyst/connectors";
import {
  type Db,
  finishSyncRun,
  getConnection,
  getProject,
  insertSignal,
  listActiveConnections,
  recordJob,
  startSyncRun,
  updateConnection,
  upsertBreakdowns,
  upsertMetrics,
} from "@signalyst/db";
import { addDays, decryptJson, todayIso } from "@signalyst/shared";

export interface JobDeps {
  db: Db;
  key: CryptoKey;
}

const CHUNK_DAYS = 30;
/** Late data: re-sync the last few days every run. */
const LOOKBACK_DAYS = 3;
const DEFAULT_BACKFILL_DAYS = 90;

/** Sync one connection for an inclusive date range, in 30-day chunks. Safe to re-run. */
export async function syncConnection(
  deps: JobDeps,
  connectionId: string,
  range: { from: string; to: string },
): Promise<{ rows: number }> {
  const { db, key } = deps;
  const conn = await getConnection(db, connectionId);
  if (!conn) throw new Error("Connection not found");
  const connector = getConnector(conn.source);
  if (!connector) throw new Error(`No connector for ${conn.source}`);
  const project = await getProject(db, conn.projectId);
  if (!project) throw new Error("Project not found");

  const config = connector.configSchema.parse(await decryptJson(key, conn.credentials));
  const ctx = { workspaceId: conn.workspaceId, projectId: conn.projectId, source: conn.source };
  let total = 0;

  for (let from = range.from; from <= range.to; from = addDays(from, CHUNK_DAYS)) {
    const to = addDays(from, CHUNK_DAYS - 1) < range.to ? addDays(from, CHUNK_DAYS - 1) : range.to;
    const runId = await startSyncRun(db, {
      workspaceId: conn.workspaceId,
      connectionId,
      rangeFrom: from,
      rangeTo: to,
    });
    try {
      const metrics = [];
      const breakdowns = [];
      let count = 0;
      for await (const row of connector.sync(
        config,
        { from, to },
        { currency: project.currency, url: project.url, projectName: project.name },
      )) {
        count++;
        if (row.type === "metric") metrics.push(row);
        else if (row.type === "breakdown") breakdowns.push(row);
        else
          await insertSignal(db, {
            workspaceId: conn.workspaceId,
            projectId: conn.projectId,
            source: conn.source,
            externalId: row.externalId,
            kind: row.kind,
            title: row.title,
            url: row.url,
            score: row.score,
            occurredAt: row.occurredAt,
          });
      }
      await upsertMetrics(db, ctx, metrics);
      await upsertBreakdowns(db, ctx, breakdowns);
      await finishSyncRun(db, runId, { status: "ok", rows: count });
      total += count;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await finishSyncRun(db, runId, { status: "error", rows: 0, error: message });
      await updateConnection(db, connectionId, { status: "error", lastError: message });
      throw err;
    }
  }

  await updateConnection(db, connectionId, {
    status: "active",
    lastError: null,
    lastSyncAt: new Date().toISOString(),
  });
  return { rows: total };
}

/** First sync for a new connection: pull history. */
export async function backfillConnection(deps: JobDeps, connectionId: string, days?: number) {
  const conn = await getConnection(deps.db, connectionId);
  if (!conn) throw new Error("Connection not found");
  const connector = getConnector(conn.source);
  const max = connector?.maxBackfillDays ?? DEFAULT_BACKFILL_DAYS;
  const span = Math.min(days ?? DEFAULT_BACKFILL_DAYS, max);
  const to = todayIso();
  const from = addDays(to, -(span - 1));
  const result = await syncConnection(deps, connectionId, { from, to });
  await updateConnection(deps.db, connectionId, { backfilledFrom: from });
  return result;
}

/** Daily job: for every active connection, fill the gap since the last sync plus a few days. */
export async function dailySync(deps: JobDeps): Promise<void> {
  const conns = await listActiveConnections(deps.db);
  const errors: string[] = [];
  for (const conn of conns) {
    const to = todayIso();
    const last = conn.lastSyncAt
      ? conn.lastSyncAt.slice(0, 10)
      : addDays(to, -DEFAULT_BACKFILL_DAYS);
    const from = addDays(last, -LOOKBACK_DAYS);
    try {
      await syncConnection(deps, conn.id, { from, to });
    } catch (err) {
      errors.push(`${conn.source}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  await recordJob(deps.db, "daily-sync", {
    status: errors.length ? "error" : "ok",
    error: errors.join("; ") || undefined,
  });
}
