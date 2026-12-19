import { addDays } from "@signalyst/shared";
import { z } from "zod";
import type { Connector, SyncRow } from "../types";
import { errorMessage, fetchJson, optionalText } from "../util";

const configSchema = z.object({
  host: z
    .string()
    .trim()
    .url()
    .default("https://sentry.io")
    .transform((v) => v.replace(/\/+$/, "")),
  token: z.string().trim().min(20, "Paste a Sentry auth token"),
  org: z.string().trim().min(1, "Organization slug, e.g. acme"),
  project: optionalText,
});
type SentryConfig = z.infer<typeof configSchema>;

interface StatsResponse {
  intervals: string[];
  groups: { series: Record<string, number[]> }[];
}

async function api<T>(config: SentryConfig, path: string, params: [string, string][]) {
  const qs = new URLSearchParams(params).toString();
  return fetchJson<T>(`${config.host}/api/0${path}?${qs}`, {
    headers: { authorization: `Bearer ${config.token}` },
  });
}

export const sentryConnector: Connector<SentryConfig> = {
  id: "sentry",
  name: "Sentry",
  description: "Error counts per day. Counts only, no stack traces.",
  fields: [
    {
      key: "host",
      label: "Sentry URL",
      type: "select",
      defaultValue: "https://sentry.io",
      options: [
        { value: "https://sentry.io", label: "sentry.io (US)" },
        { value: "https://de.sentry.io", label: "de.sentry.io (EU)" },
      ],
    },
    { key: "org", label: "Organization slug", type: "text", placeholder: "acme" },
    {
      key: "project",
      label: "Project slug",
      type: "text",
      optional: true,
      placeholder: "web-app",
      help: "Leave empty to count errors across the whole organization.",
    },
    { key: "token", label: "Auth token", type: "password", placeholder: "sntryu_…" },
  ],
  configSchema,
  setup: [
    "Sentry → Settings → Account → Personal Tokens → Create New Token.",
    "Scopes: org:read, project:read, event:read.",
    "The organization slug is in your Sentry URL: sentry.io/organizations/<slug>/.",
  ],
  docsUrl: "https://docs.sentry.io/api/organizations/retrieve-event-counts-for-an-organization-v2/",
  maxBackfillDays: 90,
  metrics: ["quality.errors"],

  async test(config) {
    try {
      const org = await api<{ name: string }>(config, `/organizations/${config.org}/`, []);
      return { ok: true, account: config.project ? `${org.name} / ${config.project}` : org.name };
    } catch (err) {
      return { ok: false, error: errorMessage(err) };
    }
  },

  async *sync(config, range): AsyncIterable<SyncRow> {
    const params: [string, string][] = [
      ["field", "sum(quantity)"],
      ["category", "error"],
      ["outcome", "accepted"],
      ["interval", "1d"],
      ["start", `${range.from}T00:00:00Z`],
      ["end", `${addDays(range.to, 1)}T00:00:00Z`],
    ];
    if (config.project) {
      const projects = await api<{ id: string; slug: string }[]>(
        config,
        `/organizations/${config.org}/projects/`,
        [],
      );
      const match = projects.find((p) => p.slug === config.project);
      if (!match) throw new Error(`Project “${config.project}” not found in ${config.org}`);
      params.push(["project", match.id]);
    }
    const stats = await api<StatsResponse>(
      config,
      `/organizations/${config.org}/stats_v2/`,
      params,
    );
    const totals = new Map<string, number>();
    for (const group of stats.groups) {
      const values = group.series["sum(quantity)"] ?? [];
      stats.intervals.forEach((iso, i) => {
        const date = iso.slice(0, 10);
        totals.set(date, (totals.get(date) ?? 0) + (values[i] ?? 0));
      });
    }
    for (const [date, value] of totals) {
      if (date >= range.from && date <= range.to) {
        yield { type: "metric", metric: "quality.errors", date, value };
      }
    }
  },
};
