import { CONNECTOR_LIST } from "@signalyst/connectors";
import { listConnections } from "@signalyst/db";
import { ArrowRight, CheckCircle2, Lock } from "lucide-react";
import Link from "next/link";
import { PageHeader, SourceIcon, Stepper } from "@/components/ui";
import { db, projectOr404 } from "@/lib/server";

const GROUPS: { title: string; ids: string[] }[] = [
  { title: "Revenue", ids: ["stripe"] },
  { title: "Traffic and search", ids: ["ga4", "gsc", "cloudflare"] },
  { title: "Product", ids: ["amplitude", "posthog"] },
  { title: "Reliability", ids: ["sentry"] },
  { title: "Mentions", ids: ["hn"] },
];

export default async function AddSourcePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ connected?: string; welcome?: string }>;
}) {
  const { id } = await params;
  const { connected, welcome } = await searchParams;
  const project = await projectOr404(id);
  const conns = await listConnections(db(), project.id);
  const connectedIds = new Set(conns.map((c) => c.source));

  return (
    <div className="mx-auto max-w-4xl">
      {welcome && <Stepper step={3} total={3} />}
      <PageHeader
        title="Connect your tools"
        description={
          <span className="flex items-center gap-1.5">
            <Lock size={13} /> Read-only keys, encrypted and stored only on this server.
          </span>
        }
        actions={
          <Link href={`/p/${project.id}`} className="btn btn-secondary">
            {conns.length ? "Go to overview" : "Skip for now"} <ArrowRight size={14} />
          </Link>
        }
      />
      {connected && (
        <div className="card mb-5 flex items-center gap-2 px-4 py-3 text-sm">
          <CheckCircle2 size={16} className="text-good" />
          Connected. History is loading in the background and shows up in a minute.
        </div>
      )}
      <div className="flex flex-col gap-6">
        {GROUPS.map((g) => (
          <section key={g.title}>
            <h2 className="mb-2 text-sm font-medium text-text-2">{g.title}</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {g.ids.map((sid) => {
                const c = CONNECTOR_LIST.find((x) => x.id === sid);
                if (!c) return null;
                const isConnected = connectedIds.has(c.id);
                return (
                  <div key={c.id} className="card flex flex-col gap-3 p-4">
                    <div className="flex items-center gap-3">
                      <SourceIcon source={c.id} />
                      <div className="text-[15px] font-medium">{c.name}</div>
                      {isConnected && (
                        <span className="badge badge-good ml-auto">
                          <span className="dot" /> Connected
                        </span>
                      )}
                    </div>
                    <p className="flex-1 text-sm text-text-2">{c.description}</p>
                    {!isConnected && (
                      <Link
                        href={`/p/${project.id}/connect/${c.id}`}
                        className="btn btn-secondary btn-sm self-start"
                      >
                        Connect
                      </Link>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
