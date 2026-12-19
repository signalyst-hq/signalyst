export const RANGES = [
  { id: "7d", label: "Last 7 days", short: "7D", days: 7 },
  { id: "28d", label: "Last 28 days", short: "28D", days: 28 },
  { id: "90d", label: "Last 90 days", short: "90D", days: 90 },
  { id: "12m", label: "Last 12 months", short: "12M", days: 365 },
] as const;
export type RangeId = (typeof RANGES)[number]["id"];
export const DEFAULT_RANGE: RangeId = "28d";

export function parseRange(v?: string | null) {
  return RANGES.find((r) => r.id === v) ?? RANGES.find((r) => r.id === DEFAULT_RANGE)!;
}

export interface Search {
  range?: string;
  compare?: string;
  m?: string;
}

/** Previous-period line on charts: off unless ?compare=1. */
export function compareOn(v?: string | null) {
  return v === "1";
}
