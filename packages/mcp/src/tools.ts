import {
  breakdownTotals,
  competitorFeed,
  type Db,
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
}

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
] as const;

export type ToolName = (typeof TOOLS)[number]["name"];

export async function callTool(ctx: Ctx, name: string, args: Args = {}) {
  const tool = TOOLS.find((t) => t.name === name);
  if (!tool) throw new ToolError(`Unknown tool ${name}`);
  return (tool.run as (c: Ctx, a: Args) => Promise<unknown>)(ctx, args);
}
