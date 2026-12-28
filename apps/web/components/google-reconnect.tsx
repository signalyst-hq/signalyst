import { isGoogleSigninExpired } from "@signalyst/connectors";
import { listConnections } from "@signalyst/db";
import { Check, Circle, Loader2, X } from "lucide-react";
import { AutoRefresh } from "@/components/auto-refresh";
import { googleResyncState, type ResyncItem } from "@/lib/google-resync";
import { db, projectOr404 } from "@/lib/server";

const NAMES: Record<string, string> = { ga4: "Google Analytics", gsc: "Search Console" };

export function reconnectGoogleHref(projectId: string) {
  return `/api/oauth/google/start?project=${projectId}&source=reconnect`;
}

const ICON: Record<ResyncItem["status"], React.ReactNode> = {
  waiting: <Circle size={13} className="text-text-2/50" />,
  running: <Loader2 size={13} className="animate-spin text-brand" />,
  done: <Check size={13} className="text-good" />,
  error: <X size={13} className="text-bad" />,
};

/**
 * Google sign-ins die quietly. Every project page says so, with the fix, and after
 * "Reconnect Google" shows the catch-up live until the fresh numbers are in.
 */
export async function GoogleReconnectBanner({ projectId }: { projectId: string }) {
  const project = await projectOr404(projectId);
  if (project.demo) return null;
  const [conns, resync] = await Promise.all([
    listConnections(db(), project.id),
    googleResyncState(project.workspaceId),
  ]);

  // Progress (or the result) of a reconnect from the last ten minutes.
  const recent =
    resync &&
    (resync.status === "running" ||
      Date.now() - Date.parse(resync.finishedAt ?? resync.startedAt) < 10 * 60_000);
  if (recent && resync) {
    const on = resync.status === "running";
    const items = resync.items;
    const done = items.filter((i) => i.status === "done").length;
    const failed = items.filter((i) => i.status === "error");
    const title = resync.error
      ? "Reconnect didn't finish"
      : on
        ? `Reconnected. Syncing Google sources… ${done} of ${items.length}`
        : failed.length
          ? `Reconnected, but ${failed.length} of ${items.length} Google sources failed to sync`
          : items.length
            ? `Reconnected. All ${items.length} Google sources are up to date.`
            : "Reconnected. No existing Google source used this account.";
    return (
      <section
        className={`card mb-5 px-5 py-4 ${resync.error || failed.length ? "border-bad/40" : ""}`}
      >
        {on && <AutoRefresh every={3000} />}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2
            className={`text-sm font-semibold ${resync.error || failed.length ? "text-bad" : ""}`}
          >
            {title}
          </h2>
          {(resync.error || failed.length > 0) && (
            <a className="btn btn-primary btn-sm" href={reconnectGoogleHref(project.id)}>
              Reconnect Google
            </a>
          )}
        </div>
        {resync.error && <p className="mt-1 text-sm text-text-2">{resync.error}</p>}
        {items.length > 0 && (
          <ul className="mt-3 grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2 lg:grid-cols-3">
            {items.map((i) => (
              <li key={i.id} className="flex min-w-0 items-center gap-2" title={i.error}>
                {ICON[i.status]}
                <span className={i.projectId === project.id ? "font-medium" : "text-text-2"}>
                  {i.project} · {NAMES[i.source] ?? i.source}
                </span>
                {i.status === "done" && (
                  <span className="text-xs text-text-2">· {i.rows ?? 0} rows</span>
                )}
                {i.status === "error" && (
                  <span className="truncate text-xs text-bad">· {i.error}</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    );
  }

  const dead = conns.filter(
    (c) => (c.source === "ga4" || c.source === "gsc") && isGoogleSigninExpired(c.lastError),
  );
  if (!dead.length) return null;
  const names = [...new Set(dead.map((c) => NAMES[c.source] ?? c.source))].join(" and ");
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-muted px-4 py-3 text-sm">
      <div>
        <span className="font-medium text-bad">{names} stopped syncing.</span>{" "}
        <span className="text-text-2">
          Google ended the saved sign-in, so visitors and search numbers are stale. Reconnect once
          and every Google source in Signalyst picks up the new sign-in and syncs right away.
        </span>
      </div>
      <a className="btn btn-primary" href={reconnectGoogleHref(project.id)}>
        Reconnect Google
      </a>
    </div>
  );
}
