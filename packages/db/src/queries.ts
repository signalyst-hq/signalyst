import { and, asc, desc, eq, gte, inArray, lte, sql } from "drizzle-orm";
import type { Db } from "./index";
import {
  connections,
  jobs,
  metricsBreakdown,
  metricsDaily,
  projects,
  settings,
  signals,
  syncRuns,
  workspaces,
} from "./schema";

// ---------- workspace + settings ----------

/** v1 has a single default workspace (no login). */
export async function ensureWorkspace(db: Db): Promise<string> {
  const existing = await db.select({ id: workspaces.id }).from(workspaces).limit(1);
  if (existing[0]) return existing[0].id;
  const [row] = await db
    .insert(workspaces)
    .values({ name: "Default" })
    .returning({ id: workspaces.id });
  if (!row) throw new Error("Could not create workspace");
  return row.id;
}

export async function getSetting<T>(db: Db, workspaceId: string, key: string): Promise<T | null> {
  const rows = await db
    .select({ value: settings.value })
    .from(settings)
    .where(and(eq(settings.workspaceId, workspaceId), eq(settings.key, key)))
    .limit(1);
  return (rows[0]?.value as T | undefined) ?? null;
}

export async function setSetting(
  db: Db,
  workspaceId: string,
  key: string,
  value: unknown,
): Promise<void> {
  await db
    .insert(settings)
    .values({ workspaceId, key, value })
    .onConflictDoUpdate({ target: [settings.workspaceId, settings.key], set: { value } });
}

// ---------- projects ----------

export async function listProjects(db: Db, workspaceId: string) {
  return db
    .select()
    .from(projects)
    .where(eq(projects.workspaceId, workspaceId))
    .orderBy(asc(projects.createdAt));
}

export async function getProject(db: Db, projectId: string) {
  const rows = await db.select().from(projects).where(eq(projects.id, projectId)).limit(1);
  return rows[0] ?? null;
}

export async function createProject(
  db: Db,
  input: { workspaceId: string; name: string; url?: string; timezone: string; currency: string },
) {
  const [row] = await db.insert(projects).values(input).returning();
  if (!row) throw new Error("Could not create project");
  return row;
}

export async function updateProject(
  db: Db,
  projectId: string,
  patch: Partial<Pick<typeof projects.$inferInsert, "name" | "url" | "timezone" | "currency">>,
) {
  await db.update(projects).set(patch).where(eq(projects.id, projectId));
}

// ---------- connections ----------

export async function listConnections(db: Db, projectId: string) {
  return db
    .select()
    .from(connections)
    .where(eq(connections.projectId, projectId))
    .orderBy(asc(connections.createdAt));
}

/** Connections the scheduler should sync: active, and not in a demo project. */
export async function listActiveConnections(db: Db) {
  const rows = await db
    .select({ connection: connections })
    .from(connections)
    .innerJoin(projects, eq(projects.id, connections.projectId))
    .where(and(eq(connections.status, "active"), eq(projects.demo, false)));
  return rows.map((r) => r.connection);
}

/** A workspace's connections of the given sources, across all its projects. */
export async function listWorkspaceConnections(db: Db, workspaceId: string, sources: string[]) {
  return db
    .select()
    .from(connections)
    .where(and(eq(connections.workspaceId, workspaceId), inArray(connections.source, sources)));
}

export async function getConnection(db: Db, connectionId: string) {
  const rows = await db.select().from(connections).where(eq(connections.id, connectionId)).limit(1);
  return rows[0] ?? null;
}

export async function createConnection(
  db: Db,
  input: {
    workspaceId: string;
    projectId: string;
    source: string;
    accountRef?: string;
    credentials: string;
  },
) {
  const [row] = await db.insert(connections).values(input).returning();
  if (!row) throw new Error("Could not save connection");
  return row;
}

export async function updateConnection(
  db: Db,
  connectionId: string,
  patch: Partial<typeof connections.$inferInsert>,
) {
  await db.update(connections).set(patch).where(eq(connections.id, connectionId));
}

export async function deleteConnection(db: Db, connectionId: string) {
  await db.delete(connections).where(eq(connections.id, connectionId));
}

// ---------- metrics ----------

export interface MetricInput {
  metric: string;
  date: string;
  value: number;
}

export interface BreakdownInput extends MetricInput {
  dimensionType: string;
  dimensionValue: string;
}

const CHUNK = 200;

