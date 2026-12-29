/**
 * Standard metric keys. Every connector maps its own fields onto these, so the
 * insight engine never needs to know which tool a number came from.
 */
export const METRICS = {
  "traffic.visits": { label: "Visits", unit: "count", better: "up", kind: "flow" },
  "traffic.users": { label: "Visitors", unit: "count", better: "up", kind: "flow" },
  "traffic.pageviews": { label: "Page views", unit: "count", better: "up", kind: "flow" },
  "search.clicks": { label: "Search clicks", unit: "count", better: "up", kind: "flow" },
  "search.impressions": { label: "Search impressions", unit: "count", better: "up", kind: "flow" },
  "search.position": { label: "Average position", unit: "position", better: "down", kind: "level" },
  "product.active_users": { label: "Active users", unit: "count", better: "up", kind: "flow" },
  "product.signups": { label: "Signups", unit: "count", better: "up", kind: "flow" },
  "product.activations": { label: "Activations", unit: "count", better: "up", kind: "flow" },
  "product.events": { label: "Product events", unit: "count", better: "up", kind: "flow" },
  "revenue.mrr": { label: "MRR", unit: "money", better: "up", kind: "level" },
  "revenue.active_subs": {
    label: "Active subscriptions",
    unit: "count",
    better: "up",
    kind: "level",
  },
  "revenue.new_subs": { label: "New subscriptions", unit: "count", better: "up", kind: "flow" },
  "revenue.churned_subs": {
    label: "Cancelled subscriptions",
    unit: "count",
    better: "down",
    kind: "flow",
  },
  "revenue.trials_started": { label: "Trials started", unit: "count", better: "up", kind: "flow" },
  "revenue.trials_converted": {
    label: "Trials converted",
    unit: "count",
    better: "up",
    kind: "flow",
  },
  "revenue.mrr_new": { label: "New MRR", unit: "money", better: "up", kind: "flow" },
  "revenue.mrr_expansion": { label: "Expansion MRR", unit: "money", better: "up", kind: "flow" },
  "revenue.mrr_contraction": {
    label: "Contraction MRR",
    unit: "money",
    better: "down",
    kind: "flow",
  },
  "revenue.mrr_churned": { label: "Churned MRR", unit: "money", better: "down", kind: "flow" },
  "revenue.amount": { label: "Revenue", unit: "money", better: "up", kind: "flow" },
  "revenue.paying_customers": {
    label: "Paying customers",
    unit: "count",
    better: "up",
    kind: "flow",
  },
  "revenue.refunds": { label: "Refunds", unit: "money", better: "down", kind: "flow" },
  "revenue.failed_payments": {
    label: "Failed payments",
    unit: "count",
    better: "down",
    kind: "flow",
  },
  "quality.errors": { label: "Errors", unit: "count", better: "down", kind: "flow" },
  "quality.new_issues": { label: "New issues", unit: "count", better: "down", kind: "flow" },
  "quality.crash_free": {
    label: "Crash-free sessions",
    unit: "percent",
    better: "up",
    kind: "level",
  },
  "signals.mentions": { label: "Mentions", unit: "count", better: "up", kind: "flow" },
} as const satisfies Record<string, MetricInfo>;

export type MetricKey = keyof typeof METRICS;

export interface MetricInfo {
  label: string;
  unit: "count" | "money" | "percent" | "position";
  better: "up" | "down";
  /** flow = add up over a period (visits); level = take the latest value (MRR). */
  kind: "flow" | "level";
}

export function isMetricKey(value: string): value is MetricKey {
  return value in METRICS;
}

/** Calendar date as YYYY-MM-DD (UTC). Daily metrics are keyed by this. */
export type IsoDate = string;

export function toIsoDate(d: Date): IsoDate {
  return d.toISOString().slice(0, 10);
}

export function addDays(date: IsoDate, days: number): IsoDate {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return toIsoDate(d);
}

/** Inclusive list of dates from `from` to `to`. */
export function eachDay(from: IsoDate, to: IsoDate): IsoDate[] {
  const out: IsoDate[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

export function todayIso(): IsoDate {
  return toIsoDate(new Date());
}
