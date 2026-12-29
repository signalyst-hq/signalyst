import { listBriefs } from "@signalyst/db";
import { Newspaper, Sparkles } from "lucide-react";
import Link from "next/link";
import { generateBriefAction } from "@/app/actions";
import { SendToSlack } from "@/components/brief-forms";
import { Markdown } from "@/components/markdown";
import { slackWebhook } from "@/lib/decisions";
import { shortDate } from "@/lib/format";
import { db } from "@/lib/server";

/** The weekly brief, readable in-app, with Generate and Send to Slack. */
export async function BriefView({
  project,
  selected,
  hrefFor,
}: {
  project: { id: string; workspaceId: string };
  selected?: string;
  /** Link to an earlier brief. */
  hrefFor: (briefId: string) => string;
}) {
  const [briefs, slack] = await Promise.all([listBriefs(db(), project.id), slackWebhook(project)]);
  const brief = briefs.find((x) => x.id === selected) ?? briefs[0];
  const generate = (
    <form action={generateBriefAction}>
      <input type="hidden" name="projectId" value={project.id} />
      <button
        type="submit"
        className="btn btn-primary btn-sm"
        title="Built from labelled changes; no AI call"
      >
        Generate brief
      </button>
    </form>
  );
  if (!brief)
    return (
      <div className="card flex flex-col items-center gap-3 px-6 py-12 text-center">
        <span className="icon-tile">
          <Newspaper size={16} />
        </span>
        <h2 className="text-lg font-semibold">No brief yet</h2>
        <p className="max-w-md text-sm text-text-2">
          The competitor moves worth acting on this week, in one page. Label changes under
          Competitors → Changes, then generate it.
        </p>
        {generate}
      </div>
    );
  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_240px]">
      <article className="card px-6 py-6 lg:px-10 lg:py-8">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
          <span className="flex items-center gap-2 text-sm text-brand">
            <Sparkles size={15} /> {shortDate(brief.periodStart)} – {shortDate(brief.periodEnd)}
          </span>
          {generate}
        </div>
        <div className="max-w-2xl">
          <Markdown source={brief.content} />
        </div>
        <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-border pt-5">
          {slack ? (
            <SendToSlack projectId={project.id} briefId={brief.id} />
          ) : (
            <Link href={`/settings?project=${project.id}`} className="text-xs text-brand">
              Add a Slack webhook to send briefs
            </Link>
          )}
          <Link href={`/p/${project.id}/ask`} className="btn btn-secondary btn-sm">
            Ask a follow-up
          </Link>
        </div>
      </article>
      <aside className="card self-start">
        <div className="card-header">
          <h2 className="card-title">Earlier briefs</h2>
        </div>
        <ul className="p-1">
          {briefs.map((x) => (
            <li key={x.id}>
              <Link
                href={hrefFor(x.id)}
                className="nav-link"
                aria-current={x.id === brief.id ? "page" : undefined}
              >
                Week ending {shortDate(x.periodEnd)}
              </Link>
            </li>
          ))}
        </ul>
      </aside>
    </div>
  );
}
