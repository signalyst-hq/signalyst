import { METRICS, type MetricKey } from "@signalyst/shared";
import { Sparkles } from "lucide-react";
import Link from "next/link";
import { TrendChart } from "@/components/charts";
import { EventList } from "@/components/growth";
import {
  Card,
  ConnectEmpty,
  KpiGrid,
  KpiTile,
  PageHeader,
  ShareBars,
  SOURCE_NAMES,
} from "@/components/ui";
import { breakdown, bucket, connectedSources, eventMarkers, kpis } from "@/lib/data";
import type { projectPage } from "@/lib/page";
import { platformLabel } from "@/lib/platform";

export interface BreakdownDef {
  title: string;
  source: string;
  metric: MetricKey;
  dim: string;
  /** Rows to show (default 8). */
  limit?: number;
  /** Span the full width. */
  full?: boolean;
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
  const { project, p, compare, compareLabel, range, query, sp } = ctx;
  const base = `/p/${project.id}${def.path}`;
  const sources = await connectedSources(project.id);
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
    kpis(project.id, def.metrics, p),
    eventMarkers(project.id, p),
  ]);
  const cards = raw.map((k) => ({ ...k, label: def.labels?.[k.metric] ?? k.label }));
  const selected = cards.find((k) => k.metric === sp.m) ?? cards[0];
  const tables = await Promise.all(
    (def.breakdowns ?? [])
      .filter((b) => sources.has(b.source))
      .map(async (b) => ({
        ...b,
        rows: (await breakdown(project.id, b.source, b.metric, b.dim, p, b.limit)).map((r) =>
          b.dim === "platform" ? { ...r, label: platformLabel(r.label) } : r,
        ),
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
      {cards.length === 0 ? (
        <div className="card px-6 py-12 text-center text-sm text-text-2">
          No numbers for {range.label.toLowerCase()} yet.{" "}
          {[...sources]
            .filter((x) => def.needs.includes(x))
            .map((x) => SOURCE_NAMES[x] ?? x)
            .join(", ")}{" "}
          is connected and synced; numbers show up once it records activity (a new GA4 tag can take
          a day or two).
        </div>
      ) : (
        <>
          <KpiGrid cols={cards.length === 3 ? 3 : 4}>
            {cards.map((k) => (
              <KpiTile
                key={k.metric}
                kpi={k}
                currency={project.currency}
                compareLabel={compareLabel}
                href={link(k.metric)}
                selected={k.metric === selected?.metric}
              />
            ))}
          </KpiGrid>
          {selected && (
            <Card
              title={selected.label}
              subtitle={`${SOURCE_NAMES[selected.source] ?? selected.source} · ${range.label}${
                compare ? " · dashed line = previous period" : ""
              }`}
              action={
                <Link href={`/p/${project.id}/ask`} className="btn btn-secondary btn-sm">
                  <Sparkles size={13} className="text-brand" /> Explain this
                </Link>
              }
              bodyClass="px-2 pt-4 pb-2"
            >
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
            .map((t) => (
              <Card
                key={t.title}
                className={t.full ? "lg:col-span-2" : undefined}
                title={t.title}
                subtitle={`${SOURCE_NAMES[t.source] ?? t.source} · ${METRICS[t.metric].label.toLowerCase()} · ${range.label.toLowerCase()}`}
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
