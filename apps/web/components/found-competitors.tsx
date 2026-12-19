import { listCompetitors } from "@signalyst/db";
import { Download, Plus, Search, X } from "lucide-react";
import Link from "next/link";
import {
  addFoundCompetitorAction,
  dismissFoundCompetitorAction,
  findCompetitorsAction,
  pullFoundCompetitorAction,
} from "@/app/actions";
import { AutoRefresh } from "@/components/auto-refresh";
import { aiStatus } from "@/lib/ai/engine";
import { type FoundCompetitor, jobState } from "@/lib/ai/jobs";
import { ago } from "@/lib/format";
import { db } from "@/lib/server";

/** Competitors the AI found from the project's website, to add with one click. */
export async function FoundCompetitors({
  project,
}: {
  project: { id: string; workspaceId: string; url: string | null };
}) {
  const [ai, state] = await Promise.all([
    aiStatus(project.workspaceId),
    jobState<FoundCompetitor>(project, "competitor_suggestions"),
  ]);
  const runningNow = state?.status === "running";
  const tracked = new Set((await listCompetitors(db(), project.id)).map((c) => c.domain));
  const items = (state?.items ?? []).filter((c) => !tracked.has(c.domain));
  const find = (
    <form action={findCompetitorsAction}>
      <input type="hidden" name="projectId" value={project.id} />
      <button
        type="submit"
        className="btn btn-secondary btn-sm"
        disabled={runningNow || !ai.ready || !project.url}
      >
        <Search size={13} className={runningNow ? "animate-pulse" : undefined} />
        {runningNow ? "Searching the web…" : state?.finishedAt ? "Find more" : "Find competitors"}
      </button>
    </form>
  );

  return (
    <section className="card mb-5">
      {runningNow && <AutoRefresh every={5000} />}
      <div className="card-header">
        <div className="min-w-0">
          <h2 className="card-title">
            Found from{" "}
            {project.url ? new URL(project.url).hostname.replace(/^www\./, "") : "your website"}
          </h2>
          <div className="mt-0.5 text-xs text-text-2">
            {!project.url
              ? "Add your website in Settings → Project first."
              : !ai.ready
                ? "Connect an AI in Settings → AI and Signalyst finds them for you."
                : runningNow
                  ? `${ai.label} is reading your site and searching for alternatives. About a minute.`
                  : state?.finishedAt
                    ? `Found ${ago(state.finishedAt)}. The 2 closest are pulled for you; pull any other you care about.`
                    : "Signalyst reads your site and searches the web for the products buyers compare you with."}
            {state?.status === "error" && (
              <span className="text-bad"> Last try failed: {state.error}</span>
            )}
          </div>
        </div>
        {ai.ready ? (
          find
        ) : (
          <Link href="/settings?tab=ai" className="btn btn-secondary btn-sm">
            Connect AI
          </Link>
        )}
      </div>
      {items.length > 0 && (
        <ul className="divide-y divide-border">
          {items.map((c) => (
            <li key={c.domain} className="flex items-center gap-3 px-5 py-3">
              <img
                src={`https://www.google.com/s2/favicons?domain=${c.domain}&sz=64`}
                alt=""
                width={24}
                height={24}
                className="rounded"
              />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium">
                  {c.name} <span className="font-normal text-text-2">· {c.domain}</span>
                  {c.kind && <span className="badge ml-2">{c.kind}</span>}
                  {c.match ? <span className="badge ml-1">{c.match}% match</span> : null}
                </div>
                <div className="truncate text-xs text-text-2">{c.why}</div>
              </div>
              <form action={pullFoundCompetitorAction}>
                <input type="hidden" name="projectId" value={project.id} />
                <input type="hidden" name="name" value={c.name} />
                <input type="hidden" name="domain" value={c.domain} />
                <button
                  type="submit"
                  className="btn btn-primary btn-sm"
                  disabled={!ai.ready}
                  title="Track it and pull everything public: pricing, listings, reviews, social, news"
                >
                  <Download size={13} /> Pull data
                </button>
              </form>
              <form action={addFoundCompetitorAction}>
                <input type="hidden" name="projectId" value={project.id} />
                <input type="hidden" name="name" value={c.name} />
                <input type="hidden" name="domain" value={c.domain} />
                <button
                  type="submit"
                  className="btn btn-ghost btn-sm"
                  title="Track without pulling"
                >
                  <Plus size={13} />
                </button>
              </form>
              <form action={dismissFoundCompetitorAction}>
                <input type="hidden" name="projectId" value={project.id} />
                <input type="hidden" name="domain" value={c.domain} />
                <button
                  type="submit"
                  className="btn btn-ghost btn-sm"
                  aria-label="Not a competitor"
                  title="Not a competitor"
                >
                  <X size={14} />
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
