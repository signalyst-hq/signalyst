import { listInsights } from "@signalyst/db";
import { isMetricKey, METRICS } from "@signalyst/shared";
import { ArrowDownRight, ArrowUpRight, Lightbulb, Siren, ThumbsDown, ThumbsUp } from "lucide-react";
import Link from "next/link";
import { insightFeedbackAction } from "@/app/actions";
import { AlertsBoard } from "@/components/alerts-board";
import { ConfidenceBadge, PageHeader, SOURCE_NAMES } from "@/components/ui";
import { shortDate } from "@/lib/format";
import { db, projectOr404 } from "@/lib/server";

interface Evidence {
  sources?: string[];
  event?: string;
  action?: string;
}

const FILTERS = ["all", "confirmed", "likely", "possible"] as const;

export default async function AlertsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ label?: string }>;
}) {
  const { id } = await params;
  const { label } = await searchParams;
  const project = await projectOr404(id);
  const all = await listInsights(db(), project.id);
  const filter = FILTERS.find((f) => f === label) ?? "all";
  const rows = filter === "all" ? all : all.filter((i) => i.label === filter);

  return (
    <div>
      <PageHeader
        title="Alerts"
        description="Sudden drops and spikes in search visibility, revenue and visitors, with a likely cause, plus your goals and the AI's weekly insights."
      />
      <AlertsBoard p={project} />
      <div className="mb-4 inline-flex rounded-lg border border-border bg-muted p-0.5">
        {FILTERS.map((f) => (
          <Link
            key={f}
            href={`/p/${project.id}/alerts${f === "all" ? "" : `?label=${f}`}`}
            className={`rounded-md px-3 py-1 text-sm capitalize ${
              f === filter ? "bg-surface font-medium shadow-sm" : "text-text-2 hover:text-text"
            }`}
          >
            {f}
          </Link>
        ))}
      </div>
      {rows.length === 0 ? (
        <div className="card flex flex-col items-center px-6 py-16 text-center">
          <span className="icon-tile mb-4">
            <Siren size={16} />
          </span>
          <h2 className="text-lg font-semibold">Nothing unusual</h2>
          <p className="mt-1 max-w-md text-sm text-text-2">
            Signalyst checks every day. When a number moves more than usual, it shows up here.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {rows.map((i) => {
            const ev = (i.evidence ?? {}) as Evidence;
            const info = isMetricKey(i.metric) ? METRICS[i.metric] : null;
            const up = (i.change ?? 0) > 0;
            const good = info ? (info.better === "up" ? up : !up) : null;
            return (
              <article key={i.id} className="card p-5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[15px] font-semibold">{info?.label ?? i.metric}</span>
                  {i.change != null && (
                    <span className={`badge num ${good ? "badge-good" : "badge-bad"}`}>
                      {up ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}
                      {Math.abs(i.change).toFixed(1)}%
                    </span>
                  )}
                  <ConfidenceBadge label={i.label} />
                  <span className="ml-auto text-xs text-text-2">
                    Week ending {shortDate(i.periodEnd)}
                  </span>
                </div>
                <p className="mt-2 text-[15px] leading-relaxed">{i.cause}</p>
                {ev.action && (
                  <p className="mt-3 flex gap-2 rounded-lg bg-brand-soft px-3 py-2 text-sm">
                    <Lightbulb size={15} className="mt-0.5 shrink-0 text-brand" />
                    {ev.action}
                  </p>
                )}
                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-3 text-xs text-text-2">
                  <span>Backed by</span>
                  {(ev.sources ?? []).map((s) => (
                    <span key={s} className="badge">
                      {SOURCE_NAMES[s] ?? s}
                    </span>
                  ))}
                  {ev.event && <span className="badge">◆ {ev.event}</span>}
                  <form action={insightFeedbackAction} className="ml-auto flex gap-1">
                    <input type="hidden" name="projectId" value={project.id} />
                    <input type="hidden" name="insightId" value={i.id} />
                    <button
                      type="submit"
                      name="feedback"
                      value={i.feedback === "useful" ? "" : "useful"}
                      className={`btn btn-sm ${i.feedback === "useful" ? "btn-secondary text-good" : "btn-ghost"}`}
                    >
                      <ThumbsUp size={13} /> Useful
                    </button>
                    <button
                      type="submit"
                      name="feedback"
                      value={i.feedback === "wrong" ? "" : "wrong"}
                      className={`btn btn-sm ${i.feedback === "wrong" ? "btn-secondary text-bad" : "btn-ghost"}`}
                    >
                      <ThumbsDown size={13} /> Wrong
                    </button>
                  </form>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
