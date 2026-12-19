import { RefreshCw } from "lucide-react";
import { watchCompetitorsAction } from "@/app/actions";
import { AutoRefresh } from "@/components/auto-refresh";
import { aiStatus } from "@/lib/ai/engine";
import { jobState } from "@/lib/ai/jobs";
import { ago } from "@/lib/format";

/** "Check competitors": the AI searches each one's pricing, roles and recent moves. */
export async function CompetitorWatch({
  project,
}: {
  project: { id: string; workspaceId: string };
}) {
  const [ai, state] = await Promise.all([
    aiStatus(project.workspaceId),
    jobState<{ found: number; checked: number }>(project, "competitor_watch"),
  ]);
  if (!ai.ready || !ai.web) return null;
  const runningNow = state?.status === "running";
  const last = state?.items?.[0];
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface px-4 py-3">
      {runningNow && <AutoRefresh every={6000} />}
      <p className="text-sm text-text-2">
        {runningNow
          ? `${ai.label} is checking each competitor's pricing, open roles and recent moves. 2 to 6 minutes.`
          : state?.finishedAt && last
            ? `Checked ${last.checked} competitors ${ago(state.finishedAt)}: ${last.found} new ${last.found === 1 ? "move" : "moves"}.`
            : "Prices, open roles and recent moves aren't checked yet."}
        {state?.status === "error" && (
          <span className="text-bad"> Last check failed: {state.error}</span>
        )}
      </p>
      <form action={watchCompetitorsAction}>
        <input type="hidden" name="projectId" value={project.id} />
        <button type="submit" className="btn btn-secondary btn-sm" disabled={runningNow}>
          <RefreshCw size={13} className={runningNow ? "animate-spin" : undefined} />
          {runningNow ? "Checking…" : state?.finishedAt ? "Check again" : "Check competitors"}
        </button>
      </form>
    </div>
  );
}
