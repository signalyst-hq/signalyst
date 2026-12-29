import {
  addCompetitor,
  breakdownTotals,
  competitorFeed,
  type Db,
  deleteConnection,
  getSetting,
  listCompetitors,
  listConnections,
  listProjects,
  schema,
} from "@signalyst/db";
import { addDays, todayIso } from "@signalyst/shared";
import { and, eq, gte, lte } from "drizzle-orm";
import { listOpportunities, type Opportunity, setOpportunityStatus } from "./opportunities";

export interface Ctx {
  db: Db;
  workspaceId: string;
  /** Where the app is reached, for connect links (e.g. http://127.0.0.1:4500). */
  origin?: string;
  /** Health check for one connection, run by the app (it holds the encryption key). */
  testConnection?: (
    connectionId: string,
  ) => Promise<{ ok: boolean; account?: string; error?: string }>;
}

const SOURCES: Record<string, { name: string; auth: "google" | "key" }> = {
  ga4: { name: "Google Analytics 4", auth: "google" },
  gsc: { name: "Search Console", auth: "google" },
  stripe: { name: "Stripe", auth: "key" },
  amplitude: { name: "Amplitude", auth: "key" },
  posthog: { name: "PostHog", auth: "key" },
  cloudflare: { name: "Cloudflare Web Analytics", auth: "key" },
  sentry: { name: "Sentry", auth: "key" },
  hn: { name: "Hacker News", auth: "key" },
};

type Args = Record<string, unknown>;
type Project = Awaited<ReturnType<typeof listProjects>>[number];

export class ToolError extends Error {}

const str = (a: Args, k: string) => (typeof a[k] === "string" ? (a[k] as string).trim() : "");
const num = (a: Args, k: string, d: number, max: number) => {
  const n = Number(a[k]);
  return Number.isFinite(n) && n > 0 ? Math.min(Math.floor(n), max) : d;
};

