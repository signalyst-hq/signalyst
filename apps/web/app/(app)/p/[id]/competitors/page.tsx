import { listCompetitors } from "@signalyst/db";
import { SCOPES } from "@signalyst/shared";
import { Plus } from "lucide-react";
import Link from "next/link";
import { checkPagesAction, labelChangesAction, saveWatchScopesAction } from "@/app/actions";
import { AutoRefresh } from "@/components/auto-refresh";
import { AddCompetitorForm } from "@/components/competitor-form";
import { FoundCompetitors } from "@/components/found-competitors";
import { GapTab } from "@/components/gap";
import { LockedFeature } from "@/components/locked-feature";
import { LockedInline } from "@/components/locked-inline";
import { MonitoringFeed, RivalBoard } from "@/components/rivals";
import {
  ChangesTab,
  CompareTab,
  CompetitorGrid,
  SuggestedStrip,
} from "@/components/sections/competitors";
import {
  GridTabReal,
  loadCompetitors,
  NoCompetitors,
} from "@/components/sections/competitors-real";
import { pickTab, Tabs } from "@/components/tabs";
import { Lead } from "@/components/viz";
import { eventLabels, labelsState } from "@/lib/decisions";
import { ago } from "@/lib/format";
import { pageWatchState, watchScopes, watchStats } from "@/lib/page-watch";
import {
  changeLogEntries,
  changeLogTops,
  competitorBadges,
  competitorTabs,
  lockedFeature,
} from "@/lib/plugins";
import { sample } from "@/lib/sample";
import { competitorSample } from "@/lib/sample-competitors";
import { SECTION_BY_KEY } from "@/lib/sections";
import { db, projectOr404 } from "@/lib/server";

const TABS = [
  { id: "gap", label: "Gap" },
  { id: "compare", label: "Compare" },
  { id: "battlecards", label: "Battlecards" },
  { id: "competitors", label: "Competitors" },
  { id: "changes", label: "Change log" },
] as const;

