import { z } from "zod";
import {
  googleIdentity,
  googleOAuthSchema,
  googleToken,
  hasGoogleCredentials,
  optionalServiceAccount,
  SERVICE_ACCOUNT_STEPS,
} from "../google/auth";
import type { Connector, SyncRow } from "../types";
import { errorMessage, fetchJson, topPerDate } from "../util";

const SCOPE = "https://www.googleapis.com/auth/webmasters.readonly";

const configSchema = z
  .object({
    serviceAccount: optionalServiceAccount,
    oauth: googleOAuthSchema.optional(),
    siteUrl: z
      .string()
      .trim()
      .regex(/^(sc-domain:.+|https?:\/\/.+)$/, "Use sc-domain:example.com or https://example.com/"),
  })
  .refine(hasGoogleCredentials, "Connect with Google or paste a service account key");
type GscConfig = z.infer<typeof configSchema>;

interface QueryResponse {
  rows?: { keys: string[]; clicks: number; impressions: number; ctr: number; position: number }[];
}

async function query(config: GscConfig, body: Record<string, unknown>): Promise<QueryResponse> {
  const token = await googleToken(config, SCOPE);
  return fetchJson<QueryResponse>(
    `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(config.siteUrl)}/searchAnalytics/query`,
    {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify(body),
    },
  );
}

/** Top search queries for a property, with Google's average position. Read-only. */
export async function gscQueries(
  raw: unknown,
  from: string,
  to: string,
  limit = 100,
): Promise<{ query: string; clicks: number; impressions: number; position: number }[]> {
  const config = configSchema.parse(raw);
  const res = await query(config, {
    startDate: from,
    endDate: to,
    dimensions: ["query"],
    rowLimit: limit,
    dataState: "all",
  });
  return (res.rows ?? []).map((r) => ({
    query: r.keys[0] ?? "",
    clicks: r.clicks,
    impressions: r.impressions,
    position: Math.round(r.position * 10) / 10,
  }));
}

/** Clicks, impressions, CTR and average position per query or page, for one range. */
export async function gscRows(
  raw: unknown,
  dimension: "query" | "page",
  from: string,
  to: string,
  limit = 500,
): Promise<{ key: string; clicks: number; impressions: number; ctr: number; position: number }[]> {
  const config = configSchema.parse(raw);
  const res = await query(config, {
    startDate: from,
    endDate: to,
    dimensions: [dimension],
    rowLimit: limit,
    dataState: "all",
  });
  return (res.rows ?? []).map((r) => ({
    key: r.keys[0] ?? "",
    clicks: r.clicks,
    impressions: r.impressions,
    ctr: r.ctr,
    position: Math.round(r.position * 10) / 10,
  }));
}

export const gscConnector: Connector<GscConfig> = {
  id: "gsc",
  name: "Search Console",
  description: "Search clicks, impressions, average position, top queries and pages.",
  fields: [
    {
      key: "siteUrl",
      label: "Property",
      type: "text",
      placeholder: "sc-domain:example.com",
      help: "Domain property: sc-domain:example.com. URL-prefix property: https://example.com/",
    },
    {
      key: "serviceAccount",
      label: "Service account JSON key",
      type: "textarea",
      placeholder: '{ "type": "service_account", … }',
      help: "You can reuse the same key as Google Analytics.",
    },
  ],
  configSchema,
  setup: [
    ...SERVICE_ACCOUNT_STEPS.map((s) =>
      s.replace("the API named below", "the “Google Search Console API”"),
    ),
    "In Search Console → Settings → Users and permissions → Add user: the service account email, Restricted.",
    "Paste the property and the whole JSON file here. Search data arrives 2–3 days late.",
  ],
  docsUrl: "https://developers.google.com/webmaster-tools/v1/how-tos/search_analytics",
  maxBackfillDays: 480,
  metrics: ["search.clicks", "search.impressions", "search.position"],

  async test(config) {
    try {
      const token = await googleToken(config, SCOPE);
      await fetchJson(
        `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(config.siteUrl)}`,
        { headers: { authorization: `Bearer ${token}` } },
      );
      return { ok: true, account: config.siteUrl };
    } catch (err) {
      const msg = errorMessage(err);
      const hint =
        msg.includes("403") || msg.includes("404")
          ? ` — add ${googleIdentity(config)} as a user on this property.`
          : "";
      return { ok: false, error: msg + hint };
    }
  },

  async *sync(config, range): AsyncIterable<SyncRow> {
    const base = { startDate: range.from, endDate: range.to, dataState: "all" };

    const totals = await query(config, { ...base, dimensions: ["date"], rowLimit: 1000 });
    for (const r of totals.rows ?? []) {
      const date = r.keys[0] ?? "";
      yield { type: "metric", metric: "search.clicks", date, value: r.clicks };
      yield { type: "metric", metric: "search.impressions", date, value: r.impressions };
      yield {
        type: "metric",
        metric: "search.position",
        date,
        value: Math.round(r.position * 10) / 10,
      };
    }

    for (const [dimension, label] of [
      ["query", "query"],
      ["page", "page"],
      ["country", "country"],
    ] as const) {
      const res = await query(config, {
        ...base,
        dimensions: ["date", dimension],
        rowLimit: 25000,
      });
      const rows = (res.rows ?? []).map((r) => ({
        date: r.keys[0] ?? "",
        dimensionValue: r.keys[1] ?? "",
        value: r.clicks,
        impressions: r.impressions,
      }));
      for (const r of topPerDate(rows, 50)) {
        yield {
          type: "breakdown",
          metric: "search.clicks",
          date: r.date,
          dimensionType: label,
          dimensionValue: r.dimensionValue,
          value: r.value,
        };
      }
    }
  },
};
