import { listConnections } from "@signalyst/db";
import { METRICS, type MetricKey } from "@signalyst/shared";
import { ExternalLink, Sparkles } from "lucide-react";
import Link from "next/link";
import { TrendChart } from "@/components/charts";
import { EventList } from "@/components/growth";
import { NoData, sourcesForMetric } from "@/components/no-data";
import {
  Card,
  ConnectEmpty,
  KpiGrid,
  KpiTile,
  PageHeader,
  ShareBars,
  SOURCE_NAMES,
} from "@/components/ui";
import {
  breakdown,
  bucket,
  connectedSources,
  eventMarkers,
  kpis,
  metricSourceOptions,
  metricWithPrevious,
} from "@/lib/data";
import { deepLink, type Report, reportForDim } from "@/lib/deep-links";
import type { projectPage } from "@/lib/page";
import { type PlatformId, platformId, platformLabel, WEB_ONLY } from "@/lib/platform";
import { db } from "@/lib/server";

export interface BreakdownDef {
  title: string;
  source: string;
  metric: MetricKey;
  dim: string;
  /** Rows to show (default 8). */
  limit?: number;
  /** Span the full width. */
  full?: boolean;
  /** Cards with the same topic are the same data from different tools: only the first with rows shows. */
  topic?: string;
}

export interface MetricPageDef {
  path: string;
  title: string;
  description: string;
  needs: string[];
  emptyTitle: string;
  emptyBody: string;
  metrics: MetricKey[];
  /** Friendlier names for some metrics on this page. */
  labels?: Partial<Record<MetricKey, string>>;
  breakdowns?: BreakdownDef[];
}

type Ctx = Awaited<ReturnType<typeof projectPage>>;

