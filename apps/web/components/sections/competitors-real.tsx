/** Competitors for a real project: the same three tabs and profile, from what Signalyst has collected. */
import { competitorFeed, competitorSeries, listCompetitors, recentSignals } from "@signalyst/db";
import { addDays, todayIso } from "@signalyst/shared";
import { Info, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { cache } from "react";
import { removeCompetitorAction } from "@/app/actions";
import { CompareChart, type CompareSeries } from "@/components/charts";
import { AddCompetitorForm } from "@/components/competitor-form";
import { CompetitorMove } from "@/components/growth";
import { CompetitorGrid, LogoTile } from "@/components/sections/competitors";
import { Delta, Panel, Table } from "@/components/viz";
import { weeklyVisits } from "@/lib/data";
import { formatNumber, shortDate } from "@/lib/format";
import { db } from "@/lib/server";

const sum4 = (rows: { value: number }[], from = -4, to?: number) =>
  rows.slice(from, to).reduce((a, r) => a + r.value, 0);

function pct(now: number, before: number) {
  return before ? ((now - before) / before) * 100 : 0;
}

export const loadCompetitors = cache(async (projectId: string) => {
  const since = addDays(todayIso(), -182);
  const rivals = await listCompetitors(db(), projectId);
  const [feed, mentions, rows] = await Promise.all([
    competitorFeed(db(), projectId, addDays(todayIso(), -90), 100),
    recentSignals(db(), projectId, 6),
    Promise.all(
      rivals.map(async (r) => {
        const [traffic, jobs, price] = await Promise.all([
          competitorSeries(db(), r.id, "traffic.estimate", since),
          competitorSeries(db(), r.id, "jobs.open", since),
          competitorSeries(db(), r.id, "price.entry", since),
        ]);
        return { ...r, traffic, jobs, price };
      }),
    ),
  ]);
  const dates = rows[0]?.traffic.map((t) => t.date) ?? [];
  const you = await weeklyVisits(projectId, dates);
  return { rivals: rows, feed, mentions, you };
});

type Loaded = Awaited<ReturnType<typeof loadCompetitors>>;

export function NoCompetitors({ projectId }: { projectId: string }) {
  return (
    <div className="card px-6 py-10">
      <div className="mx-auto max-w-lg text-center">
        <h2 className="text-lg font-semibold">Who do you compete with?</h2>
        <p className="mt-1 mb-6 text-sm text-text-2">
          Add 3 to 5. Signalyst watches their pricing, launches, hiring and website from public
          sources, and puts their moves next to your own numbers.
        </p>
      </div>
      <div className="mx-auto max-w-xl">
        <AddCompetitorForm projectId={projectId} />
      </div>
    </div>
  );
}

function SourcesNote() {
  return (
    <p className="mt-4 flex items-start gap-2 text-xs leading-relaxed text-text-2">
      <Info size={13} className="mt-0.5 shrink-0" />
      Competitor visits are estimates (optional Similarweb or Semrush key). Prices, launches, hiring
      and page changes come from their public pages, job boards, Product Hunt and Hacker News. Their
      private analytics and revenue are never visible.
    </p>
  );
}

export function CompareTabReal({ data, projectName }: { data: Loaded; projectName: string }) {
  const series: CompareSeries[] = [
    ...(data.you.length ? [{ name: `${projectName} (you)`, points: data.you, you: true }] : []),
    ...data.rivals
      .filter((r) => r.traffic.length)
      .map((r) => ({ name: r.name, points: r.traffic })),
  ];
  const visits = (pts: { value: number }[], est: boolean) =>
    pts.length ? (
      <span className="inline-flex items-center justify-end gap-2">
        {est ? "~" : ""}
        {formatNumber(sum4(pts), true)}
        {sum4(pts, -8, -4) > 0 && <Delta pct={pct(sum4(pts), sum4(pts, -8, -4))} />}
      </span>
    ) : (
      "—"
    );
  const hasVisits = data.rivals.some((r) => r.traffic.some((t) => t.value));
  return (
    <>
      <Panel
        title="Scoreboard"
        sub={
          hasVisits
            ? "Last 4 weeks · visits are estimates for them, exact for you"
            : "Prices, open roles and latest moves from their public pages"
        }
      >
        <Table
          head={
            hasVisits
              ? ["Company", "Visits (4 weeks)", "Cheapest paid plan", "Open roles", "Latest move"]
              : ["Company", "Cheapest paid plan", "Open roles", "Latest move"]
          }
          widths={hasVisits ? [24, 18, 18, 14, 26] : [26, 18, 14, 42]}
          rows={data.rivals.map((r) => {
            const latest = data.feed.find((m) => m.competitorId === r.id);
            const price = r.price.at(-1)?.value;
            return [
              <span key="n" className="inline-flex items-center gap-2">
                <LogoTile name={r.name} size={22} domain={r.domain} />
                {r.name}
              </span>,
              ...(hasVisits ? [visits(r.traffic, true)] : []),
              price != null ? `$${price}/mo` : "—",
              r.jobs.at(-1)?.value ?? "—",
              <span key="m" className="line-clamp-1 text-left">
                {latest?.title ?? "No moves found yet"}
              </span>,
            ];
          })}
        />
      </Panel>
      {series.length > 0 && (
        <Panel className="mt-4" title="Weekly visits" sub="You (exact) vs them (estimates)">
          <CompareChart series={series} height={240} />
        </Panel>
      )}
      <SourcesNote />
    </>
  );
}

export function GridTabReal({
  data,
  projectId,
  badge,
}: {
  data: Loaded;
  projectId: string;
  /** Per-competitor badge from plugins (Enterprise: rating trend). */
  badge?: (competitorId: string) => React.ReactNode;
}) {
  return (
    <>
      <CompetitorGrid
        cards={data.rivals.map((r) => {
          const latest = data.feed.find((m) => m.competitorId === r.id);
          const price = r.price.at(-1)?.value;
          return {
            href: `/p/${projectId}/competitors/${r.id}`,
            name: r.name,
            domain: r.domain,
            real: true,
            line:
              latest?.note ?? "Signalyst checks their site, pricing, jobs and mentions every day.",
            stats: [
              {
                value: r.traffic.length ? `~${formatNumber(sum4(r.traffic), true)}` : "—",
                label: "visits / 4 wks",
              },
              { value: price != null ? `$${price}` : "—", label: "entry price" },
              { value: String(r.jobs.at(-1)?.value ?? "—"), label: "open roles" },
              {
                value: String(data.feed.filter((m) => m.competitorId === r.id).length),
                label: "moves, 90 days",
              },
            ],
            lastMove: latest ? `${latest.title} · ${shortDate(latest.occurredAt)}` : undefined,
            badge: badge?.(r.id),
          };
        })}
        add={
          <section className="card flex flex-col justify-center gap-3 border-dashed px-5 py-5">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <Plus size={16} /> Add a competitor
            </div>
            <AddCompetitorForm projectId={projectId} />
          </section>
        }
      />
      <SourcesNote />
    </>
  );
}

export function ChangesTabReal({
  data,
  projectId,
  all,
}: {
  data: Loaded;
  projectId: string;
  all: boolean;
}) {
  const moves = all ? data.feed : data.feed.filter((m) => m.importance !== "low");
  const q = (show: boolean) => `/p/${projectId}/competitors?tab=changes${show ? "&show=all" : ""}`;
  return (
    <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
      <Panel
        title="What they changed"
        sub="Last 90 days"
        right={
          <div className="inline-flex rounded-lg border border-border bg-muted p-0.5 text-xs">
            <Link
              href={q(false)}
              className={`rounded-md px-2.5 py-1 ${!all ? "bg-surface font-medium shadow-sm" : "text-text-2"}`}
            >
              Important
            </Link>
            <Link
              href={q(true)}
              className={`rounded-md px-2.5 py-1 ${all ? "bg-surface font-medium shadow-sm" : "text-text-2"}`}
            >
              All
            </Link>
          </div>
        }
      >
        {moves.length === 0 ? (
          <p className="py-6 text-center text-sm text-text-2">
            Nothing yet. Moves show up here as Signalyst spots them.
          </p>
        ) : (
          <div className="flex flex-col gap-5">
            {moves.map((m) => (
              <CompetitorMove key={m.id} move={m} />
            ))}
          </div>
        )}
      </Panel>
      <Panel title="People talking about you" sub="Hacker News">
        {data.mentions.length === 0 ? (
          <p className="text-sm text-text-2">No mentions found yet.</p>
        ) : (
          <ul className="divide-y divide-border">
            {data.mentions.map((s) => (
              <li key={s.id} className="py-2.5">
                <a
                  href={s.url ?? "#"}
                  target="_blank"
                  rel="noreferrer"
                  className="line-clamp-1 text-sm hover:text-brand"
                >
                  {s.title}
                </a>
                <div className="num mt-0.5 text-xs text-text-2">
                  {s.score ? `${s.score} points · ` : ""}
                  {shortDate(s.occurredAt)}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}

export function ProfileReal({
  data,
  competitorId,
  projectId,
  projectName,
}: {
  data: Loaded;
  competitorId: string;
  projectId: string;
  projectName: string;
}) {
  const r = data.rivals.find((x) => x.id === competitorId);
  if (!r) return null;
  const moves = data.feed.filter((m) => m.competitorId === r.id);
  const price = r.price.at(-1)?.value;
  const series: CompareSeries[] = [
    ...(data.you.length ? [{ name: `${projectName} (you)`, points: data.you, you: true }] : []),
    ...(r.traffic.length ? [{ name: r.name, points: r.traffic }] : []),
  ];
  const stats = [
    {
      label: "Visits, 4 weeks",
      value: r.traffic.length ? `~${formatNumber(sum4(r.traffic), true)}` : "—",
    },
    { label: "Cheapest paid plan", value: price != null ? `$${price}/mo` : "—" },
    { label: "Open roles", value: String(r.jobs.at(-1)?.value ?? "—") },
    { label: "Moves, 90 days", value: String(moves.length) },
  ];
  return (
    <div className="flex flex-col gap-4">
      <section className="card flex flex-wrap items-center gap-5 px-6 py-5">
        <LogoTile name={r.name} size={64} domain={r.domain} />
        <div className="min-w-[240px] flex-1">
          <h2 className="text-2xl font-semibold tracking-tight">{r.name}</h2>
          <a
            href={`https://${r.domain}`}
            target="_blank"
            rel="noreferrer"
            className="text-sm text-brand hover:underline"
          >
            {r.domain}
          </a>
          <div className="mt-1 text-[13px] text-text-2">
            Watching since {shortDate(r.createdAt)}
          </div>
        </div>
        <form action={removeCompetitorAction}>
          <input type="hidden" name="projectId" value={projectId} />
          <input type="hidden" name="competitorId" value={r.id} />
          <button type="submit" className="btn btn-ghost hover:!text-bad">
            <Trash2 size={14} /> Stop watching
          </button>
        </form>
      </section>
      <section className="card overflow-hidden">
        <div className="grid grid-cols-2 gap-px bg-border lg:grid-cols-4">
          {stats.map((st) => (
            <div key={st.label} className="bg-surface px-5 py-4">
              <div className="text-[13px] font-medium text-text-2">{st.label}</div>
              <div className="num mt-1 text-2xl font-semibold tracking-tight">{st.value}</div>
            </div>
          ))}
        </div>
      </section>
      <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        <Panel title="What they changed" sub="Last 90 days">
          {moves.length === 0 ? (
            <p className="py-6 text-center text-sm text-text-2">
              Nothing yet. Changes show up here as Signalyst spots them.
            </p>
          ) : (
            <div className="flex flex-col gap-5">
              {moves.map((m) => (
                <CompetitorMove key={m.id} move={m} />
              ))}
            </div>
          )}
        </Panel>
        <Panel title="Weekly visits" sub="You (exact) vs them (estimate)">
          {series.length ? (
            <CompareChart series={series} height={220} />
          ) : (
            <p className="py-6 text-center text-sm text-text-2">
              Visit estimates need a Similarweb or Semrush key.
            </p>
          )}
        </Panel>
      </div>
      <SourcesNote />
    </div>
  );
}
