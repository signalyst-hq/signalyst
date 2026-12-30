import { beforeEach, describe, expect, it } from "vitest";
import {
  aiEngines,
  changeLogEntries,
  apiRoute,
  can,
  declareFeature,
  isEnabled,
  isProvided,
  lockedFeature,
  lockedSettings,
  navEntries,
  plugins,
  projectPage,
  publicPages,
  registerPlugin,
  resetPlugins,
  runHook,
} from "./index";

beforeEach(() => resetPlugins());

describe("registry", () => {
  it("registers, replaces by id and collects entries", () => {
    registerPlugin({
      id: "core",
      nav: [{ path: "", label: "Overview", icon: "x", group: "main" }],
    });
    registerPlugin({
      id: "extra",
      nav: [{ path: "/x/demo", label: "Demo", icon: "y", group: "keep" }],
    });
    registerPlugin({
      id: "extra",
      nav: [{ path: "/x/demo2", label: "Demo 2", icon: "y", group: "keep" }],
    });
    expect(plugins()).toHaveLength(2);
    expect(navEntries("ws").map((n) => n.label)).toEqual(["Overview", "Demo 2"]);
  });

  it("rejects bad ids", () => {
    expect(() => registerPlugin({ id: "Bad Id" })).toThrow();
  });

  it("finds project pages and API routes", async () => {
    registerPlugin({
      id: "demo",
      projectPages: [{ slug: "hello", title: "Hello", render: () => "hi" }],
      apiRoutes: [{ path: "demo", method: "GET", handler: async () => new Response("ok") }],
    });
    expect(projectPage("hello", "ws")?.title).toBe("Hello");
    expect(projectPage("nope", "ws")).toBeUndefined();
    expect(
      await (
        await apiRoute("GET", "demo/1")?.handler(new Request("http://x"), { rest: [] })
      )?.text(),
    ).toBe("ok");
    expect(apiRoute("POST", "demo")).toBeUndefined();
  });

  it("runs hooks in order", async () => {
    const seen: string[] = [];
    registerPlugin({ id: "a", hooks: { onProjectCreate: (p) => void seen.push(`a:${p.id}`) } });
    registerPlugin({ id: "b", hooks: { onProjectCreate: (p) => void seen.push(`b:${p.id}`) } });
    await runHook("onProjectCreate", { id: "p1", workspaceId: "w", name: "P", url: null });
    expect(seen).toEqual(["a:p1", "b:p1"]);
  });
});

describe("entitlements", () => {
  it("everything is on by default", () => {
    expect(isEnabled("battlecards", "ws")).toBe(true);
    expect(isEnabled(undefined, "ws")).toBe(true);
  });

  it("a plugin can switch a feature off, and hides its entries", () => {
    registerPlugin({
      id: "plans",
      entitlements: (f, ws) => (f === "battlecards" && ws === "free" ? false : undefined),
    });
    registerPlugin({
      id: "bc",
      nav: [
        {
          path: "/x/battlecards",
          label: "Battlecards",
          icon: "z",
          group: "watch",
          feature: "battlecards",
        },
      ],
    });
    expect(isEnabled("battlecards", "free")).toBe(false);
    expect(isEnabled("battlecards", "paid")).toBe(true);
    expect(navEntries("free")).toHaveLength(0);
    expect(navEntries("paid")).toHaveLength(1);
  });
});

describe("permissions", () => {
  const owner = { id: "u1", role: "owner", workspaceId: "w" };
  const member = { id: "u2", role: "member", workspaceId: "w" };

  it("default: owners do everything, members read and write but don't manage", () => {
    expect(can(owner, "manage")).toBe(true);
    expect(can(member, "read")).toBe(true);
    expect(can(member, "write", "opportunity")).toBe(true);
    expect(can(member, "manage")).toBe(false);
    expect(can(member, "billing")).toBe(false);
  });

  it("a plugin can decide first", () => {
    registerPlugin({
      id: "teams",
      permissions: (u, a) => (a === "billing" && u.role === "member" ? true : undefined),
    });
    expect(can(member, "billing")).toBe(true);
    expect(can(member, "manage")).toBe(false);
  });
});

describe("declared features", () => {
  it("is locked until a plugin provides it", () => {
    declareFeature({ id: "reach", name: "Reach out", description: "People to contact" });
    expect(lockedFeature("reach")?.name).toBe("Reach out");
    expect(isProvided("reach")).toBe(false);
    registerPlugin({ id: "ee", provides: ["reach"] });
    expect(lockedFeature("reach")).toBeNull();
    expect(isProvided("reach")).toBe(true);
  });
  it("unknown features are never locked", () => {
    expect(lockedFeature("nope")).toBeNull();
  });
});

describe("enterprise hooks", () => {
  it("locked settings sections disappear once provided", () => {
    declareFeature({ id: "sso", name: "Single sign-on", description: "", settingsTab: "general" });
    expect(lockedSettings("general").map((f) => f.id)).toEqual(["sso"]);
    expect(lockedSettings("project")).toEqual([]);
    registerPlugin({ id: "ee", provides: ["sso"] });
    expect(lockedSettings("general")).toEqual([]);
  });
  it("collects AI engines and public pages", async () => {
    registerPlugin({
      id: "ee2",
      aiEngines: [
        { id: "x", name: "X", ready: () => true, ask: async () => ({ text: "", sources: [] }) },
      ],
      publicPages: [{ id: "share", render: async (t) => (t === "ok" ? "page" : null) }],
    });
    expect(aiEngines().map((e) => e.id)).toEqual(["x"]);
    expect(await publicPages()[0]?.render("ok", {})).toBe("page");
    expect(await publicPages()[0]?.render("no", {})).toBeNull();
  });
});

describe("change log", () => {
  it("merges plugin entries newest first and skips a failing plugin", async () => {
    const project = { id: "p", workspaceId: "w", name: "Me", url: null };
    registerPlugin({
      id: "a",
      changeLog: { entries: async () => [{ at: "2026-12-01T00:00:00Z", company: "X", text: "old" }] },
    });
    registerPlugin({
      id: "b",
      changeLog: { entries: async () => [{ at: "2026-12-30T00:00:00Z", company: "Y", text: "new" }] },
    });
    registerPlugin({ id: "c", changeLog: { entries: async () => Promise.reject(new Error("down")) } });
    expect((await changeLogEntries(project)).map((e) => e.text)).toEqual(["new", "old"]);
  });
});

