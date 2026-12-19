import { Check, Circle, Loader2, Minus, RefreshCw, X } from "lucide-react";
import { syncAllAction } from "@/app/actions";
import { AutoRefresh } from "@/components/auto-refresh";
import { ago } from "@/lib/format";
import { fullSyncState, type StepStatus } from "@/lib/full-sync";

type P = { id: string; workspaceId: string };

const ICON: Record<StepStatus, React.ReactNode> = {
  waiting: <Circle size={13} className="text-text-2/50" />,
  running: <Loader2 size={13} className="animate-spin text-brand" />,
  done: <Check size={13} className="text-good" />,
  error: <X size={13} className="text-bad" />,
  skipped: <Minus size={13} className="text-text-2" />,
};

/** The Sync everything button for a project's header. */
export async function SyncAllButton({ p }: { p: P }) {
  const s = await fullSyncState(p);
  const on = s?.status === "running";
  return (
    <form action={syncAllAction} className="flex items-center gap-2">
      <input type="hidden" name="projectId" value={p.id} />
      {s?.finishedAt && !on && (
        <span className="hidden text-xs text-text-2 sm:inline">Synced {ago(s.finishedAt)}</span>
      )}
      <button
        type="submit"
        className="btn btn-secondary btn-sm"
        disabled={on}
        title="Pull fresh numbers from every tool, rescan the site, and rerun every AI check for this project"
      >
        <RefreshCw size={13} className={on ? "animate-spin" : undefined} />
        {on ? "Syncing…" : "Sync everything"}
      </button>
    </form>
  );
}

/** Live checklist while a full sync runs, and a short summary just after. */
export async function SyncAllProgress({ p }: { p: P }) {
  const s = await fullSyncState(p);
  if (!s) return null;
  const on = s.status === "running";
  const fresh = s.finishedAt && Date.now() - Date.parse(s.finishedAt) < 10 * 60_000;
  if (!on && !fresh) return null;
  const done = s.steps.filter((x) => x.status === "done").length;
  const failed = s.steps.filter((x) => x.status === "error");
  return (
    <section className="card px-5 py-4">
      {on && <AutoRefresh every={5000} />}
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-sm font-semibold">
          {on
            ? "Syncing everything for this project"
            : `Sync finished: ${done} of ${s.steps.length} steps updated${failed.length ? `, ${failed.length} failed` : ""}`}
        </h2>
        <span className="text-xs text-text-2">
          {on
            ? `Started ${ago(s.startedAt)}. AI steps take a few minutes each; you can keep working.`
            : `Finished ${ago(s.finishedAt ?? s.startedAt)}`}
        </span>
      </div>
      <ul className="mt-3 grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2 lg:grid-cols-3">
        {s.steps.map((x) => (
          <li key={x.id} className="flex items-center gap-2" title={x.note}>
            {ICON[x.status]}
            <span className={x.status === "waiting" ? "text-text-2" : ""}>{x.label}</span>
            {x.note && <span className="truncate text-xs text-text-2">· {x.note}</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}
