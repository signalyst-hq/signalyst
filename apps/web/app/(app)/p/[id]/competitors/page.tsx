import { listCompetitors } from "@signalyst/db";
import { Plus } from "lucide-react";
import Link from "next/link";
import { labelChangesAction } from "@/app/actions";
import { openActionCount, SectionActions } from "@/components/action-list";
import { AutoRefresh } from "@/components/auto-refresh";
import { AddCompetitorForm } from "@/components/competitor-form";
import { FoundCompetitors } from "@/components/found-competitors";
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
import { sample } from "@/lib/sample";
import { competitorSample } from "@/lib/sample-competitors";
import { SECTION_BY_KEY } from "@/lib/sections";
import { db, projectOr404 } from "@/lib/server";

const TABS = [
  { id: "compare", label: "Compare" },
  { id: "competitors", label: "Competitors" },
  { id: "changes", label: "Monitoring" },
  { id: "actions", label: "Actions" },
] as const;

export default async function CompetitorsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string; show?: string; d?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const project = await projectOr404(id);
  const tab = pickTab(TABS, sp.tab);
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
            { id: "changes", label: "Changes", badge: `${s.competitors.stories.length} new` },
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

  const [data, openN] = await Promise.all([
    loadCompetitors(project.id),
    openActionCount(project.id, ["competitors"]),
  ]);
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
          { id: "compare", label: "Compare" },
          { id: "competitors", label: "Competitors", badge: String(data.rivals.length) },
          {
            id: "changes",
            label: "Monitoring",
            badge: data.feed.length ? String(data.feed.length) : undefined,
          },
          { id: "actions", label: "Actions", badge: openN ? String(openN) : undefined },
        ]}
      />
      {tab === "actions" && (
        <SectionActions
          projectId={project.id}
          sources={["competitors"]}
          goal="your position against each competitor: answers to their moves and the gaps they expose"
        />
      )}
      {tab === "compare" && <RivalBoard p={project} />}
      {tab === "competitors" && (
        <>
          {found}
          <GridTabReal data={data} projectId={project.id} />
        </>
      )}
      {tab === "changes" && (
        <>
          <LabelBar p={project} d={sp.d} />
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
        <Link href={`/p/${p.id}/brief`} className="btn btn-secondary btn-sm">
          Weekly brief
        </Link>
      </div>
    </section>
  );
}
