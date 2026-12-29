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

/**
 * First-touch channel for a paying customer, from UTM-style metadata your app
 * saved on the Stripe customer or payment (utm_source, utm_medium, utm_campaign,
 * referrer, ref, source). Grouped the way GA4 groups visits, so revenue lines up
 * with traffic. No metadata means "Unattributed": never a guess.
 */
export const UNATTRIBUTED = "Unattributed";

const AI = /(chatgpt|openai|perplexity|gemini|bard|copilot|claude\.ai|you\.com|phind)/;
const SEARCH = /(^|\.)(google|bing|duckduckgo|yahoo|ecosia|baidu|yandex|brave)(\.|$)/;
const SOCIAL =
  /(^|\.)(twitter|x|t\.co|linkedin|lnkd|facebook|fb|instagram|reddit|youtube|tiktok|threads|bsky|mastodon|pinterest)(\.|$)/;

export function channelOf(meta: Record<string, string | null | undefined> | null | undefined): {
  channel: string;
  campaign: string | null;
} {
  const get = (...keys: string[]) =>
    keys.map((k) => meta?.[k]?.toString().trim().toLowerCase()).find((v) => v) ?? "";
  const rawSource = get("utm_source", "first_touch_source", "source", "ref");
  const referrer = get("referrer", "first_touch_referrer", "referer");
  let source = rawSource;
  if (!source && referrer) {
    try {
      source = new URL(referrer.startsWith("http") ? referrer : `https://${referrer}`).hostname;
    } catch {
      source = referrer;
    }
  }
  source = source.replace(/^www\./, "");
  const medium = get("utm_medium", "first_touch_medium", "medium");
  const campaign = get("utm_campaign", "first_touch_campaign", "campaign") || null;
  if (!source && !medium) return { channel: UNATTRIBUTED, campaign };
  let channel: string;
  if (/^(direct|\(direct\)|none)$/.test(source)) channel = "Direct";
  else if (AI.test(source)) channel = "AI assistants";
  else if (/(cpc|ppc|paid|ads?|display|retarget)/.test(medium))
    channel = SEARCH.test(source)
      ? "Paid Search"
      : SOCIAL.test(source)
        ? "Paid Social"
        : "Paid other";
  else if (/(e-?mail|newsletter)/.test(medium) || /newsletter|mailchimp|substack/.test(source))
    channel = "Email";
  else if (/affiliate|partner/.test(medium)) channel = "Affiliates";
  else if (SEARCH.test(source) || medium === "organic") channel = "Organic Search";
  else if (SOCIAL.test(source) || /social/.test(medium)) channel = "Organic Social";
  else channel = "Referral";
  return { channel, campaign };
}
