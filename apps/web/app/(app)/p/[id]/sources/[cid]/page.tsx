import { getConnector } from "@signalyst/connectors";
import { breakdownTotals, getConnection } from "@signalyst/db";
import { addDays, decryptJson, todayIso } from "@signalyst/shared";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { type EditField, EditSourceForm } from "@/components/forms";
import { SourceIcon } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { ago, shortDate } from "@/lib/format";
import { platformLabel } from "@/lib/platform";
import { db, key, projectOr404 } from "@/lib/server";

export default async function EditSourcePage({
  params,
}: {
  params: Promise<{ id: string; cid: string }>;
}) {
  const { id, cid } = await params;
  const user = await requireUser();
  const project = await projectOr404(id);
  const conn = await getConnection(db(), cid);
  if (!conn || conn.projectId !== project.id || conn.workspaceId !== user.workspaceId) notFound();
  const connector = getConnector(conn.source);
  if (!connector) notFound();

  const config = await decryptJson<Record<string, unknown>>(await key(), conn.credentials);
  const to = todayIso();
  const fields: EditField[] = await Promise.all(
    connector.fields.map(async (f) => {
      const secret = f.type === "password" || f.type === "textarea";
      const current = config[f.key];
      const field: EditField = {
        ...f,
        saved: secret && current != null && current !== "",
        value: secret || current == null ? undefined : String(current),
      };
      if (f.choicesFrom) {
        const rows = await breakdownTotals(db(), {
          projectId: project.id,
          source: conn.source,
          metric: f.choicesFrom.metric,
          dimensionType: f.choicesFrom.dimensionType,
          from: addDays(to, -364),
          to,
          limit: 200,
        });
        field.choices = rows.map((r) => r.label);
      }
      return field;
    }),
  );

  // Amplitude: the same numbers split by platform (iOS, Android, Web…).
  const platforms: { name: string; active: number; signups: number; events: number }[] = [];
  if (conn.source === "amplitude") {
    const [active, signups, events] = await Promise.all(
      (["product.active_users", "product.signups", "product.events"] as const).map((metric) =>
        breakdownTotals(db(), {
          projectId: project.id,
          source: "amplitude",
          metric,
          dimensionType: "platform",
          from: addDays(to, -27),
          to,
          limit: 20,
        }),
      ),
    );
    const names = [
      ...new Set([...(active ?? []), ...(signups ?? []), ...(events ?? [])].map((r) => r.label)),
    ];
    const val = (rows: { label: string; value: number }[] | undefined, n: string) =>
      Math.round(rows?.find((r) => r.label === n)?.value ?? 0);
    for (const n of names)
      platforms.push({
        name: n,
        active: val(active, n),
        signups: val(signups, n),
        events: val(events, n),
      });
    platforms.sort((a, b) => b.events - a.events || b.active - a.active);
  }

  return (
    <div className="mx-auto max-w-3xl">
      <Link
        href={`/p/${project.id}/sources`}
        className="mb-6 inline-flex items-center gap-1.5 text-sm text-text-2 hover:text-text"
      >
        <ArrowLeft size={14} /> Sources
      </Link>
      <div className="mb-8 flex items-center gap-4">
        <SourceIcon source={connector.id} size={18} />
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Edit {connector.name}</h1>
          <p className="mt-0.5 text-[15px] text-text-2">
            {conn.accountRef ?? connector.description} · last sync {ago(conn.lastSyncAt)}
            {conn.backfilledFrom ? ` · history from ${shortDate(conn.backfilledFrom)}` : ""}
          </p>
        </div>
      </div>
      {conn.lastError && (
        <p className="mb-5 rounded-lg border border-border bg-muted px-4 py-2.5 text-sm text-bad">
          Last sync failed: {conn.lastError}
        </p>
      )}
      <div className="card p-6">
        <EditSourceForm connectionId={conn.id} fields={fields} />
      </div>
      {platforms.length > 0 && (
        <div className="card mt-5 p-6">
          <h2 className="text-[15px] font-medium">By platform, last 28 days</h2>
          <p className="mt-1 text-sm text-text-2">
            From the platform Amplitude's SDKs record on every event. Active users are summed per
            day.
          </p>
          <table className="mt-4 w-full text-sm">
            <thead>
              <tr className="text-xs text-text-2">
                <th className="pb-2 text-left font-medium">Platform</th>
                <th className="pb-2 pl-3 text-right font-medium">Active users</th>
                <th className="pb-2 pl-3 text-right font-medium">Signups</th>
                <th className="pb-2 pl-3 text-right font-medium">Events</th>
              </tr>
            </thead>
            <tbody>
              {platforms.map((r) => (
                <tr key={r.name} className="border-t border-border">
                  <td className="py-2">{platformLabel(r.name)}</td>
                  <td className="num py-2 pl-3 text-right">{r.active}</td>
                  <td className="num py-2 pl-3 text-right">{r.signups}</td>
                  <td className="num py-2 pl-3 text-right">{r.events}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
