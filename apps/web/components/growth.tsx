import type { LucideIcon } from "lucide-react";
import { ArrowRight, BriefcaseBusiness, Globe, Newspaper, Rocket, Tag } from "lucide-react";
import { formatNumber, shortDate } from "@/lib/format";

export interface FunnelStep {
  label: string;
  value: number;
  previous: number;
}

/** Visitors → signups → trials → customers, with the rate between each step. */
export function Funnel({ steps }: { steps: FunnelStep[] }) {
  const top = Math.max(1, steps[0]?.value ?? 1);
  return (
    <div className="flex flex-col gap-3">
      {steps.map((s, i) => {
        const prev = steps[i - 1];
        const rate = prev && prev.value ? (s.value / prev.value) * 100 : null;
        const prevRate = prev && prev.previous ? (s.previous / prev.previous) * 100 : null;
        const delta = rate != null && prevRate != null ? rate - prevRate : null;
        return (
          <div key={s.label}>
            {rate != null && (
              <div className="mb-1.5 flex items-center gap-2 pl-1 text-xs text-text-2">
                <ArrowRight size={12} className="rotate-90" />
                <span className="num font-medium text-text">{rate.toFixed(1)}%</span> convert
                {delta != null && Math.abs(delta) >= 0.05 && (
                  <span className={`num ${delta > 0 ? "text-good" : "text-bad"}`}>
                    {delta > 0 ? "+" : ""}
                    {delta.toFixed(1)} pts
                  </span>
                )}
              </div>
            )}
            <div className="flex items-center gap-3">
              <div className="relative h-9 flex-1 overflow-hidden rounded-md bg-muted">
                <div
                  className="absolute inset-y-0 left-0 rounded-md bg-brand/85"
                  style={{ width: `${Math.max(1.5, (s.value / top) * 100)}%` }}
                />
                <span className="relative flex h-full items-center px-3 text-sm font-medium mix-blend-normal">
                  <span className="rounded bg-surface/85 px-1.5">{s.label}</span>
                </span>
              </div>
              <span className="num w-20 text-right text-base font-semibold">
                {formatNumber(s.value, true)}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** Launches, deploys and price changes listed under a chart. */
export function EventList({ events }: { events: { date: string; label: string }[] }) {
  if (events.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-border px-4 py-2.5 text-xs text-text-2">
      {events.map((e) => (
        <span key={e.date + e.label} className="flex items-center gap-1.5">
          <span className="text-[10px]">◆</span>
          <span className="num">{shortDate(e.date)}</span>
          <span className="text-text">{e.label}</span>
        </span>
      ))}
    </div>
  );
}

export const MOVE_ICONS: Record<string, LucideIcon> = {
  pricing: Tag,
  launch: Rocket,
  hiring: BriefcaseBusiness,
  page: Globe,
  press: Newspaper,
  review: Newspaper,
};

export function CompetitorMove({
  move,
  compact = false,
}: {
  move: {
    kind: string;
    title: string;
    note: string | null;
    competitor: string;
    occurredAt: string;
    importance: string;
  };
  compact?: boolean;
}) {
  const Icon = MOVE_ICONS[move.kind] ?? Globe;
  return (
    <div className="flex gap-3">
      <span
        className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-border ${
          move.importance === "high" ? "bg-brand-soft text-brand" : "bg-muted text-text-2"
        }`}
      >
        <Icon size={14} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2">
          <span className="text-sm font-medium">{move.competitor}</span>
          <span className="text-xs text-text-2">{shortDate(move.occurredAt)}</span>
        </div>
        <p className={`text-sm leading-snug ${compact ? "line-clamp-2" : ""}`}>{move.title}</p>
        {move.note && !compact && <p className="mt-1 text-sm text-text-2">{move.note}</p>}
      </div>
    </div>
  );
}