export async function MetricPage({
  ctx,
  def,
  children,
  top,
}: {
  ctx: Ctx;
  def: MetricPageDef;
  children?: React.ReactNode;
  /** Shown right under the header (also when nothing is connected yet). */
  top?: React.ReactNode;
}) {
  const { project, p, compare, compareLabel, range, query, sp, platform } = ctx;
  const base = `/p/${project.id}${def.path}`;
  const sources = await connectedSources(project.id);
  const accounts = new Map(
    (await listConnections(db(), project.id)).map((c) => [c.source, c.accountRef]),
  );
  const openIn = (source: string, report: Report, cls = "btn btn-ghost btn-sm") => {
    const l = deepLink(source, accounts.get(source), report);
    return l ? (
      <a href={l.url} target="_blank" rel="noreferrer" className={cls}>
        {l.label} <ExternalLink size={12} />
      </a>
    ) : null;
  };
  if (!def.needs.some((s) => sources.has(s)))
    return (
      <>
        <PageHeader title={def.title} description={def.description} />
        {top && <div className="mb-5">{top}</div>}
        <ConnectEmpty
          title={def.emptyTitle}
          body={def.emptyBody}
          sources={def.needs}
          projectId={project.id}
        />
      </>
    );

  const [raw, markers] = await Promise.all([
    kpis(project.id, def.metrics, p, platform),
    eventMarkers(project.id, p),
  ]);
  const options = await metricSourceOptions(project.id);
  // One tile per metric: the usual tool, or the one picked with ?src= for the selected metric.
  const pick = sp.src && sp.m ? sp.src : undefined;
  const overridden =
    pick && options.get(sp.m as MetricKey)?.includes(pick)
      ? await metricWithPrevious(project.id, sp.m as MetricKey, p, platform, pick)
      : null;
  const cards = raw
    .map((k) => (overridden && k.metric === overridden.metric ? overridden : k))
    .map((k) => ({ ...k, label: def.labels?.[k.metric] ?? k.label }));
  // Metrics with no numbers still get a tile that opens and explains why.
  const missing = def.metrics.filter((m) => !cards.some((k) => k.metric === m));
  const selectedMissing =
    missing.find((m) => m === sp.m) ?? (cards.length === 0 ? missing[0] : undefined);
  const selected = selectedMissing ? undefined : (cards.find((k) => k.metric === sp.m) ?? cards[0]);
  const tables = await Promise.all(
    (def.breakdowns ?? [])
      .filter((b) => sources.has(b.source))
      .map(async (b) => ({
        ...b,
        ...(await platformRows(project.id, b, p, platform)),
      })),
  );
  const link = (metric: string) => {
    const q = new URLSearchParams(query);
    if (sp.tab) q.set("tab", sp.tab);
    q.set("m", metric);
    return `${base}?${q}`;
  };
  const kind = selected && METRICS[selected.metric].kind === "level" ? "area" : "bar";

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title={def.title} description={def.description} />
      {top}
      {cards.length === 0 && !missing.length ? null : (
        <>
          <KpiGrid cols={def.metrics.length === 3 ? 3 : 4}>
            {cards.map((k) => (
              <KpiTile
                key={k.metric}
                kpi={k}
                currency={project.currency}
                compareLabel={compareLabel}
                href={link(k.metric)}
                selected={k.metric === selected?.metric}
                source
              />
            ))}
            {missing.map((m) => (
              <Link
                key={m}
                href={link(m)}
                scroll={false}
                className={`relative block bg-surface px-5 py-4 hover:bg-muted/50 ${
                  m === selectedMissing
                    ? "after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-brand"
                    : ""
                }`}
              >
                <span className="text-sm text-text-2">{def.labels?.[m] ?? METRICS[m].label}</span>
                <span className="num mt-1 block text-2xl font-semibold text-text-2">—</span>
                <span className="text-xs text-text-2">No data yet · see why</span>
              </Link>
            ))}
          </KpiGrid>
          {selectedMissing && (
            <NoData
              project={project}
              sources={sourcesForMetric(selectedMissing, def.needs)}
              from={p.from}
              title={`No ${(def.labels?.[selectedMissing] ?? METRICS[selectedMissing].label).toLowerCase()} for ${range.label.toLowerCase()}`}
            />
          )}
          {selected && (
            <Card
              title={selected.label}
              subtitle={`${SOURCE_NAMES[selected.source] ?? selected.source} · ${range.label}${
                platform ? ` · ${selected.scopeNote ?? platformLabel(platform)}` : ""
              }${compare ? " · dashed line = previous period" : ""}`}
              action={
                <span className="flex items-center gap-1">
                  {(options.get(selected.metric)?.length ?? 0) > 1 && (
                    <span className="mr-1 flex items-center gap-0.5 rounded-md bg-muted p-0.5 text-xs">
                      {options.get(selected.metric)?.map((s) => {
                        const q = new URLSearchParams(query);
                        if (sp.tab) q.set("tab", sp.tab);
                        q.set("m", selected.metric);
                        q.set("src", s);
                        return (
                          <Link
                            key={s}
                            href={`${base}?${q}`}
                            scroll={false}
                            className={`rounded px-2 py-0.5 ${
                              s === selected.source
                                ? "bg-surface font-medium shadow-sm"
                                : "text-text-2"
                            }`}
                          >
                            {SOURCE_NAMES[s] ?? s}
                          </Link>
                        );
                      })}
                    </span>
                  )}
                  {openIn(selected.source, "home")}
                  <Link href={`/p/${project.id}/ask`} className="btn btn-secondary btn-sm">
                    <Sparkles size={13} className="text-brand" /> Explain this
                  </Link>
                </span>
              }
              bodyClass="px-2 pt-4 pb-2"
            >
              {(() => {
                // A handful of events reads better as a sentence than as a near-empty chart.
                const active = selected.points.filter((pt) => pt.value > 0);
                const tiny =
                  METRICS[selected.metric].kind === "flow" &&
                  selected.unit === "count" &&
                  selected.current > 0 &&
                  selected.current < 25;
                if (!tiny)
                  return (
                    <TrendChart
                      id={`main-${selected.metric}`}
                      data={bucket(selected.points, selected.metric)}
                      kind={kind}
                      unit={selected.unit}
                      currency={project.currency}
                      compare={compare}
                      markers={markers}
                      height={300}
                    />
                  );
                const first = active[0]?.date;
                return (
                  <p className="px-3 py-6 text-[15px] leading-relaxed">
                    <span className="num font-semibold">{Math.round(selected.current)}</span>{" "}
                    {selected.label.toLowerCase()} in{" "}
                    {range.label.toLowerCase().replace("last ", "the last ")}
                    {active.length > 0 &&
                      `, on ${active.length} day${active.length === 1 ? "" : "s"}${first ? `, all since ${first.slice(5).replace("-", "/")}` : ""}`}
                    {selected.previous > 0
                      ? ` (${Math.round(selected.previous)} the period before).`
                      : " (none the period before)."}{" "}
                    <span className="text-text-2">A chart is shown once there's more to draw.</span>
                  </p>
                );
              })()}
              <div className="-mx-2 -mb-2 mt-2">
                <EventList events={markers} />
              </div>
            </Card>
          )}
        </>
      )}
      {tables.length > 0 && (
        <section className="grid gap-5 lg:grid-cols-2">
          {tables
            .filter((t) => t.rows.length > 0)
            .filter((t, i, all) => !t.topic || all.findIndex((x) => x.topic === t.topic) === i)
            .map((t) => (
              <Card
                key={t.title}
                className={t.full ? "lg:col-span-2" : undefined}
                title={t.title}
                subtitle={`${SOURCE_NAMES[t.source] ?? t.source} · ${METRICS[t.metric].label.toLowerCase()} · ${range.label.toLowerCase()}${t.note ? ` · ${t.note}` : ""}`}
                action={openIn(t.source, reportForDim(t.dim))}
                bodyClass="px-2 py-2"
              >
                <ShareBars
                  rows={t.rows}
                  unit={METRICS[t.metric].unit}
                  currency={project.currency}
                />
              </Card>
            ))}
        </section>
      )}
      {children}
    </div>
  );
}

