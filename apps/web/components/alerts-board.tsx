import { METRICS } from "@signalyst/shared";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { GoalsForm, SlackAlertsButton } from "@/components/alerts-forms";
import { type Alert, AREA_LABEL, buildAlerts, goals } from "@/lib/alerts";
import { metricSources } from "@/lib/data";
import { slackWebhook } from "@/lib/decisions";

type P = { id: string; workspaceId: string; name: string; url: string | null; currency: string };

/** Alerts → drops and spikes (search visibility first), likely causes, goals. */
export async function AlertsBoard({ p }: { p: P }) {
  const [alerts, gs, sources, slack] = await Promise.all([
    buildAlerts(p),
    goals(p),
    metricSources(p.id),
    slackWebhook(p),
  ]);
  const areas = [...new Set(alerts.map((a) => a.area))];
  const metrics = [...sources.keys()].map((m) => ({ value: m, label: METRICS[m].label }));
  return (
    <div className="mb-8 flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-text-2">
          Checked against each number's own last 4 weeks; no AI involved.{" "}
          {alerts.filter((a) => a.area !== "goal").length
            ? ""
            : "Nothing unusual in search, revenue or visitors right now."}
        </p>
        {slack && <SlackAlertsButton projectId={p.id} />}
      </div>
      {areas.map((area) => (
        <section key={area} className="card">
          <h2 className="border-b border-border px-5 py-3 text-sm font-semibold">
            {AREA_LABEL[area]}
          </h2>
          <ul className="divide-y divide-border">
            {alerts
              .filter((a) => a.area === area)
              .map((a: Alert) => (
                <li key={a.id} className="flex gap-3 px-5 py-3.5">
                  {a.severity === "high" && a.area !== "goal" ? (
                    <AlertTriangle size={16} className="mt-0.5 shrink-0 text-bad" />
                  ) : a.area === "goal" && a.severity === "medium" ? (
                    <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-good" />
                  ) : (
                    <AlertTriangle size={16} className="mt-0.5 shrink-0 text-warn" />
                  )}
                  <div className="min-w-0">
                    <div className="text-sm font-medium">{a.title}</div>
                    <div className="text-sm text-text-2">{a.detail}</div>
                    {a.cause && (
                      <div className="mt-1 text-sm">
                        <span className="font-medium">Likely cause:</span>{" "}
                        <span className="text-text-2">{a.cause}</span>
                      </div>
                    )}
                  </div>
                </li>
              ))}
          </ul>
        </section>
      ))}
      <details className="card px-5 py-4" open={!gs.length ? undefined : true}>
        <summary className="cursor-pointer text-sm font-semibold">Goals</summary>
        <p className="mt-1 mb-3 text-xs text-text-2">
          A target per week or month for any synced number; Signalyst shows the pace and flags it
          when you fall behind.
        </p>
        <GoalsForm projectId={p.id} metrics={metrics} goals={gs} />
      </details>
      <h2 className="mt-2 text-sm font-semibold text-text-2">
        AI insights from the weekly analysis
      </h2>
    </div>
  );
}
