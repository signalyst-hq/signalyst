import { listCompetitors } from "@signalyst/db";
import type { RenderCtx } from "@signalyst/plugins";
import { headers } from "next/headers";
import Link from "next/link";
import { Favicon } from "@/components/bits";
import { CopyText } from "@/components/copy-text";
import { Markdown } from "@/components/markdown";
import { PageHeader } from "@/components/ui";
import { ago } from "@/lib/format";
import { db } from "@/lib/server";
import { toggleShareAction } from "./actions";
import { EditForm, GenerateButton, PrintButton } from "./forms";
import { battlecard } from "./lib";

export async function BattlecardsPage({ project, searchParams }: RenderCtx) {
  const rivals = await listCompetitors(db(), project.id);
  const cid = searchParams?.c ?? rivals[0]?.id;
  const rival = rivals.find((r) => r.id === cid);
  const card = rival ? await battlecard(project, rival.id) : null;
  const editing = searchParams?.edit === "1";
  const base = `/p/${project.id}/x/battlecards`;
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host") ?? ""}`;

  return (
    <div className="flex flex-col gap-5">
      <div className="print:hidden">
        <PageHeader
          title="Battlecards"
          description="One page per competitor for sales calls: what they sell, where you win, questions to ask and answers to the usual objections. Generated on click from what Signalyst already knows; edit anything."
        />
      </div>
      {!rivals.length ? (
        <p className="card px-5 py-8 text-sm text-text-2">
          Add competitors first, under{" "}
          <Link href={`/p/${project.id}/competitors`} className="text-brand">
            Competitors
          </Link>
          .
        </p>
      ) : (
        <>
          <div className="flex flex-wrap gap-1.5 print:hidden">
            {rivals.map((r) => (
              <Link
                key={r.id}
                href={`${base}?c=${r.id}`}
                scroll={false}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm ${r.id === cid ? "border-brand bg-brand/10 font-medium" : "border-border text-text-2 hover:text-text"}`}
              >
                <Favicon domain={r.domain} size={14} /> {r.name}
              </Link>
            ))}
          </div>
          {rival && (
            <section className="card px-6 py-6 print:border-0 print:p-0">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 print:hidden">
                <span className="text-xs text-text-2">
                  {card
                    ? `Generated ${ago(card.generatedAt)}${card.editedAt ? `, edited ${ago(card.editedAt)}` : ""}`
                    : "No battlecard yet"}
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <GenerateButton
                    projectId={project.id}
                    competitorId={rival.id}
                    label={card ? "Regenerate" : "Generate battlecard"}
                  />
                  {card && (
                    <>
                      <Link
                        href={editing ? `${base}?c=${rival.id}` : `${base}?c=${rival.id}&edit=1`}
                        className="btn btn-secondary btn-sm"
                      >
                        {editing ? "Done" : "Edit"}
                      </Link>
                      <a
                        href={`/api/x/battlecards/md?p=${project.id}&c=${rival.id}`}
                        className="btn btn-secondary btn-sm"
                      >
                        Markdown
                      </a>
                      <PrintButton />
                      <form action={toggleShareAction}>
                        <input type="hidden" name="projectId" value={project.id} />
                        <input type="hidden" name="competitorId" value={rival.id} />
                        <button type="submit" className="btn btn-secondary btn-sm">
                          {card.shareId ? "Stop sharing" : "Share read-only"}
                        </button>
                      </form>
                      {card.shareId && (
                        <CopyText
                          text={`${origin}/api/x/public/battlecards/${card.shareId}`}
                          label="Copy link"
                        />
                      )}
                    </>
                  )}
                </div>
              </div>
              {card ? (
                editing ? (
                  <EditForm
                    projectId={project.id}
                    competitorId={rival.id}
                    markdown={card.markdown}
                  />
                ) : (
                  <div className="max-w-3xl">
                    <Markdown source={card.markdown} />
                  </div>
                )
              ) : (
                <p className="text-sm text-text-2">
                  Uses {rival.name}'s profile, its recent changes and your product profile. Pull{" "}
                  {rival.name} under Competitors first for a fuller card.
                </p>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
}