/**
 * A breakdown table for the chosen platform: Amplitude events come from their
 * per-platform split, web-only sources show for Web only, and anything else is
 * shown for all platforms with a note.
 */
async function platformRows(
  projectId: string,
  b: BreakdownDef,
  p: Awaited<ReturnType<typeof projectPage>>["p"],
  platform?: PlatformId,
): Promise<{ rows: { label: string; value: number }[]; note?: string }> {
  const plain = async () =>
    (await breakdown(projectId, b.source, b.metric, b.dim, p, b.limit)).map((r) =>
      b.dim === "platform" ? { ...r, label: platformLabel(r.label) } : r,
    );
  if (!platform) return { rows: await plain() };
  if (b.dim === "platform") {
    const rows = (await plain()).filter((r) => platformLabel(r.label) === platformLabel(platform));
    return { rows };
  }
  if (WEB_ONLY.has(b.source))
    return platform === "web" ? { rows: await plain() } : { rows: [], note: "web only" };
  if (b.source === "amplitude" && b.metric === "product.events" && b.dim === "event") {
    const all = await breakdown(
      projectId,
      "amplitude",
      "product.events",
      "event_platform",
      p,
      2000,
    );
    const byEvent = new Map<string, number>();
    for (const r of all) {
      const cut = r.label.lastIndexOf("|");
      if (platformId(r.label.slice(cut + 1)) !== platform) continue;
      const name = r.label.slice(0, cut);
      byEvent.set(name, (byEvent.get(name) ?? 0) + r.value);
    }
    if (all.length)
      return {
        rows: [...byEvent]
          .map(([label, value]) => ({ label, value }))
          .sort((x, y) => y.value - x.value)
          .slice(0, b.limit ?? 8),
      };
  }
  return { rows: await plain(), note: "all platforms" };
}
