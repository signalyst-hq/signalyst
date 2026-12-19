import { listBriefs } from "@signalyst/db";
import { Mail, Newspaper, Sparkles } from "lucide-react";
import Link from "next/link";
import { Markdown } from "@/components/markdown";
import { PageHeader } from "@/components/ui";
import { shortDate } from "@/lib/format";
import { db, projectOr404 } from "@/lib/server";

export default async function BriefPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ b?: string }>;
}) {
  const { id } = await params;
  const { b } = await searchParams;
  const project = await projectOr404(id);
  const briefs = await listBriefs(db(), project.id);
  const brief = briefs.find((x) => x.id === b) ?? briefs[0];

  return (
    <div>
      <PageHeader
        title="Weekly brief"
        description="What changed, why, and what to do. Written every Monday from all your tools."
        actions={
          <button
            type="button"
            className="btn btn-secondary"
            disabled
            title="Email delivery comes later"
          >
            <Mail size={15} /> Email me weekly
          </button>
        }
      />
      {!brief ? (
        <div className="card flex flex-col items-center px-6 py-16 text-center">
          <span className="icon-tile mb-4">
            <Newspaper size={16} />
          </span>
          <h2 className="text-lg font-semibold">Your first brief arrives on Monday</h2>
          <p className="mt-1 max-w-md text-sm text-text-2">
            It needs a week of numbers from at least one source and an AI key in Settings.
          </p>
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[1fr_260px]">
          <article className="card px-6 py-6 lg:px-10 lg:py-8">
            <div className="mb-5 flex items-center gap-2 text-sm text-brand">
              <Sparkles size={15} /> Written by Signalyst · {shortDate(brief.periodStart)} –{" "}
              {shortDate(brief.periodEnd)}
            </div>
            <div className="max-w-2xl">
              <Markdown source={brief.content} />
            </div>
            <div className="mt-6 flex flex-wrap gap-2 border-t border-border pt-5">
              <Link href={`/p/${project.id}/ask`} className="btn btn-secondary btn-sm">
                Ask a follow-up
              </Link>
              <Link href={`/p/${project.id}/alerts`} className="btn btn-ghost btn-sm">
                See the evidence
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
                    href={`/p/${project.id}/brief?b=${x.id}`}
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
      )}
    </div>
  );
}
