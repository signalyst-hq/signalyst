import type { MetricKey } from "@signalyst/shared";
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
import { compactToIso, errorMessage, fetchJson, topPerDate } from "../util";

const SCOPE = "https://www.googleapis.com/auth/analytics.readonly";

const configSchema = z
  .object({
    serviceAccount: optionalServiceAccount,
    oauth: googleOAuthSchema.optional(),
    propertyId: z.string().trim().regex(/^\d+$/, "The GA4 property ID is a number, e.g. 412345678"),
  })
  .refine(hasGoogleCredentials, "Connect with Google or paste a service account key");
type Ga4Config = z.infer<typeof configSchema>;

interface ReportResponse {
  rows?: { dimensionValues: { value: string }[]; metricValues: { value: string }[] }[];
}

async function runReport(
  config: Ga4Config,
  body: Record<string, unknown>,
): Promise<ReportResponse> {
  const token = await googleToken(config, SCOPE);
  return fetchJson<ReportResponse>(
    `https://analyticsdata.googleapis.com/v1beta/properties/${config.propertyId}:runReport`,
    {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify(body),
    },
  );
}

const TOTALS: [string, MetricKey][] = [
  ["sessions", "traffic.visits"],
  ["activeUsers", "traffic.users"],
  ["screenPageViews", "traffic.pageviews"],
];

const BREAKDOWNS: [dimension: string, label: string][] = [
  ["sessionDefaultChannelGroup", "channel"],
  ["landingPage", "landing_page"],
  ["country", "country"],
  ["deviceCategory", "device"],
  // Where a session came from (e.g. chatgpt.com, perplexity.ai), for AI-referral counts.
  ["sessionSource", "source"],
];

export const ga4Connector: Connector<Ga4Config> = {
  id: "ga4",
  name: "Google Analytics 4",
  description: "Visitors, sessions, page views, channels, landing pages, countries.",
  fields: [
    {
      key: "propertyId",
      label: "GA4 property ID",
      type: "text",
      placeholder: "412345678",
      help: "GA4 → Admin → Property details → Property ID.",
    },
    {
      key: "serviceAccount",
      label: "Service account JSON key",
      type: "textarea",
      placeholder: '{ "type": "service_account", … }',
      help: "Stored encrypted on this machine. Read-only access.",
    },
  ],
  configSchema,
  setup: [
    ...SERVICE_ACCOUNT_STEPS.map((s) =>
      s.replace("the API named below", "the “Google Analytics Data API”"),
    ),
    "In GA4 → Admin → Property access management, add the service account email as Viewer.",
    "Paste the property ID and the whole JSON file here.",
  ],
  docsUrl: "https://developers.google.com/analytics/devguides/reporting/data/v1/quickstart",
  maxBackfillDays: 400,
  metrics: ["traffic.visits", "traffic.users", "traffic.pageviews"],

  async test(config) {
    try {
      await runReport(config, {
        dateRanges: [{ startDate: "yesterday", endDate: "today" }],
        metrics: [{ name: "sessions" }],
      });
      return { ok: true, account: `GA4 property ${config.propertyId}` };
    } catch (err) {
      const hint = errorMessage(err).includes("403")
        ? ` — add ${googleIdentity(config)} as Viewer on the property.`
        : "";
      return { ok: false, error: errorMessage(err) + hint };
    }
  },

  async *sync(config, range): AsyncIterable<SyncRow> {
    const dateRanges = [{ startDate: range.from, endDate: range.to }];

    const totals = await runReport(config, {
      dateRanges,
      dimensions: [{ name: "date" }],
      metrics: TOTALS.map(([name]) => ({ name })),
      limit: 1000,
    });
    for (const row of totals.rows ?? []) {
      const date = compactToIso(row.dimensionValues[0]?.value ?? "");
      for (let i = 0; i < TOTALS.length; i++) {
        const metric = TOTALS[i]?.[1];
        if (!metric) continue;
        yield { type: "metric", metric, date, value: Number(row.metricValues[i]?.value ?? 0) };
      }
    }

    // Visits and visitors per platform (web, iOS, Android app streams). Never breaks the sync.
    try {
      const res = await runReport(config, {
        dateRanges,
        dimensions: [{ name: "date" }, { name: "platform" }],
        metrics: [{ name: "sessions" }, { name: "totalUsers" }],
        limit: 25000,
      });
      for (const r of res.rows ?? []) {
        const date = compactToIso(r.dimensionValues[0]?.value ?? "");
        const platform = r.dimensionValues[1]?.value || "(not set)";
        const pairs = [
          ["traffic.visits", r.metricValues[0]?.value],
          ["traffic.users", r.metricValues[1]?.value],
        ] as const;
        for (const [metric, v] of pairs)
          if (Number(v)) {
            yield {
              type: "breakdown",
              metric,
              date,
              dimensionType: "platform",
              dimensionValue: platform,
              value: Number(v),
            };
          }
      }
    } catch {
      // Older properties or API limits: the totals above still sync.
    }

    for (const [dimension, label] of BREAKDOWNS) {
      const res = await runReport(config, {
        dateRanges,
        dimensions: [{ name: "date" }, { name: dimension }],
        metrics: [{ name: "sessions" }],
        orderBys: [{ metric: { metricName: "sessions" }, desc: true }],
        limit: 25000,
      });
      const rows = (res.rows ?? []).map((r) => ({
        date: compactToIso(r.dimensionValues[0]?.value ?? ""),
        dimensionValue: r.dimensionValues[1]?.value || "(not set)",
        value: Number(r.metricValues[0]?.value ?? 0),
      }));
      for (const r of topPerDate(rows, 50)) {
        yield {
          type: "breakdown",
          metric: "traffic.visits",
          date: r.date,
          dimensionType: label,
          dimensionValue: r.dimensionValue,
          value: r.value,
        };
      }
    }
  },
};
