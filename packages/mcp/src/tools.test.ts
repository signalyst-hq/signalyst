// biome-ignore-all lint/suspicious/noExplicitAny: test reads loose JSON results
import { join } from "node:path";
import {
  addCompetitor,
  createConnection,
  createProject,
  type Db,
  ensureWorkspace,
  getSetting,
  schema,
  setSetting,
  upsertBreakdowns,
  upsertMetrics,
} from "@signalyst/db";
import { registerPlugin, resetPlugins } from "@signalyst/plugins";
import { addDays, todayIso } from "@signalyst/shared";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { beforeEach, describe, expect, it } from "vitest";
import { keyOf } from "./opportunities";
import { handleRpc } from "./rpc";
import { createToken, listTokens, renameToken, revokeToken, verifyToken } from "./tokens";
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
      "list_sources",
      "add_source",
      "test_source",
      "remove_source",
      "add_competitor",
    ]);
    expect(
      list.result.tools.filter((t: any) => !t.annotations.readOnlyHint).map((t: any) => t.name),
    ).toEqual(["update_opportunity_status", "remove_source", "add_competitor"]);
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

  it("list_opportunities filters by tab and platform, and takes plugin items", async () => {
    const all = await call("list_opportunities", { project: "MeetInk" });
    expect(all.structuredContent.total).toBe(2);
    registerPlugin({
      id: "ee-test",
      provides: ["reach"],
      mcpOpportunities: async ({ community }) =>
        community
          ? [
              {
                key: "reach:abc",
                tab: "reach",
                platform: "launch: Launch site",
                title: "BetaList",
                details: { draft: "Hi" },
              },
            ]
          : [],
    });
    const reach = await call("list_opportunities", { project: "MeetInk", tab: "reach" });
    expect(reach.structuredContent.items[0].details.draft).toBe("Hi");
    resetPlugins();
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
    expect(left.structuredContent.total).toBe(1);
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
    expect(await renameToken(ctx.db, ctx.workspaceId, id, "Claude Desktop", "someone-else")).toBe(
      false,
    );
    expect(await renameToken(ctx.db, ctx.workspaceId, id, "Claude Desktop", "user-1")).toBe(true);
    expect((await listTokens(ctx.db, ctx.workspaceId))[0]?.name).toBe("Claude Desktop");
    expect((await verifyToken(ctx.db, token))?.userId).toBe("user-1");
    await revokeToken(ctx.db, ctx.workspaceId, id);
    expect(await verifyToken(ctx.db, token)).toBeNull();
  });
});

describe("source tools", () => {
  beforeEach(async () => {
    await createConnection(ctx.db, {
      workspaceId: ctx.workspaceId,
      projectId: pid,
      source: "gsc",
      accountRef: "sc-domain:meetinkapp.com",
      credentials: "encrypted-secret-blob",
    });
    ctx.origin = "http://127.0.0.1:4500";
  });

  it("list_sources shows status, never credentials", async () => {
    const r = await call("list_sources", { project: "MeetInk" });
    expect(r.structuredContent.sources[0]).toMatchObject({
      source: "gsc",
      account: "sc-domain:meetinkapp.com",
    });
    expect(JSON.stringify(r.structuredContent)).not.toContain("encrypted-secret-blob");
    expect(r.structuredContent.available.map((x: any) => x.source)).toContain("ga4");
  });

  it("add_source returns a browser link and refuses secrets", async () => {
    const g = await call("add_source", { project: "MeetInk", type: "ga4" });
    expect(g.structuredContent.link).toBe(`http://127.0.0.1:4500/p/${pid}/connect/ga4`);
    expect(g.structuredContent.how).toContain("Connect with Google");
    const k = await call("add_source", {
      project: "MeetInk",
      type: "stripe",
      config: { apiKey: "sk_live_SECRET123" },
    });
    expect(k.structuredContent.warning).toContain("never takes secrets");
    expect(JSON.stringify(k)).not.toContain("sk_live_SECRET123");
    expect((await call("add_source", { project: "MeetInk", type: "nope" })).isError).toBe(true);
  });

  it("test_source uses the app's health check", async () => {
    ctx.testConnection = async () => ({ ok: false, error: "invalid_grant" });
    const r = await call("test_source", { project: "MeetInk", source: "gsc" });
    expect(r.structuredContent).toMatchObject({ ok: false, error: "invalid_grant" });
    ctx.testConnection = undefined;
  });

  it("remove_source needs confirm: true", async () => {
    const no = await call("remove_source", { project: "MeetInk", source: "gsc" });
    expect(no.isError).toBe(true);
    expect(no.content[0]?.text).toContain("confirm: true");
    expect(
      (await call("list_sources", { project: "MeetInk" })).structuredContent.sources,
    ).toHaveLength(1);
    const yes = await call("remove_source", { project: "MeetInk", source: "gsc", confirm: true });
    expect(yes.structuredContent.removed).toBe("gsc");
    expect(
      (await call("list_sources", { project: "MeetInk" })).structuredContent.sources,
    ).toHaveLength(0);
  });

  it("add_competitor adds by URL once", async () => {
    const a = await call("add_competitor", {
      project: "MeetInk",
      url: "https://www.granola.ai/pricing",
    });
    expect(a.structuredContent).toMatchObject({
      domain: "granola.ai",
      added: true,
      competitor: "Granola",
    });
    const b = await call("add_competitor", { project: "MeetInk", url: "granola.ai" });
    expect(b.structuredContent.added).toBe(false);
    expect((await call("add_competitor", { project: "MeetInk", url: "not a url" })).isError).toBe(
      true,
    );
  });
});
