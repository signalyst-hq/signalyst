import { join } from "node:path";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { describe, expect, it } from "vitest";
import { generateDemoMetrics, seedDemoProject } from "./demo";
import type { Db } from "./index";
import {
  availableMetrics,
  breakdownTotals,
  ensureWorkspace,
  listActiveConnections,
  listBriefs,
  listInsights,
  listProjects,
} from "./index";
import * as schema from "./schema";

function memoryDb(): Db {
  const db = drizzle(new Database(":memory:"), { schema });
  migrate(db, { migrationsFolder: join(__dirname, "..", "drizzle") });
  return db as unknown as Db;
}

describe("sample project", () => {
  it("tells the intended story", () => {
    const { metrics } = generateDemoMetrics("2026-12-16");
    const clicks = (metrics.gsc ?? []).filter((m) => m.metric === "search.clicks");
    const sum = (from: number, to: number) =>
      clicks.slice(from, to).reduce((a, m) => a + m.value, 0);
    // last 7 days vs the 7 before: search clicks clearly down
    expect(sum(-7, undefined as unknown as number) / sum(-14, -7)).toBeLessThan(0.9);
    const errors = (metrics.sentry ?? []).filter((m) => m.metric === "quality.errors");
    expect(errors.at(-1)?.value ?? 0).toBeGreaterThan((errors.at(-10)?.value ?? 0) * 3);
  });

  it("seeds once and is never synced", async () => {
    const db = memoryDb();
    const ws = await ensureWorkspace(db);
    const a = await seedDemoProject(db, ws);
    const b = await seedDemoProject(db, ws);
    expect(b.id).toBe(a.id);
    expect((await listProjects(db, ws)).length).toBe(1);
    expect(await listActiveConnections(db)).toEqual([]);
    expect((await availableMetrics(db, a.id)).length).toBeGreaterThan(15);
    expect((await listInsights(db, a.id)).length).toBe(5);
    const briefs = await listBriefs(db, a.id);
    expect(briefs.length).toBe(1);
    // MRR lands in a believable range for a small startup
    expect(briefs[0]?.content).toMatch(/MRR up [\d.]+% to \$1\d\.\dk/);
    const channels = await breakdownTotals(db, {
      projectId: a.id,
      source: "ga4",
      metric: "traffic.visits",
      dimensionType: "channel",
      from: "2000-01-01",
      to: "2100-01-01",
    });
    expect(channels[0]?.label).toBe("Organic Search");
  });
});
