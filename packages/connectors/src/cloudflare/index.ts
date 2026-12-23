import { addDays } from "@signalyst/shared";
import { z } from "zod";
import type { Connector, SyncRow } from "../types";
import { errorMessage, fetchJson, topPerDate } from "../util";

const configSchema = z.object({
  apiToken: z.string().trim().min(20, "Paste a Cloudflare API token"),
  accountId: z
    .string()
    .trim()
    .regex(/^[a-f0-9]{32}$/i, "The account ID is 32 letters and numbers"),
  siteTag: z.string().trim().min(10, "Paste the site tag from Web Analytics"),
});
type CloudflareConfig = z.infer<typeof configSchema>;

interface Group {
  count: number;
  sum: { visits: number };
  dimensions: Record<string, string>;
}

interface GraphResponse {
  data?: { viewer: { accounts: { rows: Group[] }[] } };
  errors?: { message: string }[] | null;
}

async function rum(
  config: CloudflareConfig,
  from: string,
  to: string,
  dims: string[],
): Promise<Group[]> {
  const query = `query($account: String!, $filter: AccountRumPageloadEventsAdaptiveGroupsFilter_InputObject!) {
    viewer { accounts(filter: { accountTag: $account }) {
      rows: rumPageloadEventsAdaptiveGroups(limit: 5000, filter: $filter) {
        count
        sum { visits }
        dimensions { ${dims.join(" ")} }
      }
    } }
  }`;
  const variables = {
    account: config.accountId,
    filter: {
      AND: [
        { datetime_geq: `${from}T00:00:00Z`, datetime_lt: `${addDays(to, 1)}T00:00:00Z` },
        { siteTag: config.siteTag },
        { bot: 0 },
      ],
    },
  };
  const res = await fetchJson<GraphResponse>("https://api.cloudflare.com/client/v4/graphql", {
    method: "POST",
    headers: { authorization: `Bearer ${config.apiToken}`, "content-type": "application/json" },
    body: JSON.stringify({ query, variables }),
  });
  if (res.errors?.length) throw new Error(res.errors.map((e) => e.message).join("; "));
  return res.data?.viewer.accounts[0]?.rows ?? [];
}

export const cloudflareConnector: Connector<CloudflareConfig> = {
  id: "cloudflare",
  name: "Cloudflare Web Analytics",
  description: "Visits and page views, by page, referrer, country and device.",
  fields: [
    {
      key: "apiToken",
      label: "API token",
      type: "password",
      help: "Needs Account → Account Analytics → Read.",
    },
    { key: "accountId", label: "Account ID", type: "text", placeholder: "32 characters" },
    {
      key: "siteTag",
      label: "Site tag",
      type: "text",
      help: "Web Analytics → your site: the 32-character ID in the page address. If visits stay at 0 after connecting, use the token from the JS snippet instead.",
    },
  ],
  configSchema,
  setup: [
    "Cloudflare dashboard → My Profile → API Tokens → Create token → Custom token.",
    "Permission: Account · Account Analytics · Read. Create and copy it.",
    "Account ID: on your account home page (right side, “Account ID”).",
    "Site tag: Analytics & Logs → Web Analytics → your site → Manage site → the token in the snippet.",
  ],
  docsUrl: "https://developers.cloudflare.com/analytics/graphql-api/",
  maxBackfillDays: 90,
  metrics: ["traffic.visits", "traffic.pageviews"],

  async test(config) {
    try {
      const today = new Date().toISOString().slice(0, 10);
      await rum(config, addDays(today, -1), today, ["date"]);
      return { ok: true, account: `Cloudflare site ${config.siteTag.slice(0, 8)}…` };
    } catch (err) {
      return { ok: false, error: errorMessage(err) };
    }
  },

  async *sync(config, range): AsyncIterable<SyncRow> {
    // Cloudflare limits how much one query may span, so go a week at a time.
    for (let from = range.from; from <= range.to; from = addDays(from, 7)) {
      const to = addDays(from, 6) < range.to ? addDays(from, 6) : range.to;

      for (const g of await rum(config, from, to, ["date"])) {
        const date = g.dimensions.date ?? from;
        yield { type: "metric", metric: "traffic.visits", date, value: g.sum.visits };
        yield { type: "metric", metric: "traffic.pageviews", date, value: g.count };
      }

      for (const [dim, label] of [
        ["requestPath", "page"],
        ["refererHost", "referrer"],
        ["countryName", "country"],
        ["deviceType", "device"],
      ] as const) {
        const rows = (await rum(config, from, to, ["date", dim])).map((g) => ({
          date: g.dimensions.date ?? from,
          dimensionValue: g.dimensions[dim] || "(none)",
          value: g.sum.visits,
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
    }
  },
};