export async function upsertMetrics(
  db: Db,
  ctx: { workspaceId: string; projectId: string; source: string },
  rows: MetricInput[],
): Promise<void> {
  for (let i = 0; i < rows.length; i += CHUNK) {
    const chunk = rows.slice(i, i + CHUNK).map((r) => ({ ...ctx, ...r }));
    await db
      .insert(metricsDaily)
      .values(chunk)
      .onConflictDoUpdate({
        target: [
          metricsDaily.projectId,
          metricsDaily.source,
          metricsDaily.metric,
          metricsDaily.date,
        ],
        set: { value: sql`excluded.value` },
      });
  }
}

export async function upsertBreakdowns(
  db: Db,
  ctx: { workspaceId: string; projectId: string; source: string },
  rows: BreakdownInput[],
): Promise<void> {
  for (let i = 0; i < rows.length; i += CHUNK) {
    const chunk = rows.slice(i, i + CHUNK).map((r) => ({ ...ctx, ...r }));
    await db
      .insert(metricsBreakdown)
      .values(chunk)
      .onConflictDoUpdate({
        target: [
          metricsBreakdown.projectId,
          metricsBreakdown.source,
          metricsBreakdown.metric,
          metricsBreakdown.date,
          metricsBreakdown.dimensionType,
          metricsBreakdown.dimensionValue,
        ],
        set: { value: sql`excluded.value` },
      });
  }
}

export async function insertSignal(db: Db, row: typeof signals.$inferInsert): Promise<void> {
  const exists = await db
    .select({ id: signals.id })
    .from(signals)
    .where(
      and(
        eq(signals.projectId, row.projectId),
        eq(signals.source, row.source),
        eq(signals.externalId, row.externalId),
      ),
    )
    .limit(1);
  if (exists[0]) {
    await db
      .update(signals)
      .set({ score: row.score, title: row.title })
      .where(eq(signals.id, exists[0].id));
    return;
  }
  await db.insert(signals).values(row);
}

/** Daily values for one metric from one source (or summed across sources if none given). */
export async function metricSeries(
  db: Db,
  projectId: string,
  metric: string,
  from: string,
  to: string,
  source?: string,
): Promise<{ date: string; value: number }[]> {
  return db
    .select({ date: metricsDaily.date, value: sql<number>`sum(${metricsDaily.value})` })
    .from(metricsDaily)
    .where(
      and(
        eq(metricsDaily.projectId, projectId),
        eq(metricsDaily.metric, metric),
        gte(metricsDaily.date, from),
        lte(metricsDaily.date, to),
        source ? eq(metricsDaily.source, source) : undefined,
      ),
    )
    .groupBy(metricsDaily.date)
    .orderBy(asc(metricsDaily.date));
}

/** Which metrics a project has data for, and from which sources. */
export async function availableMetrics(
  db: Db,
  projectId: string,
): Promise<{ metric: string; source: string }[]> {
  return db
    .selectDistinct({ metric: metricsDaily.metric, source: metricsDaily.source })
    .from(metricsDaily)
    .where(eq(metricsDaily.projectId, projectId));
}

// ---------- sync runs + jobs ----------

export async function startSyncRun(
  db: Db,
  input: { workspaceId: string; connectionId: string; rangeFrom: string; rangeTo: string },
): Promise<string> {
  const [row] = await db
    .insert(syncRuns)
    .values({ ...input, startedAt: new Date().toISOString(), status: "running" })
    .returning({ id: syncRuns.id });
  if (!row) throw new Error("Could not start sync run");
  return row.id;
}

export async function finishSyncRun(
  db: Db,
  runId: string,
  result: { status: "ok" | "error"; rows: number; error?: string },
): Promise<void> {
  await db
    .update(syncRuns)
    .set({ ...result, finishedAt: new Date().toISOString() })
    .where(eq(syncRuns.id, runId));
}

export async function recentSyncRuns(db: Db, connectionId: string, limit = 5) {
  return db
    .select()
    .from(syncRuns)
    .where(eq(syncRuns.connectionId, connectionId))
    .orderBy(desc(syncRuns.startedAt))
    .limit(limit);
}

export async function getJob(db: Db, name: string) {
  const rows = await db.select().from(jobs).where(eq(jobs.name, name)).limit(1);
  return rows[0] ?? null;
}

export async function recordJob(
  db: Db,
  name: string,
  result: { status: "ok" | "error"; error?: string },
): Promise<void> {
  const values = {
    name,
    lastRunAt: new Date().toISOString(),
    lastStatus: result.status,
    lastError: result.error ?? null,
  };
  await db.insert(jobs).values(values).onConflictDoUpdate({ target: jobs.name, set: values });
}

export async function recentSignals(db: Db, projectId: string, limit = 8) {
  return db
    .select()
    .from(signals)
    .where(eq(signals.projectId, projectId))
    .orderBy(desc(signals.occurredAt))
    .limit(limit);
}
