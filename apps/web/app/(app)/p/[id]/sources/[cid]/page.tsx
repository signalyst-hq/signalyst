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
    </div>
  );
}
