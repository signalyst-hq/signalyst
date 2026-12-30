import { and, desc, eq, gte, lte, max, sql, sum } from "drizzle-orm";
import type { Db } from "./index";
import {
  briefs,
  competitors,
  events,
  insights,
  metricsBreakdown,
  metricsDaily,
  projects,
  settings,
  syncRuns,
} from "./schema";

/** Top values of one breakdown, summed over a date range. */
export async function breakdownTotals(
  db: Db,
  q: {
    projectId: string;
    source: string;
    metric: string;
    dimensionType: string;
    from: string;
    to: string;
    limit?: number;
  },
) {
  const total = sql<number>`sum(${metricsBreakdown.value})`;
  const rows = await db
    .select({ value: metricsBreakdown.dimensionValue, total })
    .from(metricsBreakdown)
    .where(
      and(
        eq(metricsBreakdown.projectId, q.projectId),
        eq(metricsBreakdown.source, q.source),
        eq(metricsBreakdown.metric, q.metric),
        eq(metricsBreakdown.dimensionType, q.dimensionType),
        gte(metricsBreakdown.date, q.from),
        lte(metricsBreakdown.date, q.to),
      ),
    )
    .groupBy(metricsBreakdown.dimensionValue)
    .orderBy(desc(total))
    .limit(q.limit ?? 8);
  return rows.map((r) => ({ label: r.value, value: Number(r.total) }));
}

/** Daily values of one breakdown, every value, over a date range. */
export async function breakdownDaily(
  db: Db,
  q: { projectId: string; metric: string; dimensionType: string; from: string; to: string },
) {
  const rows = await db
    .select({
      date: metricsBreakdown.date,
      label: metricsBreakdown.dimensionValue,
      value: metricsBreakdown.value,
    })
    .from(metricsBreakdown)
    .where(
      and(
        eq(metricsBreakdown.projectId, q.projectId),
        eq(metricsBreakdown.metric, q.metric),
        eq(metricsBreakdown.dimensionType, q.dimensionType),
        gte(metricsBreakdown.date, q.from),
        lte(metricsBreakdown.date, q.to),
      ),
    );
  return rows.map((r) => ({ date: r.date, label: r.label, value: Number(r.value) }));
}

export async function listInsights(db: Db, projectId: string, limit = 50) {
  return db
    .select()
    .from(insights)
    .where(eq(insights.projectId, projectId))
    .orderBy(desc(insights.periodEnd), desc(insights.createdAt))
    .limit(limit);
}

export async function setInsightFeedback(
  db: Db,
  insightId: string,
  feedback: "useful" | "wrong" | null,
) {
  await db.update(insights).set({ feedback }).where(eq(insights.id, insightId));
}

export async function listBriefs(db: Db, projectId: string, limit = 26) {
  return db
    .select()
    .from(briefs)
    .where(eq(briefs.projectId, projectId))
    .orderBy(desc(briefs.periodEnd))
    .limit(limit);
}

export async function listEvents(db: Db, projectId: string, from: string, to: string) {
  return db
    .select()
    .from(events)
    .where(
      and(
        eq(events.projectId, projectId),
        gte(events.occurredAt, from),
        lte(events.occurredAt, `${to}T23:59:59Z`),
      ),
    )
    .orderBy(events.occurredAt);
}

/**
 * Deletes a project and everything about it. Tables cascade from the project
 * row; saved AI results live in settings under "<name>:<projectId>" (and
 * "competitor_profile:<competitorId>"), so those are removed here too.
 */
export async function deleteProject(db: Db, projectId: string) {
  const [p] = await db.select().from(projects).where(eq(projects.id, projectId));
  if (!p) return;
  const rivals = await db
    .select({ id: competitors.id })
    .from(competitors)
    .where(eq(competitors.projectId, projectId));
  const owned = [projectId, ...rivals.map((r) => r.id)];
  for (const id of owned)
    await db
      .delete(settings)
      .where(and(eq(settings.workspaceId, p.workspaceId), sql`${settings.key} like ${`%:${id}`}`));
  await db.delete(projects).where(eq(projects.id, projectId));
}

export async function insertBrief(
  db: Db,
  row: {
    workspaceId: string;
    projectId: string;
    periodStart: string;
    periodEnd: string;
    content: string;
  },
) {
  const [r] = await db.insert(briefs).values(row).returning();
  if (!r) throw new Error("Could not save brief");
  return r;
}

/** For "why is this empty?": rows a connection ever synced, and its newest stored day. */
export async function sourceDataStatus(
  db: Db,
  projectId: string,
  connectionId: string,
  source: string,
): Promise<{ rows: number; newest: string | null }> {
  const [runs] = await db
    .select({ rows: sum(syncRuns.rows) })
    .from(syncRuns)
    .where(eq(syncRuns.connectionId, connectionId));
  const [last] = await db
    .select({ d: max(metricsDaily.date) })
    .from(metricsDaily)
    .where(and(eq(metricsDaily.projectId, projectId), eq(metricsDaily.source, source)));
  return { rows: Number(runs?.rows ?? 0), newest: last?.d ?? null };
}
