import { breakdownTotals, metricSeries } from "@signalyst/db";
import { addDays } from "@signalyst/shared";
import { Card } from "@/components/ui";
import type { Period } from "@/lib/data";
import { db } from "@/lib/server";

/**
 * Subscription metrics from Stripe for the selected range: MRR movements, churn
 * rate, ARPU, LTV, trial-to-paid, MRR per plan and cohorts by start month.
 */
export async function SaasMetrics({
  projectId,
  p,
  currency,
}: {
  projectId: string;
  p: Period;
  currency: string;
}) {
  const sum = async (metric: string) =>
    (await metricSeries(db(), projectId, metric, p.from, p.to, "stripe")).reduce(
      (s, x) => s + x.value,
      0,
    );
  const at = async (metric: string, date: string) =>
    (await metricSeries(db(), projectId, metric, addDays(date, -3), date, "stripe")).at(-1)
      ?.value ?? null;
  const [
    mrrNow,
    mrrStart,
    subsStart,
    newMrr,
    exp,
    con,
    churnMrr,
    churnedSubs,
    trials,
    converted,
    plans,
    cohortRows,
    startedRows,
  ] = await Promise.all([
    at("revenue.mrr", p.to),
    at("revenue.mrr", p.from),
    at("revenue.active_subs", p.from),
    sum("revenue.mrr_new"),
    sum("revenue.mrr_expansion"),
    sum("revenue.mrr_contraction"),
    sum("revenue.mrr_churned"),
    sum("revenue.churned_subs"),
    sum("revenue.trials_started"),
    sum("revenue.trials_converted"),
    breakdownTotals(db(), {
      projectId,
      source: "stripe",
      metric: "revenue.mrr",
      dimensionType: "plan",
      from: p.to,
      to: p.to,
      limit: 20,
    }),
    breakdownTotals(db(), {
      projectId,
      source: "stripe",
      metric: "revenue.active_subs",
      dimensionType: "cohort",
      from: p.to,
      to: p.to,
      limit: 24,
    }),
    breakdownTotals(db(), {
      projectId,
      source: "stripe",
      metric: "revenue.new_subs",
      dimensionType: "cohort",
      from: p.to,
      to: p.to,
      limit: 24,
    }),
  ]);
  if (mrrNow == null) return null;
  const subsNow = await at("revenue.active_subs", p.to);
  const months = p.days / 30;
  const churnRate = subsStart ? churnedSubs / subsStart / Math.max(months, 1 / 30) : null; // monthly
  const arpu = subsNow ? mrrNow / subsNow : null;
  const ltv = arpu != null && churnRate ? arpu / churnRate : null;
  const money = (v: number | null) =>
    v == null
      ? "—"
      : new Intl.NumberFormat("en", {
          style: "currency",
          currency,
          maximumFractionDigits: 0,
        }).format(v);
  const tile = (label: string, value: string, note?: string) => (
    <div className="rounded-lg border border-border px-3 py-2.5">
      <div className="text-xs text-text-2">{label}</div>
      <div className="num text-lg font-semibold">{value}</div>
      {note && <div className="text-xs text-text-2">{note}</div>}
    </div>
  );
  const cohorts = startedRows
    .map((s) => ({
      month: s.label,
      started: s.value,
      active: cohortRows.find((c) => c.label === s.label)?.value ?? 0,
    }))
    .sort((a, b) => b.month.localeCompare(a.month));
  return (
    <Card title="Subscription metrics" subtitle="From Stripe subscriptions, for the selected range">
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        {tile("MRR", money(mrrNow), mrrStart != null ? `from ${money(mrrStart)}` : undefined)}
        {tile("New MRR", money(newMrr))}
        {tile("Expansion MRR", money(exp), "plan and seat changes, last 30 days")}
        {tile("Contraction MRR", money(con))}
        {tile("Churned MRR", money(churnMrr))}
        {tile(
          "Churn rate",
          churnRate == null ? "—" : `${(churnRate * 100).toFixed(1)}% / mo`,
          `${churnedSubs} cancelled`,
        )}
        {tile("ARPU", money(arpu), "MRR per paying subscription")}
        {tile("LTV", money(ltv), "ARPU ÷ monthly churn")}
        {tile(
          "Trial → paid",
          trials ? `${Math.round((converted / trials) * 100)}%` : "—",
          `${converted} of ${trials} trials`,
        )}
      </div>
      <div className="mt-4 grid gap-5 md:grid-cols-2">
        <div>
          <h3 className="text-xs font-medium text-text-2">MRR by plan</h3>
          <ul className="mt-1 flex flex-col gap-1 text-sm">
            {plans.map((x) => (
              <li key={x.label} className="flex justify-between">
                <span>{x.label}</span>
                <span className="num">{money(x.value)}</span>
              </li>
            ))}
            {!plans.length && <li className="text-text-2">No plans yet.</li>}
          </ul>
        </div>
        <div>
          <h3 className="text-xs font-medium text-text-2">
            Cohorts by first paid month (still paying)
          </h3>
          <table className="mt-1 w-full text-sm">
            <tbody>
              {cohorts.map((c) => (
                <tr key={c.month} className="border-t border-border">
                  <td className="py-1">{c.month}</td>
                  <td className="num py-1 text-right text-text-2">{c.started} started</td>
                  <td className="num py-1 text-right">{c.active} active</td>
                  <td className="num py-1 text-right">
                    {c.started ? Math.round((c.active / c.started) * 100) : 0}%
                  </td>
                </tr>
              ))}
              {!cohorts.length && (
                <tr>
                  <td className="py-1 text-text-2">No cohorts yet.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      <p className="mt-3 text-xs text-text-2">
        Rebuilt from current subscription items, so past plan changes show only through the last 30
        days of Stripe events; discounts aren't counted.
      </p>
    </Card>
  );
}
