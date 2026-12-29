import { getConnector, isGoogleSigninExpired } from "@signalyst/connectors";
import { listConnections } from "@signalyst/db";
import { Pencil, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { removeConnectionAction, syncNowAction } from "@/app/actions";
import { SyncButton } from "@/components/forms";
import { reconnectGoogleHref } from "@/components/google-reconnect";
import { PageHeader, SourceIcon } from "@/components/ui";
import { ago, shortDate } from "@/lib/format";
import { db, projectOr404 } from "@/lib/server";

export default async function SourcesPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const project = await projectOr404(id);
  const conns = await listConnections(db(), project.id);

  return (
    <div>
      <PageHeader
        title="Sources"
        description="Tools connected to this project. Click Sync now to pull fresh numbers; automatic refresh is set in Settings → General."
        actions={
          <Link href={`/p/${project.id}/sources/add`} className="btn btn-primary">
            <Plus size={15} /> Add source
          </Link>
        }
      />
      {project.demo && (
        <p className="mb-4 rounded-lg border border-border bg-muted px-4 py-2.5 text-sm text-text-2">
          Sample project: these connections are pretend and never sync.
        </p>
      )}
      {conns.length === 0 ? (
        <div className="card px-6 py-12 text-center text-sm text-text-2">
          Nothing connected yet.
        </div>
      ) : (
        <div className="card overflow-hidden">
          <table className="w-full text-sm">
            <thead className="border-b border-border bg-muted/50 text-left text-xs text-text-2">
              <tr>
                <th className="px-5 py-2.5 font-medium">Source</th>
                <th className="hidden px-3 py-2.5 font-medium md:table-cell">Status</th>
                <th className="hidden px-3 py-2.5 font-medium lg:table-cell">Last sync</th>
                <th className="hidden px-3 py-2.5 font-medium lg:table-cell">History from</th>
                <th className="px-5 py-2.5" />
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {conns.map((c) => (
                <tr key={c.id}>
                  <td className="px-5 py-3.5">
                    <div className="flex items-center gap-3">
                      <SourceIcon source={c.source} />
                      <div className="min-w-0">
                        <div className="font-medium">
                          {getConnector(c.source)?.name ?? c.source}
                        </div>
                        <div className="truncate text-xs text-text-2">{c.accountRef}</div>
                        {c.status === "error" && isGoogleSigninExpired(c.lastError) ? (
                          <div className="mt-1 text-xs text-bad">
                            Google sign-in expired.{" "}
                            <a className="underline" href={reconnectGoogleHref(project.id)}>
                              Reconnect Google
                            </a>
                          </div>
                        ) : (
                          c.status === "error" &&
                          c.lastError && <div className="mt-1 text-xs text-bad">{c.lastError}</div>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="hidden px-3 py-3.5 md:table-cell">
                    {c.status === "error" ? (
                      <span className="badge badge-bad">
                        <span className="dot" /> Error
                      </span>
                    ) : c.status === "paused" ? (
                      <span className="badge">Paused</span>
                    ) : (
                      <span className="badge badge-good">
                        <span className="dot" /> Active
                      </span>
                    )}
                  </td>
                  <td className="hidden px-3 py-3.5 text-text-2 lg:table-cell">
                    {ago(c.lastSyncAt)}
                  </td>
                  <td className="hidden px-3 py-3.5 text-text-2 lg:table-cell">
                    {c.backfilledFrom ? shortDate(c.backfilledFrom) : "—"}
                  </td>
                  <td className="px-5 py-3.5">
                    <div className="flex justify-end gap-1.5">
                      <form action={syncNowAction}>
                        <input type="hidden" name="connectionId" value={c.id} />
                        <SyncButton disabled={project.demo} />
                      </form>
                      {!project.demo && (
                        <Link
                          href={`/p/${project.id}/sources/${c.id}`}
                          className="btn btn-ghost btn-sm"
                          aria-label="Edit"
                          title="Edit"
                        >
                          <Pencil size={14} />
                        </Link>
                      )}
                      <form action={removeConnectionAction}>
                        <input type="hidden" name="connectionId" value={c.id} />
                        <button
                          type="submit"
                          className="btn btn-ghost btn-sm hover:!text-bad"
                          aria-label="Remove"
                          title="Remove"
                        >
                          <Trash2 size={14} />
                        </button>
                      </form>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
