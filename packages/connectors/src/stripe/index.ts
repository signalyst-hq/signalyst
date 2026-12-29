import { addDays } from "@signalyst/shared";
import Stripe from "stripe";
import { z } from "zod";
import type { Connector, SyncRow } from "../types";
import {
  channelOf,
  dailySubscriptionMetrics,
  fromMinor,
  monthlyAmount,
  type PriceLike,
  type SubLike,
  unixToIso,
} from "./math";

const configSchema = z.object({
  apiKey: z
    .string()
    .trim()
    .regex(/^(rk|sk)_(live|test)_[A-Za-z0-9]+$/, "Paste a Stripe key that starts with rk_ or sk_"),
});
type StripeConfig = z.infer<typeof configSchema>;

function client(config: StripeConfig): Stripe {
  return new Stripe(config.apiKey, {
    httpClient: Stripe.createFetchHttpClient(), // works on Node and Workers
    maxNetworkRetries: 2,
    appInfo: { name: "Signalyst", url: "https://signalyst.dev" },
  });
}

function startOf(date: string): number {
  return Date.parse(`${date}T00:00:00Z`) / 1000;
}

function toSubLike(s: Stripe.Subscription): SubLike {
  let monthly = 0;
  for (const item of s.items.data) {
    const rec = item.price.recurring;
    if (!rec) continue;
    monthly += monthlyAmount({
      unitAmount: item.price.unit_amount,
      quantity: item.quantity ?? 1,
      interval: rec.interval as PriceLike["interval"],
      intervalCount: rec.interval_count,
    });
  }
  return {
    currency: s.currency,
    status: s.status,
    startDate: s.start_date,
    endedAt: s.ended_at,
    trialStart: s.trial_start,
    trialEnd: s.trial_end,
    monthly,
  };
}

