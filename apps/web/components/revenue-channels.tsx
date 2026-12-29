import { breakdownTotals } from "@signalyst/db";
import { Card } from "@/components/ui";
import type { Period } from "@/lib/data";
import { db } from "@/lib/server";

const UNATTRIBUTED = "Unattributed";

/**
 * Revenue, paying customers and conversion by first-touch channel. Channels come
 * from UTM metadata on Stripe customers or payments; visits from GA4's channels.
 * Customers without that metadata are shown as Unattributed, not spread around.
 */
export async function RevenueByChannel({
  projectId,
  p,
  currency,
}: {
  projectId: string;
  p: Period;
  currency: string;
}) {
  const q = (source: string, metric: string, dimensionType: string) =>
    breakdownTotals(db(), {
      projectId,
      source,
      metric,
      dimensionType,
      from: p.from,
      to: p.to,
      limit: 50,
    });
  const [rev, cust, visits, campaigns] = await Promise.all([
    q("stripe", "revenue.amount", "channel"),
    q("stripe", "revenue.paying_customers", "channel"),
    q("ga4", "traffic.visits", "channel"),
    q("stripe", "revenue.amount", "campaign"),
  ]);
  if (!rev.length && !cust.length) return null;
  const fmt = new Intl.NumberFormat("en", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  });
  const names = [...new Set([...rev, ...cust].map((r) => r.label))];
  const rows = names
    .map((channel) => {
      const revenue = rev.find((r) => r.label === channel)?.value ?? 0;
      const customers = cust.find((r) => r.label === channel)?.value ?? 0;
      const v = visits.find((r) => r.label.toLowerCase() === channel.toLowerCase())?.value ?? null;
      // More customers than visits means the two sources don't line up: show nothing.
      const conv = v && customers <= v ? customers / v : null;
      return { channel, revenue, customers, visits: v, conv };
    })
    .sort(
      (a, b) =>
        Number(a.channel === UNATTRIBUTED) - Number(b.channel === UNATTRIBUTED) ||
        b.revenue - a.revenue,
    );
  const total = rows.reduce((s, r) => s + r.revenue, 0) || 1;
  const un = rows.find((r) => r.channel === UNATTRIBUTED);
  return (
    <Card title="Revenue by channel" subtitle="First touch, from UTM data saved in Stripe">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-xs text-text-2">
            <th className="pb-2 font-medium">Channel</th>
            <th className="pb-2 text-right font-medium">Revenue</th>
            <th className="pb-2 text-right font-medium">Share</th>
            <th className="pb-2 text-right font-medium">Paying customers</th>
            <th className="pb-2 text-right font-medium">Visits (GA4)</th>
            <th className="pb-2 text-right font-medium">Visit → paid</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr
              key={r.channel}
              className={`border-t border-border ${r.channel === UNATTRIBUTED ? "text-text-2" : ""}`}
            >
              <td className="py-2">{r.channel}</td>
              <td className="num py-2 text-right">{fmt.format(r.revenue)}</td>
              <td className="num py-2 text-right">{Math.round((r.revenue / total) * 100)}%</td>
              <td className="num py-2 text-right">{r.customers}</td>
              <td className="num py-2 text-right">{r.visits ?? "—"}</td>
              <td className="num py-2 text-right">
                {r.conv === null ? "—" : `${(r.conv * 100).toFixed(r.conv < 0.01 ? 2 : 1)}%`}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {un && (
        <p className="mt-3 text-xs text-text-2">
          {Math.round((un.revenue / total) * 100)}% of revenue is unattributed: those payments have
          no utm_source, utm_medium or referrer in Stripe metadata. Save the visitor's first-touch
          UTMs on the Stripe customer at checkout to attribute them.
        </p>
      )}
      {campaigns.length > 0 && (
        <div className="mt-4">
          <h3 className="text-xs font-medium text-text-2">Top campaigns</h3>
          <ul className="mt-1 flex flex-wrap gap-1.5 text-xs">
            {campaigns.slice(0, 10).map((c) => (
              <li key={c.label} className="rounded-full border border-border px-2 py-0.5">
                {c.label} · {fmt.format(c.value)}
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}
