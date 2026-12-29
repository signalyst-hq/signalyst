import { describe, expect, it } from "vitest";
import {
  channelOf,
  cohortsAt,
  dailySubscriptionMetrics,
  fromMinor,
  monthlyAmount,
  mrrByPlan,
  type SubLike,
  saasDaily,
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

describe("SaaS metrics", () => {
  const sub = (o: Partial<SubLike>): SubLike => ({
    currency: "usd",
    status: "active",
    startDate: ts("2026-10-01"),
    endedAt: null,
    trialStart: null,
    trialEnd: null,
    monthly: 2900,
    plan: "Starter",
    ...o,
  });
  const subs = [
    sub({}),
    sub({
      startDate: ts("2026-11-05"),
      trialStart: ts("2026-11-05"),
      trialEnd: ts("2026-11-19"),
      monthly: 4900,
      plan: "Pro",
    }),
    sub({ startDate: ts("2026-11-02"), endedAt: ts("2026-11-20"), status: "canceled" }),
    sub({
      startDate: ts("2026-11-10"),
      trialStart: ts("2026-11-10"),
      trialEnd: ts("2026-11-24"),
      endedAt: ts("2026-11-24"),
      status: "canceled",
    }),
  ];

  it("new MRR counts from the end of a trial, churn from the end date", () => {
    const days = saasDaily(subs, "2026-11-01", "2026-11-30", "usd");
    const on = (d: string) => days.find((x) => x.date === d);
    expect(on("2026-11-19")).toEqual({
      date: "2026-11-19",
      mrrNew: 49,
      mrrChurned: 0,
      trialsConverted: 1,
    });
    expect(on("2026-11-02")?.mrrNew).toBe(29);
    expect(on("2026-11-20")?.mrrChurned).toBe(29);
    // A trial that ended without paying is neither new MRR nor churn.
    expect(on("2026-11-24")).toEqual({
      date: "2026-11-24",
      mrrNew: 0,
      mrrChurned: 0,
      trialsConverted: 0,
    });
  });

  it("MRR by plan and cohorts", () => {
    expect(mrrByPlan(subs, "2026-11-30", "usd")).toEqual({ Starter: 29, Pro: 49 });
    expect(cohortsAt(subs, "2026-11-30")).toEqual({
      "2026-10": { started: 1, active: 1 },
      "2026-11": { started: 2, active: 1 },
    });
  });
});