export const stripeConnector: Connector<StripeConfig> = {
  id: "stripe",
  name: "Stripe",
  description: "MRR, subscriptions, revenue, refunds and failed payments.",
  fields: [
    {
      key: "apiKey",
      label: "Restricted API key",
      type: "password",
      placeholder: "rk_live_…",
      help: "Read-only. Signalyst never writes to Stripe.",
    },
  ],
  configSchema,
  setup: [
    "In Stripe, open Developers → API keys → Create restricted key.",
    "Name it “Signalyst”. Set Read on: Balance, Charges, Subscriptions (everything else: None).",
    "Create the key and paste it here. Use a test-mode key (rk_test_…) to try it first.",
  ],
  docsUrl: "https://docs.stripe.com/keys/restricted-api-keys",
  maxBackfillDays: 730,
  metrics: [
    "revenue.mrr",
    "revenue.active_subs",
    "revenue.new_subs",
    "revenue.churned_subs",
    "revenue.trials_started",
    "revenue.amount",
    "revenue.refunds",
    "revenue.failed_payments",
  ],

  async test(config) {
    try {
      const stripe = client(config);
      const balance = await stripe.balance.retrieve();
      await stripe.subscriptions.list({ limit: 1, status: "all" });
      let account: string | undefined;
      let currency = balance.available[0]?.currency;
      try {
        const acct = await stripe.accounts.retrieveCurrent();
        account = acct.settings?.dashboard?.display_name ?? acct.business_profile?.name ?? acct.id;
        currency = acct.default_currency ?? currency;
      } catch {
        // Restricted keys often cannot read the account; that is fine.
      }
      const mode = config.apiKey.includes("_test_") ? " (test mode)" : "";
      return {
        ok: true,
        account: `${account ?? "Stripe account"}${mode}`,
        currency: currency?.toUpperCase(),
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return { ok: false, error: message };
    }
  },

  async *sync(config, range, ctx): AsyncIterable<SyncRow> {
    const stripe = client(config);
    const gte = startOf(range.from);
    const lt = startOf(addDays(range.to, 1));

    // Subscriptions: rebuild daily MRR / counts from the full list.
    const subs: SubLike[] = [];
    for await (const s of stripe.subscriptions.list({ status: "all", limit: 100 })) {
      subs.push(toSubLike(s));
    }
    for (const d of dailySubscriptionMetrics(subs, range.from, range.to, ctx.currency)) {
      yield { type: "metric", metric: "revenue.mrr", date: d.date, value: d.mrr };
      yield { type: "metric", metric: "revenue.active_subs", date: d.date, value: d.activeSubs };
      yield { type: "metric", metric: "revenue.new_subs", date: d.date, value: d.newSubs };
      yield { type: "metric", metric: "revenue.churned_subs", date: d.date, value: d.churnedSubs };
      yield {
        type: "metric",
        metric: "revenue.trials_started",
        date: d.date,
        value: d.trialsStarted,
      };
    }

    // Revenue and refunds from balance transactions (settlement currency).
    const revenue = new Map<string, number>();
    const refunds = new Map<string, number>();
    for await (const tx of stripe.balanceTransactions.list({ created: { gte, lt }, limit: 100 })) {
      const date = unixToIso(tx.created);
      const amount = fromMinor(Math.abs(tx.amount), tx.currency);
      if (tx.type === "charge" || tx.type === "payment") {
        revenue.set(date, (revenue.get(date) ?? 0) + amount);
      } else if (tx.type === "refund" || tx.type === "payment_refund") {
        refunds.set(date, (refunds.get(date) ?? 0) + amount);
      }
    }

    // Failed payments, and paid charges by first-touch channel (from UTM metadata
    // on the payment or the customer; none means "Unattributed").
    const failed = new Map<string, number>();
    const byChannel = new Map<string, number>(); // `${date}|${channel}` → amount
    const byCampaign = new Map<string, number>();
    const firstPaid = new Map<string, { date: string; channel: string }>();
    for await (const ch of stripe.charges.list({
      created: { gte, lt },
      limit: 100,
      expand: ["data.customer"],
    })) {
      const date = unixToIso(ch.created);
      if (ch.status === "failed") {
        failed.set(date, (failed.get(date) ?? 0) + 1);
        continue;
      }
      if (ch.status !== "succeeded" || !ch.paid) continue;
      const customer =
        ch.customer &&
        typeof ch.customer === "object" &&
        !("deleted" in ch.customer && ch.customer.deleted)
          ? (ch.customer as Stripe.Customer)
          : null;
      const { channel, campaign } = channelOf({ ...(customer?.metadata ?? {}), ...ch.metadata });
      const net = fromMinor(ch.amount - (ch.amount_refunded ?? 0), ch.currency);
      byChannel.set(`${date}|${channel}`, (byChannel.get(`${date}|${channel}`) ?? 0) + net);
      if (campaign)
        byCampaign.set(`${date}|${campaign}`, (byCampaign.get(`${date}|${campaign}`) ?? 0) + net);
      const who = customer?.id ?? ch.billing_details?.email ?? ch.id;
      const seen = firstPaid.get(who);
      if (!seen || date < seen.date) firstPaid.set(who, { date, channel });
    }
    const round = (n: number) => Math.round(n * 100) / 100;
    for (const [k, value] of byChannel) {
      const [date, channel] = k.split("|") as [string, string];
      yield {
        type: "breakdown",
        metric: "revenue.amount",
        date,
        dimensionType: "channel",
        dimensionValue: channel,
        value: round(value),
      };
    }
    for (const [k, value] of byCampaign) {
      const [date, campaign] = k.split("|") as [string, string];
      yield {
        type: "breakdown",
        metric: "revenue.amount",
        date,
        dimensionType: "campaign",
        dimensionValue: campaign,
        value: round(value),
      };
    }
    const customers = new Map<string, number>();
    for (const { date, channel } of firstPaid.values())
      customers.set(`${date}|${channel}`, (customers.get(`${date}|${channel}`) ?? 0) + 1);
    for (const [k, value] of customers) {
      const [date, channel] = k.split("|") as [string, string];
      yield {
        type: "breakdown",
        metric: "revenue.paying_customers",
        date,
        dimensionType: "channel",
        dimensionValue: channel,
        value,
      };
    }

    for (let date = range.from; date <= range.to; date = addDays(date, 1)) {
      yield {
        type: "metric",
        metric: "revenue.amount",
        date,
        value: Math.round((revenue.get(date) ?? 0) * 100) / 100,
      };
      yield {
        type: "metric",
        metric: "revenue.refunds",
        date,
        value: Math.round((refunds.get(date) ?? 0) * 100) / 100,
      };
      yield {
        type: "metric",
        metric: "revenue.failed_payments",
        date,
        value: failed.get(date) ?? 0,
      };
    }
  },
};