export default async function CompetitorsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string; show?: string; d?: string; c?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const project = await projectOr404(id);
  // The sample project has no Gap or Battlecards tab: start it on Compare.
  const tab = pickTab(
    project.demo ? TABS.filter((t) => t.id !== "gap" && t.id !== "battlecards") : TABS,
    // The old Reviews & buzz tab now lives at the top of Change log.
    sp.tab === "buzz" ? "changes" : sp.tab,
  );
  const base = `/p/${project.id}/competitors`;
  const header = (
    <>
      <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Competitors</h1>
        <Link href={`${base}?tab=competitors#add`} className="btn btn-secondary btn-sm">
          <Plus size={14} /> Add competitor
        </Link>
      </header>
      <Lead>{SECTION_BY_KEY.competitors.purpose}</Lead>
    </>
  );

  if (project.demo) {
    const s = sample();
    const c = competitorSample(s);
    const rows = await listCompetitors(db(), project.id);
    const idOf = new Map(rows.map((r) => [r.name, r.id]));
    const extra = rows.filter((r) => !c.profiles.some((p) => p.name === r.name));
    return (
      <>
        {header}
        <Tabs
          base={base}
          active={tab}
          tabs={[
            { id: "compare", label: "Compare" },
            { id: "competitors", label: "Competitors", badge: String(rows.length) },
            { id: "changes", label: "Change log", badge: `${s.competitors.stories.length} new` },
          ]}
        />
        {tab === "compare" && <CompareTab s={s} c={c} projectId={project.id} />}
        {tab === "competitors" && (
          <>
            <CompetitorGrid
              cards={[
                ...c.profiles
                  .filter((p) => idOf.has(p.name))
                  .map((p) => ({
                    href: `${base}/${idOf.get(p.name)}`,
                    name: p.name,
                    domain: p.domain,
                    line: p.line,
                    threat: p.threat,
                    stats: [
                      { value: p.card.visits, label: "visits / mo" },
                      { value: String(p.card.visibility), label: "visibility" },
                      { value: p.card.price, label: "entry price" },
                      { value: String(p.card.roles), label: "open roles" },
                    ],
                    trend: p.card.trend,
                    lastMove: p.card.lastMove,
                  })),
                ...extra.map((r) => ({
                  href: `${base}/${r.id}`,
                  name: r.name,
                  domain: r.domain,
                  line: "Just added. First checks run within a day.",
                  stats: [
                    { value: "—", label: "visits / mo" },
                    { value: "—", label: "visibility" },
                    { value: "—", label: "entry price" },
                    { value: "—", label: "open roles" },
                  ],
                })),
              ]}
              add={
                <section
                  id="add"
                  className="card flex flex-col justify-center gap-3 border-dashed px-5 py-5"
                >
                  <div className="flex items-center gap-2 text-sm font-semibold">
                    <Plus size={16} /> Add a competitor
                  </div>
                  <AddCompetitorForm projectId={project.id} />
                </section>
              }
            />
            <SuggestedStrip c={c} />
          </>
        )}
        {tab === "changes" && <ChangesTab s={s} />}
      </>
    );
  }

  const data = await loadCompetitors(project.id);
  // Battlecards come from a plugin (Enterprise); without it the tab shows a locked screen.
  const battle = competitorTabs(project.workspaceId).find((t) => t.id === "battlecards");
  const battleLocked = lockedFeature("battlecards");
  // Reviews & buzz (Enterprise): graphs at the top of Change log, review changes in its timeline.
  const logTops = changeLogTops();
  const buzzLocked = lockedFeature("reviews-buzz");
  const badges = competitorBadges();
  const found = <FoundCompetitors project={project} />;
  if (data.rivals.length === 0)
    return (
      <>
        {header}
        {found}
        <NoCompetitors projectId={project.id} />
      </>
    );
  return (
    <>
      {header}
      <Tabs
        base={base}
        active={tab}
        tabs={[
          { id: "gap", label: "Gap" },
          { id: "compare", label: "Compare" },
          {
            id: "battlecards",
            label: "Battlecards",
            badge: battle ? undefined : battleLocked ? "Enterprise" : undefined,
          },
          { id: "competitors", label: "Competitors list", badge: String(data.rivals.length) },
          {
            id: "changes",
            label: "Change log",
            badge: data.feed.length ? String(data.feed.length) : undefined,
          },
        ]}
      />
      {tab === "gap" && <GapTab p={project} cid={sp.c} />}
      {tab === "battlecards" &&
        (battle ? (
          (battle.render({
            project,
            searchParams: sp as Record<string, string | undefined>,
          }) as React.ReactNode)
        ) : battleLocked ? (
          <LockedFeature feature={battleLocked} />
        ) : null)}
      {tab === "compare" && <RivalBoard p={project} />}
      {tab === "competitors" && (
        <>
          {found}
          <GridTabReal
            data={data}
            projectId={project.id}
            badge={
              badges.length
                ? (cid) =>
                    badges.map((b, i) => (
                      <span key={i}>{b({ project, competitorId: cid }) as React.ReactNode}</span>
                    ))
                : undefined
            }
          />
        </>
      )}
      {tab === "changes" && (
        <>
          {logTops.map((top, i) => (
            <div key={i} className="mb-5">
              {
                top({
                  project,
                  searchParams: sp as Record<string, string | undefined>,
                }) as React.ReactNode
              }
            </div>
          ))}
          {logTops.length === 0 && buzzLocked && (
            <div className="mb-5">
              <LockedInline
                feature={buzzLocked}
                text="Review and rating graphs (you vs competitors) and review changes in this timeline are in Signalyst Enterprise."
              />
            </div>
          )}
          <PluginChanges p={project} />
          <LabelBar p={project} d={sp.d} />
          <PageWatchCard p={project} />
          <section className="card px-5 py-5">
            <MonitoringFeed p={project} decision={sp.d} />
          </section>
        </>
      )}
    </>
  );
}

/** Label changes with AI, filter by decision, and open the weekly brief. */
async function LabelBar({
  p,
  d,
}: {
  p: { id: string; workspaceId: string; name: string; url: string | null; currency: string };
  d?: string;
}) {
  const [labels, state] = await Promise.all([eventLabels(p), labelsState(p)]);
  const all = Object.values(labels);
  const n = (x: string) => all.filter((l) => l.d === x).length;
  const on = state?.status === "running";
  const base = `/p/${p.id}/competitors?tab=changes`;
  const chip = (id: string | undefined, label: string) => (
    <Link
      key={label}
      href={id ? `${base}&d=${id}` : base}
      scroll={false}
      className={`rounded-full border px-2.5 py-1 text-xs ${d === id ? "border-brand bg-brand/10 font-medium" : "border-border text-text-2 hover:text-text"}`}
    >
      {label}
    </Link>
  );
  return (
    <section className="card flex flex-wrap items-center justify-between gap-3 px-4 py-3">
      {on && <AutoRefresh every={5000} />}
      <div className="flex flex-wrap items-center gap-1.5">
        {chip(undefined, "All")}
        {chip("act", `Act this week ${n("act")}`)}
        {chip("watch", `Watch ${n("watch")}`)}
        {chip("ignore", `Ignore ${n("ignore")}`)}
      </div>
      <div className="flex items-center gap-2">
        <span className="text-xs text-text-2">
          {on
            ? "Labelling…"
            : state?.finishedAt
              ? `Labelled ${ago(state.finishedAt)}`
              : "Not labelled yet"}
        </span>
        <form action={labelChangesAction}>
          <input type="hidden" name="projectId" value={p.id} />
          <button
            type="submit"
            className="btn btn-secondary btn-sm"
            disabled={on}
            title="One AI call: labels up to 60 new changes from the last 60 days"
          >
            Label new changes
          </button>
        </form>
        <Link href={`/p/${p.id}?tab=brief`} className="btn btn-secondary btn-sm">
          Weekly brief
        </Link>
      </div>
    </section>
  );
}

