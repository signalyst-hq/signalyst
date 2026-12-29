// biome-ignore-all lint/suspicious/noExplicitAny: test reads loose JSON results
import { join } from "node:path";
import {
  addCompetitor,
  createProject,
  type Db,
  ensureWorkspace,
  getSetting,
  schema,
  setSetting,
  upsertBreakdowns,
  upsertMetrics,
} from "@signalyst/db";
import { addDays, todayIso } from "@signalyst/shared";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { beforeEach, describe, expect, it } from "vitest";
import { keyOf } from "./opportunities";
import { handleRpc } from "./rpc";
import { createToken, listTokens, revokeToken, verifyToken } from "./tokens";
import type { Ctx } from "./tools";

function memoryDb(): Db {
  const db = drizzle(new Database(":memory:"), { schema });
  migrate(db, { migrationsFolder: join(__dirname, "..", "..", "db", "drizzle") });
  return db as unknown as Db;
}

let ctx: Ctx;
let pid: string;
const today = todayIso();

async function call(name: string, args: Record<string, unknown> = {}) {
  const res = (await handleRpc(
    { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } },
    ctx,
  )) as { result: { isError?: boolean; structuredContent: any; content: { text: string }[] } };
  return res.result;
}

beforeEach(async () => {
  const db = memoryDb();
  const workspaceId = await ensureWorkspace(db);
  ctx = { db, workspaceId };
  const p = await createProject(db, {
    workspaceId,
    name: "MeetInk",
    url: "https://meetinkapp.com",
    timezone: "Asia/Calcutta",
    currency: "USD",
  });
  pid = p.id;
  const m = { workspaceId, projectId: pid };
  await upsertMetrics(db, { ...m, source: "ga4" }, [
    { metric: "traffic.visits", date: today, value: 10 },
    { metric: "traffic.visits", date: addDays(today, -1), value: 5 },
    { metric: "traffic.visits", date: addDays(today, -40), value: 3 },
  ]);
  await upsertMetrics(db, { ...m, source: "gsc" }, [
    { metric: "search.clicks", date: today, value: 4 },
    { metric: "search.impressions", date: today, value: 120 },
  ]);
  await upsertBreakdowns(db, { ...m, source: "ga4" }, [
    {
      metric: "traffic.visits",
      date: today,
      dimensionType: "channel",
      dimensionValue: "Organic Search",
      value: 7,
    },
  ]);
  await upsertBreakdowns(db, { ...m, source: "gsc" }, [
    {
      metric: "search.clicks",
      date: today,
      dimensionType: "query",
      dimensionValue: "otter alternative",
      value: 3,
    },
  ]);
  await setSetting(db, workspaceId, `community:${pid}`, {
    status: "done",
    items: [
      {
        threads: [
          {
            site: "Reddit",
            url: "https://reddit.com/r/macapps/1",
            title: "Best notes app?",
            reply: "Try…",
          },
        ],
        channels: [{ platform: "dev.to", title: "How I built it", effort: "medium", outline: [] }],
        reach: [
          {
            group: "launch",
            name: "BetaList",
            kind: "Launch site",
            url: "https://betalist.com",
            draft: "Hi",
          },
        ],
        demand: [{ query: "otter alternative", source: "google", impressions: 90, position: 14 }],
      },
    ],
  });
  const rival = await addCompetitor(db, {
    workspaceId,
    projectId: pid,
    name: "Otter",
    domain: "otter.ai",
  });
  await db.insert(schema.competitorEvents).values({
    workspaceId,
    projectId: pid,
    competitorId: rival.id,
    kind: "pricing",
    title: "Otter raised prices",
    importance: "high",
    occurredAt: new Date().toISOString(),
  });
  await setSetting(db, workspaceId, `inputs:${pid}`, { goal: "first 100 users" });
});

