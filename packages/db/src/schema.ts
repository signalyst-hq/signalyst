import { sql } from "drizzle-orm";
import { index, integer, primaryKey, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

/**
 * Same schema runs on SQLite (self-host) and Cloudflare D1 (cloud later).
 * Every table carries workspace_id so the cloud is a deploy, not a rewrite.
 * Totals only: no customer rows, emails, raw events or stack traces.
 */

const id = () =>
  text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());
const createdAt = () =>
  text("created_at").notNull().default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ','now'))`);

export const workspaces = sqliteTable("workspaces", {
  id: id(),
  name: text("name").notNull(),
  createdAt: createdAt(),
});

export const projects = sqliteTable("projects", {
  id: id(),
  workspaceId: text("workspace_id")
    .notNull()
    .references(() => workspaces.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  url: text("url"),
  timezone: text("timezone").notNull().default("UTC"),
  currency: text("currency").notNull().default("USD"),
  /** Sample project filled with generated numbers; never synced. */
  demo: integer("demo", { mode: "boolean" }).notNull().default(false),
  createdAt: createdAt(),
});

export const connections = sqliteTable(
  "connections",
  {
    id: id(),
    workspaceId: text("workspace_id").notNull(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    source: text("source").notNull(),
    /** Human label for the connected account, e.g. Stripe account name or GA property. */
    accountRef: text("account_ref"),
    /** Encrypted JSON (AES-256-GCM). */
    credentials: text("credentials").notNull(),
    status: text("status", { enum: ["active", "error", "paused"] })
      .notNull()
      .default("active"),
    backfilledFrom: text("backfilled_from"),
    lastSyncAt: text("last_sync_at"),
    lastError: text("last_error"),
    createdAt: createdAt(),
  },
  (t) => [index("connections_project_idx").on(t.projectId)],
);

export const funnelSteps = sqliteTable(
  "funnel_steps",
  {
    workspaceId: text("workspace_id").notNull(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    step: text("step", { enum: ["visit", "signup", "activation", "paid"] }).notNull(),
    source: text("source").notNull(),
    metric: text("metric").notNull(),
  },
  (t) => [primaryKey({ columns: [t.projectId, t.step] })],
);

export const metricsDaily = sqliteTable(
  "metrics_daily",
  {
    workspaceId: text("workspace_id").notNull(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    source: text("source").notNull(),
    metric: text("metric").notNull(),
    date: text("date").notNull(),
    value: real("value").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.projectId, t.source, t.metric, t.date] }),
    index("metrics_daily_date_idx").on(t.projectId, t.date),
  ],
);

export const metricsBreakdown = sqliteTable(
  "metrics_breakdown",
  {
    workspaceId: text("workspace_id").notNull(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    source: text("source").notNull(),
    metric: text("metric").notNull(),
    date: text("date").notNull(),
    dimensionType: text("dimension_type").notNull(),
    dimensionValue: text("dimension_value").notNull(),
    value: real("value").notNull(),
  },
  (t) => [
    primaryKey({
      columns: [t.projectId, t.source, t.metric, t.date, t.dimensionType, t.dimensionValue],
    }),
  ],
);

export const signals = sqliteTable(
  "signals",
  {
    id: id(),
    workspaceId: text("workspace_id").notNull(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    source: text("source").notNull(),
    externalId: text("external_id").notNull(),
    kind: text("kind").notNull(),
    title: text("title").notNull(),
    url: text("url"),
    score: real("score"),
    occurredAt: text("occurred_at").notNull(),
  },
  (t) => [index("signals_unique_idx").on(t.projectId, t.source, t.externalId)],
);

export const events = sqliteTable("events", {
  id: id(),
  workspaceId: text("workspace_id").notNull(),
  projectId: text("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  kind: text("kind", { enum: ["deploy", "launch", "pricing", "note"] }).notNull(),
  title: text("title").notNull(),
  url: text("url"),
  occurredAt: text("occurred_at").notNull(),
  createdAt: createdAt(),
});

export const syncRuns = sqliteTable(
  "sync_runs",
  {
    id: id(),
    workspaceId: text("workspace_id").notNull(),
    connectionId: text("connection_id")
      .notNull()
      .references(() => connections.id, { onDelete: "cascade" }),
    rangeFrom: text("range_from").notNull(),
    rangeTo: text("range_to").notNull(),
    startedAt: text("started_at").notNull(),
    finishedAt: text("finished_at"),
    status: text("status", { enum: ["running", "ok", "error"] }).notNull(),
    rows: integer("rows").notNull().default(0),
    error: text("error"),
  },
  (t) => [index("sync_runs_connection_idx").on(t.connectionId, t.startedAt)],
);

export const insights = sqliteTable("insights", {
  id: id(),
  workspaceId: text("workspace_id").notNull(),
  projectId: text("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  periodStart: text("period_start").notNull(),
  periodEnd: text("period_end").notNull(),
  metric: text("metric").notNull(),
  change: real("change"),
  cause: text("cause"),
  label: text("label", { enum: ["confirmed", "likely", "possible"] }),
  evidence: text("evidence", { mode: "json" }),
  feedback: text("feedback", { enum: ["useful", "wrong"] }),
  createdAt: createdAt(),
});

export const briefs = sqliteTable("briefs", {
  id: id(),
  workspaceId: text("workspace_id").notNull(),
  projectId: text("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  periodStart: text("period_start").notNull(),
  periodEnd: text("period_end").notNull(),
  content: text("content").notNull(),
  deliveredTo: text("delivered_to", { mode: "json" }),
  createdAt: createdAt(),
});

export const settings = sqliteTable(
  "settings",
  {
    workspaceId: text("workspace_id").notNull(),
    key: text("key").notNull(),
    value: text("value", { mode: "json" }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.workspaceId, t.key] })],
);

/** Background job bookkeeping, so missed runs catch up after a restart. */
export const jobs = sqliteTable("jobs", {
  name: text("name").primaryKey(),
  lastRunAt: text("last_run_at"),
  lastStatus: text("last_status"),
  lastError: text("last_error"),
});

// ---------- accounts ----------

export const users = sqliteTable("users", {
  id: id(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  /** scrypt$N$r$p$salt$hash (base64) */
  passwordHash: text("password_hash").notNull(),
  createdAt: createdAt(),
});

export const members = sqliteTable(
  "members",
  {
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: text("role", { enum: ["owner", "admin", "member"] }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.workspaceId, t.userId] })],
);

/** Only the SHA-256 of the session token is stored. */
export const sessions = sqliteTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: text("expires_at").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

export const invites = sqliteTable("invites", {
  id: text("id").primaryKey(),
  workspaceId: text("workspace_id")
    .notNull()
    .references(() => workspaces.id, { onDelete: "cascade" }),
  email: text("email").notNull(),
  role: text("role", { enum: ["admin", "member"] }).notNull(),
  invitedBy: text("invited_by").references(() => users.id, { onDelete: "set null" }),
  expiresAt: text("expires_at").notNull(),
  acceptedAt: text("accepted_at"),
  createdAt: createdAt(),
});

export const passwordResets = sqliteTable("password_resets", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expiresAt: text("expires_at").notNull(),
  usedAt: text("used_at"),
  createdAt: createdAt(),
});

// ---------- competitors ----------

export const competitors = sqliteTable(
  "competitors",
  {
    id: id(),
    workspaceId: text("workspace_id").notNull(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    domain: text("domain").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("competitors_project_idx").on(t.projectId)],
);

/** Things a competitor did: price change, launch, hiring push, new page, press. */
export const competitorEvents = sqliteTable(
  "competitor_events",
  {
    id: id(),
    workspaceId: text("workspace_id").notNull(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    competitorId: text("competitor_id")
      .notNull()
      .references(() => competitors.id, { onDelete: "cascade" }),
    kind: text("kind", {
      enum: [
        "pricing",
        "launch",
        "hiring",
        "page",
        "press",
        "review",
        "listing",
        "social",
        "seo",
        "rank",
      ],
    }).notNull(),
    title: text("title").notNull(),
    /** One line on why it matters to you. */
    note: text("note"),
    url: text("url"),
    importance: text("importance", { enum: ["high", "medium", "low"] }).notNull(),
    occurredAt: text("occurred_at").notNull(),
  },
  (t) => [index("competitor_events_project_idx").on(t.projectId, t.occurredAt)],
);

/** Weekly public numbers: estimated visits, open roles, cheapest paid plan, review count. */
export const competitorMetrics = sqliteTable(
  "competitor_metrics",
  {
    workspaceId: text("workspace_id").notNull(),
    competitorId: text("competitor_id")
      .notNull()
      .references(() => competitors.id, { onDelete: "cascade" }),
    metric: text("metric").notNull(),
    date: text("date").notNull(),
    value: real("value").notNull(),
  },
  (t) => [primaryKey({ columns: [t.competitorId, t.metric, t.date] })],
);
