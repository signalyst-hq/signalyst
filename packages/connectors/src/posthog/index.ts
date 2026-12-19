import { addDays } from "@signalyst/shared";
import { z } from "zod";
import type { Connector, SyncRow } from "../types";
import { errorMessage, fetchJson, optionalText } from "../util";

const configSchema = z.object({
  host: z
    .string()
    .trim()
    .url("Use the full URL, e.g. https://us.posthog.com")
    .transform((v) => v.replace(/\/+$/, "")),
  projectId: z.string().trim().regex(/^\d+$/, "The project ID is a number"),
  apiKey: z.string().trim().startsWith("phx_", "Use a personal API key (starts with phx_)"),
  signupEvent: optionalText,
  activationEvent: optionalText,
});
type PosthogConfig = z.infer<typeof configSchema>;

async function hogql(config: PosthogConfig, query: string): Promise<unknown[][]> {
  const res = await fetchJson<{ results: unknown[][] }>(
    `${config.host}/api/projects/${config.projectId}/query/`,
    {
      method: "POST",
      headers: { authorization: `Bearer ${config.apiKey}`, "content-type": "application/json" },
      body: JSON.stringify({ query: { kind: "HogQLQuery", query } }),
    },
  );
  return res.results;
}

/** Escape a value for a HogQL string literal. */
function lit(v: string) {
  return `'${v.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`;
}

export const posthogConnector: Connector<PosthogConfig> = {
  id: "posthog",
  name: "PostHog",
  description: "Active users, visits, page views, signup and activation events.",
  fields: [
    {
      key: "host",
      label: "PostHog URL",
      type: "select",
      defaultValue: "https://us.posthog.com",
      options: [
        { value: "https://us.posthog.com", label: "US Cloud (us.posthog.com)" },
        { value: "https://eu.posthog.com", label: "EU Cloud (eu.posthog.com)" },
      ],
    },
    { key: "projectId", label: "Project ID", type: "text", placeholder: "12345" },
    { key: "apiKey", label: "Personal API key", type: "password", placeholder: "phx_…" },
    {
      key: "signupEvent",
      label: "Signup event",
      type: "text",
      optional: true,
      placeholder: "user_signed_up",
    },
    {
      key: "activationEvent",
      label: "Activation event",
      type: "text",
      optional: true,
      placeholder: "project_created",
    },
  ],
  configSchema,
  setup: [
    "PostHog → Settings → Personal API keys → Create key. Scope: Query (read), Project (read).",
    "Project ID: Settings → Project → Project ID.",
    "Optional: exact names of your signup and activation events.",
  ],
  docsUrl: "https://posthog.com/docs/api/queries",
  maxBackfillDays: 365,
  metrics: [
    "product.active_users",
    "traffic.visits",
    "traffic.pageviews",
    "product.signups",
    "product.activations",
  ],

  async test(config) {
    try {
      await hogql(config, "SELECT count() FROM events WHERE timestamp > now() - INTERVAL 1 DAY");
      return { ok: true, account: `PostHog project ${config.projectId}` };
    } catch (err) {
      return { ok: false, error: errorMessage(err) };
    }
  },

  async *sync(config, range): AsyncIterable<SyncRow> {
    const where = `timestamp >= toDateTime(${lit(`${range.from} 00:00:00`)}) AND timestamp < toDateTime(${lit(`${addDays(range.to, 1)} 00:00:00`)})`;

    const daily = await hogql(
      config,
      `SELECT toDate(timestamp) AS d,
        count(DISTINCT person_id) AS users,
        countIf(event = '$pageview') AS pageviews,
        count(DISTINCT if(event = '$pageview', properties.$session_id, NULL)) AS sessions
       FROM events WHERE ${where} GROUP BY d ORDER BY d`,
    );
    for (const [d, users, pageviews, sessions] of daily) {
      const date = String(d);
      yield { type: "metric", metric: "product.active_users", date, value: Number(users) };
      yield { type: "metric", metric: "traffic.pageviews", date, value: Number(pageviews) };
      yield { type: "metric", metric: "traffic.visits", date, value: Number(sessions) };
    }

    for (const [event, metric] of [
      [config.signupEvent, "product.signups"],
      [config.activationEvent, "product.activations"],
    ] as const) {
      if (!event) continue;
      const rows = await hogql(
        config,
        `SELECT toDate(timestamp) AS d, count(DISTINCT person_id)
         FROM events WHERE ${where} AND event = ${lit(event)} GROUP BY d ORDER BY d`,
      );
      for (const [d, n] of rows)
        yield { type: "metric", metric, date: String(d), value: Number(n) };
    }
  },
};