describe("protocol", () => {
  it("initializes and lists the tools", async () => {
    const init = (await handleRpc(
      { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18" } },
      ctx,
    )) as any;
    expect(init.result.protocolVersion).toBe("2025-06-18");
    const list = (await handleRpc({ jsonrpc: "2.0", id: 2, method: "tools/list" }, ctx)) as any;
    const names = list.result.tools.map((t: { name: string }) => t.name);
    expect(names).toEqual([
      "list_projects",
      "get_project_overview",
      "get_traffic",
      "get_search_console",
      "list_opportunities",
      "update_opportunity_status",
      "list_competitors",
      "get_pending_inputs",
    ]);
    expect(list.result.tools.filter((t: any) => !t.annotations.readOnlyHint)).toHaveLength(1);
    expect(
      await handleRpc({ jsonrpc: "2.0", method: "notifications/initialized" }, ctx),
    ).toBeNull();
  });
});

describe("tools", () => {
  it("list_projects", async () => {
    const r = await call("list_projects");
    expect(r.structuredContent.items[0].name).toBe("MeetInk");
  });

  it("get_project_overview finds the project by domain and sums the range", async () => {
    const r = await call("get_project_overview", { project: "meetinkapp.com", days: 28 });
    expect(r.structuredContent.metrics.ga4["traffic.visits"]).toBe(15);
    expect(r.structuredContent.founderInputs.goal).toBe("first 100 users");
  });

  it("get_traffic", async () => {
    const r = await call("get_traffic", { project: "MeetInk" });
    expect(r.structuredContent.visits["ga4.channel"][0]).toEqual({
      label: "Organic Search",
      value: 7,
    });
  });

  it("get_search_console", async () => {
    const r = await call("get_search_console", { project: "meetink" });
    expect(r.structuredContent.totals["search.impressions"]).toBe(120);
    expect(r.structuredContent.topQueriesByClicks[0].label).toBe("otter alternative");
    expect(r.structuredContent.queriesWithImpressions[0].position).toBe(14);
  });

  it("list_opportunities filters by tab and platform", async () => {
    const all = await call("list_opportunities", { project: "MeetInk" });
    expect(all.structuredContent.total).toBe(3);
    const reach = await call("list_opportunities", { project: "MeetInk", tab: "reach" });
    expect(reach.structuredContent.items[0].details.draft).toBe("Hi");
    const reddit = await call("list_opportunities", { project: "MeetInk", platform: "reddit" });
    expect(reddit.structuredContent.items[0].key).toBe(
      keyOf("help", "https://reddit.com/r/macapps/1"),
    );
  });

  it("update_opportunity_status writes the app's lists and a note", async () => {
    const key = keyOf("chan", "dev.to How I built it");
    const r = await call("update_opportunity_status", {
      project: "MeetInk",
      key,
      status: "done",
      note: "posted",
    });
    expect(r.isError).toBeUndefined();
    expect(await getSetting<string[]>(ctx.db, ctx.workspaceId, `done:${pid}`)).toContain(key);
    const left = await call("list_opportunities", { project: "MeetInk" });
    expect(left.structuredContent.total).toBe(2);
    const done = await call("list_opportunities", { project: "MeetInk", status: "done" });
    expect(done.structuredContent.items[0].note).toBe("posted");
    await call("update_opportunity_status", { project: "MeetInk", key, status: "skipped" });
    expect(await getSetting<string[]>(ctx.db, ctx.workspaceId, `done:${pid}`)).not.toContain(key);
    expect(await getSetting<string[]>(ctx.db, ctx.workspaceId, `ignored:${pid}`)).toContain(key);
    const bad = await call("update_opportunity_status", {
      project: "MeetInk",
      key: "chan:nope",
      status: "done",
    });
    expect(bad.isError).toBe(true);
  });

  it("list_competitors", async () => {
    const r = await call("list_competitors", { project: "MeetInk" });
    expect(r.structuredContent.competitors[0].domain).toBe("otter.ai");
    expect(r.structuredContent.changes[0].title).toBe("Otter raised prices");
  });

  it("get_pending_inputs", async () => {
    const r = await call("get_pending_inputs", { project: "MeetInk" });
    expect(r.structuredContent.answered.goal).toBe("first 100 users");
    expect(r.structuredContent.missing).toContain("launched");
  });

  it("unknown project is a tool error, not a crash", async () => {
    const r = await call("get_traffic", { project: "nope" });
    expect(r.isError).toBe(true);
  });
});

describe("tokens", () => {
  it("are stored hashed, verify, and revoke", async () => {
    const { id, token } = await createToken(ctx.db, ctx.workspaceId, "user-1", "Claude Code");
    expect(token.startsWith("sgl_")).toBe(true);
    const stored = await listTokens(ctx.db, ctx.workspaceId);
    expect(JSON.stringify(stored)).not.toContain(token);
    expect((await verifyToken(ctx.db, token))?.userId).toBe("user-1");
    expect(await verifyToken(ctx.db, `${token}x`)).toBeNull();
    await revokeToken(ctx.db, ctx.workspaceId, id);
    expect(await verifyToken(ctx.db, token)).toBeNull();
  });
});
