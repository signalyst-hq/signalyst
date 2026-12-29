import {
  Ban,
  Boxes,
  CheckCircle2,
  Lightbulb,
  type LucideIcon,
  Megaphone,
  Package,
  Rocket,
  ScanSearch,
  Sparkles,
  Swords,
} from "lucide-react";
import Link from "next/link";
import { ActionOpen } from "@/components/action-open";
import { DoneToggle, Favicon, Meter, More, ScoreRing } from "@/components/bits";
import { type ActionItem, type ActionSource, inSources, projectActions } from "@/lib/actions";

/**
 * The one list that repeats across the app. Actions shows every to-do; each
 * section's Actions tab shows the same items filtered to that section, with the
 * same done state, so ticking one anywhere ticks it everywhere.
 */

export const SOURCES: { id: ActionSource; label: string; icon: LucideIcon }[] = [
  { id: "insights", label: "Insights", icon: Sparkles },
  { id: "gtm", label: "Launch plan", icon: Rocket },
  { id: "product", label: "My product", icon: Package },
  { id: "website", label: "Site scan", icon: ScanSearch },
  { id: "mentions", label: "Mentions", icon: Megaphone },
  { id: "opportunities", label: "Opportunities", icon: Lightbulb },
  { id: "features", label: "Features", icon: Boxes },
  { id: "competitors", label: "Competitors", icon: Swords },
];
const ICON = Object.fromEntries(SOURCES.map((s) => [s.id, s.icon])) as Record<
  ActionSource,
  LucideIcon
>;
export const PRIORITY_GROUPS = [
  { id: "high", label: "Do first" },
  { id: "medium", label: "Next" },
  { id: "low", label: "When you have time" },
] as const;

export function ActionRow({ a, projectId }: { a: ActionItem; projectId: string }) {
  const Icon = ICON[a.source];
  return (
    <li className="flex items-center gap-3 px-4 py-3">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-surface text-text-2">
        {a.domain ? <Favicon domain={a.domain} size={16} /> : <Icon size={15} />}
      </span>
      <div className="min-w-0 flex-1">
        <ActionOpen
          projectId={projectId}
          k={a.k}
          title={a.title}
          hint={a.hint}
          className={`text-sm font-medium ${a.status !== "open" ? "text-text-2 line-through" : ""}`}
        >
          {a.title}
        </ActionOpen>
        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-text-2">
          <Link href={a.href} className="inline-flex items-center gap-1 hover:text-text">
            <Icon size={11} /> {a.from}
          </Link>
          {a.also.map((x) => {
            const I = ICON[x.source];
            return (
              <Link
                key={x.href + x.from}
                href={x.href}
                title="Also suggested here. Ticking it here ticks it there too."
                className="inline-flex items-center gap-1 rounded bg-muted px-1.5 hover:text-text"
              >
                <I size={10} /> {x.from}
              </Link>
            );
          })}
          {a.parts?.map((x) => (
            <span
              key={x.id}
              title={x.detail}
              className={`rounded px-1.5 text-[10px] font-medium ${x.ok ? "bg-good/10 text-good" : "bg-bad/10 text-bad"}`}
            >
              {x.ok ? "✓" : "✗"} {x.label}
            </span>
          ))}
          {a.status === "open" && a.parts && a.parts.length > 1 && a.parts.every((x) => x.ok) && (
            <span className="text-[10px] font-medium text-good">
              Site scan: every part passes. Tick it if you're done.
            </span>
          )}
          {a.proof?.state === "verified" && a.status === "done" && (
            <span
              className="rounded bg-good/10 px-1.5 text-[10px] font-medium text-good"
              title={`Confirmed ${a.proof.at.slice(0, 10)}`}
            >
              Verified by {a.proof.by.toLowerCase()}
            </span>
          )}
          {a.proof?.state === "still-open" && a.status === "done" && (
            <span
              className="rounded bg-warn/15 px-1.5 text-[10px] font-medium text-warn"
              title={a.proof.note}
            >
              You ticked it, but the {a.proof.by.toLowerCase()} still sees it
            </span>
          )}
          {a.priority === "high" && a.status === "open" && (
            <span className="rounded bg-bad/10 px-1.5 text-[10px] font-medium text-bad">
              High impact
            </span>
          )}
        </div>
      </div>
      <DoneToggle projectId={projectId} k={a.k} />
    </li>
  );
}

