import { and, asc, desc, eq, gte, inArray } from "drizzle-orm";
import type { Db } from "./index";
import { competitorEvents, competitorMetrics, competitors } from "./schema";

export async function listCompetitors(db: Db, projectId: string) {
  return db
    .select()
    .from(competitors)
    .where(eq(competitors.projectId, projectId))
    .orderBy(asc(competitors.createdAt));
}

export async function addCompetitor(
  db: Db,
  input: { workspaceId: string; projectId: string; name: string; domain: string },
) {
  const [row] = await db.insert(competitors).values(input).returning();
  if (!row) throw new Error("Could not add competitor");
  return row;
}

export async function removeCompetitor(db: Db, projectId: string, competitorId: string) {
  await db
    .delete(competitors)
    .where(and(eq(competitors.id, competitorId), eq(competitors.projectId, projectId)));
}

export async function competitorFeed(db: Db, projectId: string, since: string, limit = 50) {
  return db
    .select({
      id: competitorEvents.id,
      kind: competitorEvents.kind,
      title: competitorEvents.title,
      note: competitorEvents.note,
      url: competitorEvents.url,
      importance: competitorEvents.importance,
      occurredAt: competitorEvents.occurredAt,
      competitorId: competitors.id,
      competitor: competitors.name,
    })
    .from(competitorEvents)
    .innerJoin(competitors, eq(competitors.id, competitorEvents.competitorId))
    .where(and(eq(competitorEvents.projectId, projectId), gte(competitorEvents.occurredAt, since)))
    .orderBy(desc(competitorEvents.occurredAt))
    .limit(limit);
}

export async function competitorSeries(db: Db, competitorId: string, metric: string, from: string) {
  return db
    .select({ date: competitorMetrics.date, value: competitorMetrics.value })
    .from(competitorMetrics)
    .where(
      and(
        eq(competitorMetrics.competitorId, competitorId),
        eq(competitorMetrics.metric, metric),
        gte(competitorMetrics.date, from),
      ),
    )
    .orderBy(asc(competitorMetrics.date));
}

export async function insertCompetitorMetrics(
  db: Db,
  rows: (typeof competitorMetrics.$inferInsert)[],
) {
  for (let i = 0; i < rows.length; i += 200)
    await db
      .insert(competitorMetrics)
      .values(rows.slice(i, i + 200))
      .onConflictDoNothing();
}

export async function insertCompetitorEvent(db: Db, row: typeof competitorEvents.$inferInsert) {
  await db.insert(competitorEvents).values(row);
}

/** Store moves found for competitors, skipping ones already recorded (same title). */
export async function addCompetitorEvents(
  db: Db,
  rows: (typeof competitorEvents.$inferInsert)[],
): Promise<number> {
  if (!rows.length) return 0;
  const ids = [...new Set(rows.map((r) => r.competitorId))];
  const existing = await db
    .select({ competitorId: competitorEvents.competitorId, title: competitorEvents.title })
    .from(competitorEvents)
    .where(inArray(competitorEvents.competitorId, ids));
  const seen = new Set(existing.map((e) => `${e.competitorId}|${e.title.toLowerCase()}`));
  const fresh = rows.filter((r) => !seen.has(`${r.competitorId}|${r.title.toLowerCase()}`));
  if (fresh.length) await db.insert(competitorEvents).values(fresh);
  return fresh.length;
}

export async function setCompetitorMetric(
  db: Db,
  input: { workspaceId: string; competitorId: string; metric: string; date: string; value: number },
) {
  await db
    .insert(competitorMetrics)
    .values(input)
    .onConflictDoUpdate({
      target: [competitorMetrics.competitorId, competitorMetrics.metric, competitorMetrics.date],
      set: { value: input.value },
    });
}
