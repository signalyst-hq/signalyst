import { and, desc, eq, gte, lte, sql } from "drizzle-orm";
import type { Db } from "./index";
import { briefs, events, insights, metricsBreakdown, projects } from "./schema";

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

export async function deleteProject(db: Db, projectId: string) {
  await db.delete(projects).where(eq(projects.id, projectId));
}
