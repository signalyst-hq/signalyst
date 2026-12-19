import type { MetricInfo } from "@signalyst/shared";

export function formatNumber(n: number, compact = false) {
  return new Intl.NumberFormat("en-US", {
    notation: compact && Math.abs(n) >= 10000 ? "compact" : "standard",
    maximumFractionDigits: compact && Math.abs(n) >= 10000 ? 1 : 0,
  }).format(n);
}

export function formatMoney(n: number, currency: string, compact = false) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    notation: compact && Math.abs(n) >= 10000 ? "compact" : "standard",
    maximumFractionDigits: compact && Math.abs(n) >= 10000 ? 1 : Math.abs(n) >= 1000 ? 0 : 2,
  }).format(n);
}

export function formatMetric(
  value: number,
  unit: MetricInfo["unit"],
  currency: string,
  compact = false,
) {
  if (unit === "money") return formatMoney(value, currency, compact);
  if (unit === "percent") return `${value.toFixed(1)}%`;
  if (unit === "position") return value.toFixed(1);
  return formatNumber(Math.round(value), compact);
}

export function shortDate(d: string) {
  return new Date(`${d.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function ago(iso: string | null) {
  if (!iso) return "never";
  const mins = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 48) return `${hours} h ago`;
  return `${Math.round(hours / 24)} days ago`;
}