/** By id, name or domain, case ignored. */
async function project(ctx: Ctx, a: Args): Promise<Project> {
  const q = str(a, "project").toLowerCase();
  const all = await listProjects(ctx.db, ctx.workspaceId);
  if (!q) {
    if (all.length === 1 && all[0]) return all[0];
    throw new ToolError(`Say which project: ${all.map((p) => p.name).join(", ")}`);
  }
  const host = (u: string | null) => {
    try {
      return u ? new URL(u).hostname.replace(/^www\./, "").toLowerCase() : "";
    } catch {
      return "";
    }
  };
  const p =
    all.find((x) => x.id === q) ??
    all.find((x) => x.name.toLowerCase() === q) ??
    all.find(
      (x) =>
        host(x.url) ===
        q
          .replace(/^https?:\/\//, "")
          .replace(/^www\./, "")
          .replace(/\/.*$/, ""),
    ) ??
    all.find((x) => x.name.toLowerCase().includes(q));
  if (!p) throw new ToolError(`No project "${q}". Projects: ${all.map((x) => x.name).join(", ")}`);
  return p;
}

/** from/to as YYYY-MM-DD, or the last `days` days (28 by default). */
function range(a: Args) {
  const iso = /^\d{4}-\d{2}-\d{2}$/;
  const to = iso.test(str(a, "to")) ? str(a, "to") : todayIso();
  const from = iso.test(str(a, "from"))
    ? str(a, "from")
    : addDays(to, -(num(a, "days", 28, 365) - 1));
  const days = Math.max(1, Math.round((Date.parse(to) - Date.parse(from)) / 86400_000) + 1);
  return { from, to, prevTo: addDays(from, -1), prevFrom: addDays(from, -days) };
}

async function totals(db: Db, pid: string, from: string, to: string) {
  const rows = await db
    .select({
      source: schema.metricsDaily.source,
      metric: schema.metricsDaily.metric,
      value: schema.metricsDaily.value,
    })
    .from(schema.metricsDaily)
    .where(
      and(
        eq(schema.metricsDaily.projectId, pid),
        gte(schema.metricsDaily.date, from),
        lte(schema.metricsDaily.date, to),
      ),
    );
  const acc = new Map<string, { sum: number; n: number }>();
  for (const r of rows) {
    const k = `${r.source}|${r.metric}`;
    const x = acc.get(k) ?? { sum: 0, n: 0 };
    x.sum += r.value;
    x.n += 1;
    acc.set(k, x);
  }
  const out: Record<string, Record<string, number>> = {};
  for (const [k, x] of acc) {
    const [source, metric] = k.split("|") as [string, string];
    // Averages for rates and positions, sums for counts.
    const avg = /position|rate|mrr|customers/.test(metric);
    out[source] ??= {};
    out[source][metric] = Math.round((avg ? x.sum / x.n : x.sum) * 100) / 100;
  }
  return out;
}

const PROJECT = {
  project: { type: "string", description: "Project id, name or domain (e.g. meetinkapp.com)." },
};
const RANGE = {
  days: { type: "number", description: "Last N days (default 28)." },
  from: { type: "string", description: "Start date YYYY-MM-DD (optional)." },
  to: { type: "string", description: "End date YYYY-MM-DD (optional, default today)." },
};

export const TOOLS = [
  {
    name: "list_projects",
    description:
      "List the projects in this Signalyst workspace, with their website and connected tools.",
    inputSchema: { type: "object", properties: {} },
    readOnly: true,
    async run(ctx: Ctx) {
      const all = (await listProjects(ctx.db, ctx.workspaceId)).filter((p) => !p.demo);
      return Promise.all(
        all.map(async (p) => ({
          id: p.id,
          name: p.name,
          url: p.url,
          timezone: p.timezone,
          sources: (await listConnections(ctx.db, p.id)).map((c) => c.source),
        })),
      );
    },
  },
  {
    name: "get_project_overview",
    description:
      "Key numbers for a project over a date range, next to the period before: visits, users, page views (GA4, Cloudflare), search clicks, impressions and position (Search Console), active users and signups (Amplitude, PostHog), revenue (Stripe), errors (Sentry). Also each tool's sync status.",
    inputSchema: { type: "object", properties: { ...PROJECT, ...RANGE } },
    readOnly: true,
    async run(ctx: Ctx, a: Args) {
      const p = await project(ctx, a);
      const r = range(a);
      const [now, before, conns, inputs] = await Promise.all([
        totals(ctx.db, p.id, r.from, r.to),
        totals(ctx.db, p.id, r.prevFrom, r.prevTo),
        listConnections(ctx.db, p.id),
        getSetting<Record<string, string>>(ctx.db, ctx.workspaceId, `inputs:${p.id}`),
      ]);
      return {
        project: { id: p.id, name: p.name, url: p.url, currency: p.currency },
        range: r,
        metrics: now,
        previous: before,
        sources: conns.map((c) => ({
          source: c.source,
          account: c.accountRef,
          status: c.status,
          lastSyncAt: c.lastSyncAt,
          lastError: c.lastError?.slice(0, 160) ?? null,
        })),
        founderInputs: inputs ?? {},
      };
    },
  },
  {
    name: "get_traffic",
    description:
      "Where visitors come from and what they open: channels, landing pages, countries and devices (GA4); referrers and top pages (Cloudflare).",
    inputSchema: {
      type: "object",
      properties: {
        ...PROJECT,
        ...RANGE,
        limit: { type: "number", description: "Rows per list (default 15)." },
      },
    },
    readOnly: true,
    async run(ctx: Ctx, a: Args) {
      const p = await project(ctx, a);
      const r = range(a);
      const limit = num(a, "limit", 15, 100);
      const lists: [string, string, string][] = [
        ["ga4", "traffic.visits", "channel"],
        ["ga4", "traffic.visits", "landing_page"],
        ["ga4", "traffic.visits", "country"],
        ["ga4", "traffic.visits", "device"],
        ["cloudflare", "traffic.visits", "referrer"],
        ["cloudflare", "traffic.visits", "page"],
        ["cloudflare", "traffic.visits", "country"],
      ];
      const out: Record<string, { label: string; value: number }[]> = {};
      for (const [source, metric, dimensionType] of lists) {
        const rows = await breakdownTotals(ctx.db, {
          projectId: p.id,
          source,
          metric,
          dimensionType,
          from: r.from,
          to: r.to,
          limit,
        });
        if (rows.length) out[`${source}.${dimensionType}`] = rows;
      }
      return { project: p.name, range: r, visits: out };
    },
  },
  {
    name: "get_search_console",
    description:
      "Google Search Console for a project: total clicks, impressions and average position; top queries and pages by clicks; and searches the site shows up for with impressions and position (from the last Opportunities check).",
    inputSchema: {
      type: "object",
      properties: {
        ...PROJECT,
        ...RANGE,
        limit: { type: "number", description: "Rows per list (default 25)." },
      },
    },
    readOnly: true,
    async run(ctx: Ctx, a: Args) {
      const p = await project(ctx, a);
      const r = range(a);
      const limit = num(a, "limit", 25, 200);
      const q = (dimensionType: string) =>
        breakdownTotals(ctx.db, {
          projectId: p.id,
          source: "gsc",
          metric: "search.clicks",
          dimensionType,
          from: r.from,
          to: r.to,
          limit,
        });
      const [t, queries, pages, comm] = await Promise.all([
        totals(ctx.db, p.id, r.from, r.to),
        q("query"),
        q("page"),
        getSetting<{ items?: { demand?: { source: string }[] }[] }>(
          ctx.db,
          ctx.workspaceId,
          `community:${p.id}`,
        ),
      ]);
      return {
        project: p.name,
        range: r,
        totals: t.gsc ?? null,
        topQueriesByClicks: queries,
        topPagesByClicks: pages,
        queriesWithImpressions: (comm?.items?.[0]?.demand ?? [])
          .filter((d) => d.source === "google")
          .slice(0, limit),
        autocomplete: (comm?.items?.[0]?.demand ?? [])
          .filter((d) => d.source === "suggest")
          .slice(0, limit),
      };
    },
  },
  {
    name: "list_opportunities",
    description:
      "Opportunities Signalyst found for a project, with full details (suggested replies, post drafts, outlines, platform rules, best times, links). Tabs: help (threads to reply to), posts (posts to write, by platform), seo, media (video and social), links (backlinks), reach (launch sites, lists, communities, people to contact). Each has a key for update_opportunity_status.",
    inputSchema: {
      type: "object",
      properties: {
        ...PROJECT,
        tab: { type: "string", enum: ["help", "posts", "seo", "media", "links", "reach"] },
        status: {
          type: "string",
          enum: ["todo", "done", "skipped", "all"],
          description: "Default todo.",
        },
        platform: {
          type: "string",
          description: "Filter by platform name, e.g. Reddit, dev.to, YouTube.",
        },
        effort: { type: "string", enum: ["quick", "medium", "big"] },
        limit: { type: "number", description: "Max items (default 50)." },
      },
    },
    readOnly: true,
    async run(ctx: Ctx, a: Args) {
      const p = await project(ctx, a);
      const tab = str(a, "tab");
      const status = str(a, "status") || "todo";
      const platform = str(a, "platform").toLowerCase();
      const effort = str(a, "effort");
      const all = await listOpportunities(ctx.db, ctx.workspaceId, p.id);
      const items = all.filter(
        (o: Opportunity) =>
          (!tab || o.tab === tab) &&
          (status === "all" || o.status === status) &&
          (!platform || o.platform.toLowerCase().includes(platform)) &&
          (!effort || o.effort === effort),
      );
      const counts: Record<string, number> = {};
      for (const o of all) if (o.status === "todo") counts[o.tab] = (counts[o.tab] ?? 0) + 1;
      return {
        project: p.name,
        openByTab: counts,
        total: items.length,
        items: items.slice(0, num(a, "limit", 50, 300)),
      };
    },
  },
  {
    name: "update_opportunity_status",
    description:
      "Mark an opportunity done, skipped or back to todo, with an optional note (e.g. the link to what you posted). Copies of the same to-do elsewhere in Signalyst follow. The only tool that writes.",
    inputSchema: {
      type: "object",
      properties: {
        ...PROJECT,
        key: { type: "string", description: "The opportunity key from list_opportunities." },
        status: { type: "string", enum: ["todo", "done", "skipped"] },
        note: { type: "string", description: "Optional, max 500 characters." },
      },
      required: ["key", "status"],
    },
    readOnly: false,
    async run(ctx: Ctx, a: Args) {
      const p = await project(ctx, a);
      const key = str(a, "key");
      const status = str(a, "status");
      if (!/^[a-z]+:[0-9a-z]+$/.test(key))
        throw new ToolError("key looks wrong; copy it from list_opportunities.");
      if (status !== "todo" && status !== "done" && status !== "skipped")
        throw new ToolError("status must be todo, done or skipped.");
      const known = (await listOpportunities(ctx.db, ctx.workspaceId, p.id)).find(
        (o) => o.key === key,
      );
      if (!known) throw new ToolError(`No opportunity ${key} in ${p.name}.`);
      const note = typeof a.note === "string" ? a.note : undefined;
      const keys = await setOpportunityStatus(ctx.db, ctx.workspaceId, p.id, key, status, note);
      return { project: p.name, key, title: known.title, status, updatedKeys: keys.length };
    },
  },
  {
    name: "list_competitors",
    description:
      "A project's competitors and their latest changes (pricing, launches, hiring, pages, press, reviews).",
    inputSchema: {
      type: "object",
      properties: {
        ...PROJECT,
        days: { type: "number", description: "Changes from the last N days (default 30)." },
      },
    },
    readOnly: true,
    async run(ctx: Ctx, a: Args) {
      const p = await project(ctx, a);
      const since = addDays(todayIso(), -num(a, "days", 30, 365));
      const [rivals, feed] = await Promise.all([
        listCompetitors(ctx.db, p.id),
        competitorFeed(ctx.db, p.id, since, 60),
      ]);
      return {
        project: p.name,
        competitors: rivals.map((r) => ({ id: r.id, name: r.name, domain: r.domain })),
        changes: feed,
      };
    },
  },
  {
    name: "get_pending_inputs",
    description:
      "The project questions on the Overview (launch date, users, revenue, goal, audience, channels): what the founder answered and what is still missing.",
    inputSchema: { type: "object", properties: { ...PROJECT } },
    readOnly: true,
    async run(ctx: Ctx, a: Args) {
      const p = await project(ctx, a);
      const fields = ["launched", "users", "revenue", "goal", "audience", "channels"];
      const got =
        (await getSetting<Record<string, string>>(ctx.db, ctx.workspaceId, `inputs:${p.id}`)) ?? {};
      return {
        project: p.name,
        answered: Object.fromEntries(fields.filter((f) => got[f]).map((f) => [f, got[f]])),
        missing: fields.filter((f) => !got[f]),
      };
    },
  },
  {
    name: "list_sources",
    description:
      "The tools connected to a project (GA4, Search Console, Stripe, Amplitude, Cloudflare…) with status, account and last sync, plus its competitors. Never returns keys or tokens.",
    inputSchema: { type: "object", properties: { ...PROJECT } },
    readOnly: true,
    async run(ctx: Ctx, a: Args) {
      const p = await project(ctx, a);
      const [conns, rivals] = await Promise.all([
        listConnections(ctx.db, p.id),
        listCompetitors(ctx.db, p.id),
      ]);
      return {
        project: p.name,
        sources: conns.map((c) => ({
          source: c.source,
          name: SOURCES[c.source]?.name ?? c.source,
          account: c.accountRef,
          status: c.status,
          lastSyncAt: c.lastSyncAt,
          lastError: c.lastError?.slice(0, 160) ?? null,
        })),
        available: Object.entries(SOURCES)
          .filter(([id]) => !conns.some((c) => c.source === id))
          .map(([id, s]) => ({ source: id, name: s.name })),
        competitors: rivals.map((r) => ({ name: r.name, domain: r.domain })),
      };
    },
  },
  {
    name: "add_source",
    description:
      "Start connecting a tool to a project. Returns a link to open in the browser (signed in to Signalyst): Google sources (ga4, gsc) go through Sign in with Google; key-based ones (stripe, amplitude, posthog, cloudflare, sentry) open a form where the key is typed and stored encrypted. Never send keys or tokens here: this tool doesn't accept them.",
    inputSchema: {
      type: "object",
      properties: {
        ...PROJECT,
        type: { type: "string", enum: Object.keys(SOURCES), description: "Which tool to connect." },
      },
      required: ["type"],
    },
    readOnly: true,
    async run(ctx: Ctx, a: Args) {
      const p = await project(ctx, a);
      const type = str(a, "type");
      const s = SOURCES[type];
      if (!s)
        throw new ToolError(`Unknown source. Use one of: ${Object.keys(SOURCES).join(", ")}.`);
      const warning =
        a.config !== undefined ||
        a.key !== undefined ||
        a.apiKey !== undefined ||
        a.token !== undefined
          ? "Ignored the key or config you sent: Signalyst never takes secrets over MCP. Enter it in the browser form."
          : undefined;
      const base = ctx.origin ?? "http://127.0.0.1:4500";
      const already = (await listConnections(ctx.db, p.id)).find((c) => c.source === type);
      return {
        project: p.name,
        source: type,
        name: s.name,
        link: `${base}/p/${p.id}/connect/${type}`,
        how:
          s.auth === "google"
            ? "Open the link, click Connect with Google, approve read-only access, then pick the property or site."
            : "Open the link and paste a read-only key into the form; it's stored encrypted and never shown again.",
        alreadyConnected: already ? { status: already.status, account: already.accountRef } : null,
        ...(warning ? { warning } : {}),
      };
    },
  },
  {
    name: "test_source",
    description:
      "Health check one connected tool: tries its credentials and reports ok or the error.",
    inputSchema: {
      type: "object",
      properties: { ...PROJECT, source: { type: "string", description: "e.g. ga4, gsc, stripe" } },
      required: ["source"],
    },
    readOnly: true,
    async run(ctx: Ctx, a: Args) {
      const p = await project(ctx, a);
      const c = (await listConnections(ctx.db, p.id)).find((x) => x.source === str(a, "source"));
      if (!c) throw new ToolError(`${str(a, "source")} isn't connected to ${p.name}.`);
      if (!ctx.testConnection)
        throw new ToolError("Health checks run only through the Signalyst app.");
      const r = await ctx.testConnection(c.id);
      return {
        project: p.name,
        source: c.source,
        ok: r.ok,
        account: r.account ?? c.accountRef,
        error: r.error?.slice(0, 200) ?? null,
        lastSyncAt: c.lastSyncAt,
      };
    },
  },
  {
    name: "remove_source",
    description:
      "Disconnect a tool from a project and delete its stored credentials. Synced numbers stay. Requires confirm: true.",
    inputSchema: {
      type: "object",
      properties: {
        ...PROJECT,
        source: { type: "string" },
        confirm: { type: "boolean", description: "Must be true; anything else refuses." },
      },
      required: ["source", "confirm"],
    },
    readOnly: false,
    async run(ctx: Ctx, a: Args) {
      const p = await project(ctx, a);
      const c = (await listConnections(ctx.db, p.id)).find((x) => x.source === str(a, "source"));
      if (!c) throw new ToolError(`${str(a, "source")} isn't connected to ${p.name}.`);
      if (a.confirm !== true)
        throw new ToolError(
          `Not removed. This disconnects ${SOURCES[c.source]?.name ?? c.source} (${c.accountRef ?? "no account"}) from ${p.name}. Call again with confirm: true if that's what you want.`,
        );
      await deleteConnection(ctx.db, c.id);
      return { project: p.name, removed: c.source, account: c.accountRef };
    },
  },
  {
    name: "add_competitor",
    description: "Track a competitor for a project by its website URL or domain.",
    inputSchema: {
      type: "object",
      properties: {
        ...PROJECT,
        url: { type: "string", description: "e.g. https://freshersworld.com or freshersworld.com" },
        name: { type: "string", description: "Optional display name." },
      },
      required: ["url"],
    },
    readOnly: false,
    async run(ctx: Ctx, a: Args) {
      const p = await project(ctx, a);
      let domain: string;
      try {
        const raw = str(a, "url");
        domain = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`).hostname
          .replace(/^www\./, "")
          .toLowerCase();
      } catch {
        throw new ToolError("That doesn't look like a website address.");
      }
      if (!domain.includes(".")) throw new ToolError("That doesn't look like a website address.");
      const rivals = await listCompetitors(ctx.db, p.id);
      const have = rivals.find((r) => r.domain === domain);
      if (have)
        return {
          project: p.name,
          competitor: have.name,
          domain,
          added: false,
          note: "Already tracked.",
        };
      const label =
        str(a, "name") || (domain.split(".")[0] ?? domain).replace(/^./, (c) => c.toUpperCase());
      await addCompetitor(ctx.db, {
        workspaceId: ctx.workspaceId,
        projectId: p.id,
        name: label.slice(0, 60),
        domain,
      });
      return {
        project: p.name,
        competitor: label,
        domain,
        added: true,
        note: "Open Competitors in Signalyst to pull its profile (that step uses AI).",
      };
    },
  },
] as const;

export type ToolName = (typeof TOOLS)[number]["name"];

export async function callTool(ctx: Ctx, name: string, args: Args = {}) {
  const tool = TOOLS.find((t) => t.name === name);
  if (!tool) throw new ToolError(`Unknown tool ${name}`);
  return (tool.run as (c: Ctx, a: Args) => Promise<unknown>)(ctx, args);
}
