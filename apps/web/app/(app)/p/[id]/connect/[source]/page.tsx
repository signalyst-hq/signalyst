import { getConnector } from "@signalyst/connectors";
import { ArrowLeft, ExternalLink } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ConnectForm } from "@/components/forms";
import { GoogleConnect } from "@/components/google-connect";
import { SourceIcon } from "@/components/ui";
import { projectOr404 } from "@/lib/server";

const GOOGLE_NOTES = [
  "You sign in on Google's own page. Signalyst never sees your password.",
  "Read-only access to Google Analytics and Search Console. Nothing can be changed.",
  "One sign-in covers every Google source in this workspace.",
  "Remove access any time in Settings → Google, or in your Google account under Third-party access.",
];

export default async function ConnectPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; source: string }>;
  searchParams: Promise<{ google?: string; key?: string }>;
}) {
  const { id, source } = await params;
  const sp = await searchParams;
  const connector = getConnector(source);
  if (!connector) notFound();
  const project = await projectOr404(id);
  const googleMode =
    (connector.id === "ga4" || connector.id === "gsc") && !project.demo && sp.key !== "1";

  return (
    <div className="mx-auto max-w-5xl">
      <Link
        href={`/p/${project.id}/sources/add`}
        className="mb-6 inline-flex items-center gap-1.5 text-sm text-text-2 hover:text-text"
      >
        <ArrowLeft size={14} /> All sources
      </Link>
      <div className="mb-8 flex items-center gap-4">
        <SourceIcon source={connector.id} size={18} />
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Connect {connector.name}</h1>
          <p className="mt-0.5 text-[15px] text-text-2">{connector.description}</p>
        </div>
      </div>
      {project.demo && (
        <p className="mb-5 rounded-lg border border-border bg-muted px-4 py-2.5 text-sm text-text-2">
          This is the sample project. Create a real project to connect your own tools.
        </p>
      )}
      <div className="grid gap-5 lg:grid-cols-5">
        <div className="card p-6 lg:col-span-3">
          {googleMode && (connector.id === "ga4" || connector.id === "gsc") ? (
            <GoogleConnect
              source={connector.id}
              project={project}
              status={sp.google}
              fallback={`/p/${project.id}/connect/${connector.id}?key=1`}
            />
          ) : (
            <ConnectForm source={connector.id} projectId={project.id} fields={connector.fields} />
          )}
        </div>
        <aside className="card self-start lg:col-span-2">
          <div className="card-header">
            <h2 className="card-title">
              {googleMode ? "What Signalyst can see" : "How to get the key"}
            </h2>
          </div>
          <ol className="flex flex-col gap-3 px-5 py-4">
            {(googleMode ? GOOGLE_NOTES : connector.setup).map((s, i) => (
              <li key={s} className="flex gap-3 text-sm leading-relaxed text-text-2">
                <span className="num flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-border text-xs font-medium text-text">
                  {i + 1}
                </span>
                <span>{s}</span>
              </li>
            ))}
          </ol>
          {connector.docsUrl && (
            <div className="border-t border-border px-5 py-3">
              <a
                href={connector.docsUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-brand hover:underline"
              >
                {connector.name} documentation <ExternalLink size={13} />
              </a>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
