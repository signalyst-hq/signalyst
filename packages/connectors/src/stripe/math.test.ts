import { describe, expect, it } from "vitest";
import {
  channelOf,
  dailySubscriptionMetrics,
  fromMinor,
  monthlyAmount,
  type SubLike,
  UNATTRIBUTED,
} from "./math";

const ts = (d: string) => Date.parse(`${d}T12:00:00Z`) / 1000;

describe("stripe math", () => {
  it("normalises intervals to monthly", () => {
    expect(
      monthlyAmount({ unitAmount: 1200, quantity: 1, interval: "year", intervalCount: 1 }),
    ).toBe(100);
    expect(
      monthlyAmount({ unitAmount: 1000, quantity: 2, interval: "month", intervalCount: 1 }),
    ).toBe(2000);
    expect(
      monthlyAmount({ unitAmount: null, quantity: 1, interval: "month", intervalCount: 1 }),
    ).toBe(0);
  });

  it("handles zero-decimal currencies", () => {
    expect(fromMinor(500, "usd")).toBe(5);
    expect(fromMinor(500, "JPY")).toBe(500);
  });

  it("builds daily MRR, new, churned and trials", () => {
    const subs: SubLike[] = [
      {
        currency: "usd",
        status: "active",
        startDate: ts("2026-01-02"),
        endedAt: null,
        trialStart: null,
        trialEnd: null,
        monthly: 2000,
      },
      {
        currency: "usd",
        status: "canceled",
        startDate: ts("2026-01-01"),
        endedAt: ts("2026-01-03"),
        trialStart: null,
        trialEnd: null,
        monthly: 1000,
      },
      {
        currency: "usd",
        status: "active",
        startDate: ts("2026-01-02"),
        endedAt: null,
        trialStart: ts("2026-01-02"),
        trialEnd: ts("2026-01-05"),
        monthly: 5000,
      },
      {
        currency: "eur",
        status: "active",
        startDate: ts("2026-01-01"),
        endedAt: null,
        trialStart: null,
        trialEnd: null,
        monthly: 9900,
      },
    ];
    const days = dailySubscriptionMetrics(subs, "2026-01-01", "2026-01-05", "USD");
    expect(days.map((d) => d.mrr)).toEqual([10, 30, 20, 20, 70]);
    expect(days.map((d) => d.newSubs)).toEqual([2, 2, 0, 0, 0]);
    expect(days.map((d) => d.churnedSubs)).toEqual([0, 0, 1, 0, 0]);
    expect(days.map((d) => d.trialsStarted)).toEqual([0, 1, 0, 0, 0]);
    expect(days[4]?.activeSubs).toBe(3);
  });
});

describe("channelOf", () => {
  it("groups UTM metadata like GA4 and never guesses", () => {
    expect(channelOf({ utm_source: "google", utm_medium: "cpc", utm_campaign: "Brand" })).toEqual({
      channel: "Paid Search",
      campaign: "brand",
    });
    expect(channelOf({ utm_source: "google", utm_medium: "organic" }).channel).toBe(
      "Organic Search",
    );
    expect(channelOf({ referrer: "https://www.reddit.com/r/macapps" }).channel).toBe(
      "Organic Social",
    );
    expect(channelOf({ utm_source: "chatgpt.com" }).channel).toBe("AI assistants");
    expect(channelOf({ utm_source: "newsletter", utm_medium: "email" }).channel).toBe("Email");
    expect(channelOf({ utm_source: "linkedin", utm_medium: "paid_social" }).channel).toBe(
      "Paid Social",
    );
    expect(channelOf({ ref: "producthunt.com" }).channel).toBe("Referral");
    expect(channelOf({ utm_source: "(direct)" }).channel).toBe("Direct");
    expect(channelOf({}).channel).toBe(UNATTRIBUTED);
    expect(channelOf(null).channel).toBe(UNATTRIBUTED);
  });
});