/** Open to-dos grouped by priority. */
export function GroupedActions({ items, projectId }: { items: ActionItem[]; projectId: string }) {
  return (
    <>
      {PRIORITY_GROUPS.map((g) => {
        const rows = items.filter((a) => a.priority === g.id);
        if (!rows.length) return null;
        return (
          <section key={g.id} className="card overflow-hidden">
            <div className="border-b border-border px-4 py-2.5 text-xs font-medium tracking-wide text-text-2 uppercase">
              {g.label} · {rows.length}
            </div>
            <ul className="divide-y divide-border">
              {rows.map((a) => (
                <ActionRow key={a.k} a={a} projectId={projectId} />
              ))}
            </ul>
          </section>
        );
      })}
    </>
  );
}

/** How many open actions a section has, for its tab badge. */
export async function openActionCount(projectId: string, sources: readonly ActionSource[]) {
  return (await projectActions(projectId)).filter(
    (a) => a.status === "open" && inSources(a, sources),
  ).length;
}

/** A section's Actions tab: what to do here, how far along you are, and what it raises. */
export async function SectionActions({
  projectId,
  sources,
  goal,
  score,
}: {
  projectId: string;
  sources: readonly ActionSource[];
  /** What doing these improves, in a few words: "your visibility score". */
  goal: string;
  score?: { label: string; value: number } | null;
}) {
  const all = (await projectActions(projectId)).filter((a) => inSources(a, sources));
  const open = all.filter((a) => a.status === "open");
  const done = all.filter((a) => a.status === "done");
  const ignored = all.filter((a) => a.status === "ignored");
  const live = open.length + done.length;

  return (
    <div className="flex flex-col gap-5">
      <section className="card flex flex-wrap items-center gap-5 px-5 py-4">
        {score && <ScoreRing value={score.value} size={64} label={score.label} />}
        <div className="min-w-[220px] flex-1">
          <p className="text-sm">
            {open.length ? (
              <>
                <span className="font-semibold">{open.length} to do</span> to raise {goal}. Start
                with the ones marked high impact.
              </>
            ) : live ? (
              <>Everything here is done. New ones appear when Signalyst checks again.</>
            ) : (
              <>No actions here yet. They appear as Signalyst reads your data.</>
            )}
          </p>
          {live > 0 && (
            <div className="mt-2 flex items-center gap-3">
              <div className="flex-1">
                <Meter value={done.length} max={live} tone="good" />
              </div>
              <span className="num text-xs text-text-2">
                {done.length} of {live} done
              </span>
            </div>
          )}
        </div>
        <Link
          href={`/p/${projectId}/actions`}
          className="text-xs text-brand hover:underline"
          title="Every action from every section"
        >
          All actions →
        </Link>
      </section>

      <GroupedActions items={open} projectId={projectId} />

      {done.length + ignored.length > 0 && (
        <section className="card overflow-hidden">
          <div className="flex items-center gap-2 border-b border-border px-4 py-2.5 text-xs font-medium tracking-wide text-text-2 uppercase">
            <CheckCircle2 size={13} /> Done {done.length}
            {ignored.length > 0 && (
              <span className="inline-flex items-center gap-1">
                · <Ban size={11} /> Ignored {ignored.length}
              </span>
            )}
          </div>
          <More count={done.length + ignored.length}>
            <ul className="divide-y divide-border">
              {[...done, ...ignored].map((a) => (
                <ActionRow key={a.k} a={a} projectId={projectId} />
              ))}
            </ul>
          </More>
        </section>
      )}
    </div>
  );
}
