import { addDays, type IsoDate, toIsoDate } from "@signalyst/shared";

/** Currencies Stripe sends in whole units (no cents). */
const ZERO_DECIMAL = new Set([
  "bif",
  "clp",
  "djf",
  "gnf",
  "jpy",
  "kmf",
  "krw",
  "mga",
  "pyg",
  "rwf",
  "ugx",
  "vnd",
  "vuv",
  "xaf",
  "xof",
  "xpf",
]);

export function fromMinor(amount: number, currency: string): number {
  return ZERO_DECIMAL.has(currency.toLowerCase()) ? amount : amount / 100;
}

export interface PriceLike {
  unitAmount: number | null;
  quantity: number;
  interval: "day" | "week" | "month" | "year";
  intervalCount: number;
}

/** Normalise one recurring price to a monthly amount (minor units). */
export function monthlyAmount(p: PriceLike): number {
  if (p.unitAmount == null) return 0; // tiered / metered: not counted in v1
  const perInterval = p.unitAmount * p.quantity;
  const months =
    p.interval === "month"
      ? p.intervalCount
      : p.interval === "year"
        ? p.intervalCount * 12
        : p.interval === "week"
          ? (p.intervalCount * 7 * 12) / 365
          : (p.intervalCount * 12) / 365;
  return perInterval / months;
}

export interface SubLike {
  currency: string;
  status: string;
  /** Unix seconds. */
  startDate: number;
  endedAt: number | null;
  trialStart: number | null;
  trialEnd: number | null;
  /** Monthly amount in minor units, from current items. */
  monthly: number;
}

const DAY = 86_400;

function dayEnd(date: IsoDate): number {
  return Date.parse(`${date}T00:00:00Z`) / 1000 + DAY;
}

export function unixToIso(seconds: number): IsoDate {
  return toIsoDate(new Date(seconds * 1000));
}

/** Paying at the end of `date`: started, not ended, not in trial. */
export function isPayingAt(sub: SubLike, date: IsoDate): boolean {
  if (sub.status === "incomplete" || sub.status === "incomplete_expired") return false;
  const end = dayEnd(date);
  if (sub.startDate >= end) return false;
  if (sub.endedAt != null && sub.endedAt < end) return false;
  if (sub.trialEnd != null && sub.trialEnd >= end) return false;
  return true;
}

export interface DailySubMetrics {
  date: IsoDate;
  mrr: number;
  activeSubs: number;
  newSubs: number;
  churnedSubs: number;
  trialsStarted: number;
}

/**
 * Rebuild daily subscription metrics from the subscription list.
 * Approximation: uses each subscription's current items and ignores discounts,
 * so past plan changes are not reflected. MRR counts only subs in `currency`.
 */
export function dailySubscriptionMetrics(
  subs: SubLike[],
  from: IsoDate,
  to: IsoDate,
  currency: string,
): DailySubMetrics[] {
  const cur = currency.toLowerCase();
  const out: DailySubMetrics[] = [];
  for (let date = from; date <= to; date = addDays(date, 1)) {
    let mrr = 0;
    let activeSubs = 0;
    let newSubs = 0;
    let churnedSubs = 0;
    let trialsStarted = 0;
    for (const s of subs) {
      if (s.status === "incomplete_expired") continue;
      if (isPayingAt(s, date)) {
        activeSubs++;
        if (s.currency.toLowerCase() === cur) mrr += s.monthly;
      }
      if (unixToIso(s.startDate) === date) newSubs++;
      if (s.endedAt != null && unixToIso(s.endedAt) === date) churnedSubs++;
      if (s.trialStart != null && unixToIso(s.trialStart) === date) trialsStarted++;
    }
    out.push({
      date,
      mrr: Math.round(fromMinor(mrr, cur) * 100) / 100,
      activeSubs,
      newSubs,
      churnedSubs,
      trialsStarted,
    });
  }
  return out;
}
