import { TriangleAlert } from "lucide-react";
import Link from "next/link";
import { Card } from "@/components/ui";
import { formatNumber } from "@/lib/format";
import type { GaEmpty, VisitorSource } from "@/lib/visitors";

/** Google Analytics is connected but recorded nothing: say why and where to fix it. */
export function GaEmptyWarning({ projectId, info }: { projectId: string; info: GaEmpty }) {
  const tag = info.tags[0];
  return (
    <div className="flex flex-wrap items-start gap-3 rounded-lg border border-warn/40 bg-warn/10 px-4 py-3 text-sm">
      <TriangleAlert size={16} className="mt-0.5 shrink-0 text-warn" />
      <p className="min-w-0 flex-1">
        <span className="font-medium">
          Google Analytics returned 0 visitors for the last 90 days.
        </span>{" "}
        {tag ? (
          <>
            If the site's tag <code className="rounded bg-muted px-1">{tag}</code> was added in the
            last day or two, numbers will show up soon. Otherwise it's probably on another GA4
            property: reconnect Google Analytics and pick the property that holds it.
          </>
        ) : (
          <>
            If the tag was added in the last day or two, numbers will show up soon. Otherwise it
            probably sends to another GA4 property: reconnect Google Analytics and pick the one your
            site uses.
          </>
        )}{" "}
        Until then, visitors come from the other tools below.
      </p>
      <Link href={`/p/${projectId}/sources`} className="btn btn-secondary btn-sm">
        Open Sources
      </Link>
    </div>
  );
}

/** Visitors as each tool counts them, side by side. */
export function VisitorsBySource({
  rows,
  rangeLabel,
  compareLabel,
}: {
  rows: VisitorSource[];
  rangeLabel: string;
  compareLabel: string;
}) {
  if (rows.length === 0) return null;
  return (
    <Card
      title="Visitors by source"
      subtitle={`${rangeLabel} · each tool counts a little differently, so they won't match`}
    >
      <div className="divide-y divide-border">
        {rows.map((r, i) => (
          <div key={r.source} className="flex items-center gap-3 px-5 py-3 text-sm">
            <span className="flex-1">
              {r.label}
              {i === 0 && <span className="ml-2 text-xs text-text-2">shown on Overview</span>}
            </span>
            <span className="num font-semibold">{formatNumber(r.kpi.current)}</span>
            <span className="w-28 text-right text-xs text-text-2">
              {r.kpi.change == null
                ? "new"
                : `${r.kpi.change >= 0 ? "+" : ""}${Math.round(r.kpi.change)}% vs ${compareLabel}`}
            </span>
          </div>
        ))}
      </div>
    </Card>
  );
}
