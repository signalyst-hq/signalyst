import { METRICS } from "@signalyst/shared";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { notFound } from "next/navigation";
import { fmtKpi, kpiSnapshot } from "@/lib/kpi";
import { sharedProject } from "@/lib/share";

export const metadata = { robots: { index: false } };

/** Read-only dashboard link: a project's KPI snapshot, nothing else. */
export default async function SharedDashboard({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ period?: string }>;
}) {
  const p = await sharedProject((await params).token);
  if (!p) notFound();
  const kind = (await searchParams).period === "month" ? "month" : "week";
  const s = await kpiSnapshot(p, kind);
  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{p.name}</h1>
        <p className="text-sm text-text-2">
          Read-only dashboard · {kind === "month" ? "last 30 days" : "last 7 days"} vs the period
          before · {s.per.from} to {s.per.to}
        </p>
      </div>
      <div className="flex gap-1.5 text-sm">
        <a
          href="?"
          className={`rounded-full border px-3 py-1 ${kind === "week" ? "border-brand bg-brand/10" : "border-border"}`}
        >
          Last 7 days
        </a>
        <a
          href="?period=month"
          className={`rounded-full border px-3 py-1 ${kind === "month" ? "border-brand bg-brand/10" : "border-border"}`}
        >
          Last 30 days
        </a>
      </div>
      <section className="card overflow-hidden">
        <table className="w-full text-sm">
          <tbody>
            {s.rows.map((r) => {
              const up = (r.k.change ?? 0) > 0;
              const flat = r.k.change === null || r.k.change === 0;
              const good = flat ? null : (METRICS[r.metric].better === "up") === up;
              const Icon = flat ? Minus : up ? ArrowUpRight : ArrowDownRight;
              return (
                <tr key={r.metric} className="border-t border-border first:border-0">
                  <td className="px-5 py-3">{r.label}</td>
                  <td className="num px-3 py-3 text-right font-semibold">
                    {fmtKpi(r.k.current, r.metric, s.currency)}
                  </td>
                  <td
                    className={`num px-5 py-3 text-right ${good === null ? "text-text-2" : good ? "text-good" : "text-bad"}`}
                  >
                    <span className="inline-flex items-center gap-1">
                      <Icon size={14} />
                      {r.k.change === null ? "new" : `${Math.abs(r.k.change).toFixed(0)}%`}
                    </span>
                  </td>
                </tr>
              );
            })}
            {!s.rows.length && (
              <tr>
                <td className="px-5 py-8 text-center text-text-2">No numbers yet.</td>
              </tr>
            )}
          </tbody>
        </table>
      </section>
      {s.channels.length > 0 && (
        <section className="card p-5">
          <h2 className="text-sm font-semibold">Top channels</h2>
          <ul className="mt-2 flex flex-col gap-1 text-sm">
            {s.channels.map((c) => (
              <li key={c.label} className="flex justify-between">
                <span>{c.label}</span>
                <span className="num">{c.value}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