/** Page watch: per-competitor scopes, a manual check, and how much noise was dropped. */
async function PageWatchCard({
  p,
}: {
  p: { id: string; workspaceId: string; name: string; url: string | null; currency: string };
}) {
  const rivals = (await listCompetitors(db(), p.id)).slice(0, 8);
  const [stats, state, scopes] = await Promise.all([
    watchStats(p),
    pageWatchState(p),
    Promise.all(rivals.map((r) => watchScopes(p, r.id))),
  ]);
  const on = state?.status === "running";
  return (
    <details className="card px-4 py-3">
      {on && <AutoRefresh every={5000} />}
      <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 text-sm">
        <span>
          <span className="font-medium">Page watch</span>{" "}
          <span className="text-text-2">
            {on
              ? "Checking pages…"
              : stats
                ? `Last check ${ago(stats.at)}: ${stats.pages} pages, ${stats.kept} change${stats.kept === 1 ? "" : "s"} kept, ${stats.noise + stats.ignored} ignored as noise${stats.baselines ? `, ${stats.baselines} first snapshots` : ""}.`
                : "Text-only diffs of competitors' pricing, product, home, changelog and careers pages. Dates, counters, cookie banners and footers never count."}
          </span>
        </span>
        <form action={checkPagesAction}>
          <input type="hidden" name="projectId" value={p.id} />
          <button
            type="submit"
            className="btn btn-secondary btn-sm"
            disabled={on}
            title="Fetches the pages (free), then one AI call decides which real changes matter"
          >
            Check pages now
          </button>
        </form>
      </summary>
      <div className="mt-3 flex flex-col divide-y divide-border border-t border-border">
        {rivals.map((r, i) => (
          <form
            key={r.id}
            action={saveWatchScopesAction}
            className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2 text-sm"
          >
            <input type="hidden" name="projectId" value={p.id} />
            <input type="hidden" name="competitorId" value={r.id} />
            <span className="w-32 shrink-0 truncate font-medium">{r.name}</span>
            {SCOPES.map((s) => (
              <label key={s.id} className="inline-flex items-center gap-1.5 text-text-2">
                <input type="checkbox" name={s.id} defaultChecked={scopes[i]?.[s.id]} />
                {s.label}
              </label>
            ))}
            <button type="submit" className="ml-auto text-xs text-brand hover:underline">
              Save
            </button>
          </form>
        ))}
      </div>
    </details>
  );
}

/** Dated changes from plugins (Enterprise: rating and review changes per sync). */
async function PluginChanges({
  p,
}: {
  p: { id: string; workspaceId: string; name: string; url: string | null };
}) {
  const entries = (await changeLogEntries(p)).slice(0, 40);
  if (!entries.length) return null;
  return (
    <section className="card mb-5 px-5 py-4">
      <h3 className="mb-2 text-sm font-semibold">Reviews and ratings: what changed</h3>
      <ol className="flex flex-col gap-1.5 text-sm">
        {entries.map((e, i) => (
          <li key={`${e.at}-${i}`} className="flex gap-3">
            <span className="w-32 shrink-0 text-xs text-text-2">
              {new Date(e.at).toLocaleString("en-IN", {
                day: "numeric",
                month: "short",
                hour: "numeric",
                minute: "2-digit",
              })}
            </span>
            <span>
              <span className="font-medium">{e.company}</span> {e.text}
              {e.url && (
                <>
                  {" "}
                  <a
                    href={e.url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs text-brand hover:underline"
                  >
                    see
                  </a>
                </>
              )}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
