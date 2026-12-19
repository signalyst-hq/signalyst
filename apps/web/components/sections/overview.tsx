import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { OverviewSample } from "@/components/sections/grow";
import {
  Answer,
  Delta,
  Diverging,
  Legend,
  MiniLine,
  Panel,
  TONE_COLOR,
  tint,
} from "@/components/viz";
import type { Sample } from "@/lib/sample";
import { overviewSample } from "@/lib/sample-overview";
import { SECTION_BY_KEY, type SectionKey } from "@/lib/sections";

export const OVERVIEW_TABS = [
  { id: "summary", label: "Summary" },
  { id: "trends", label: "All trends" },
  { id: "moved", label: "What moved" },
  { id: "problems", label: "Problems", badge: "5" },
] as const;

function MarkerKey({ markers }: { markers: { text: string }[] }) {
  return (
    <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text-2">
      <span>Dashed lines:</span>
      {markers.map((m) => (
        <span key={m.text}>{m.text}</span>
      ))}
    </div>
  );
}

export function OverviewTabs({ s, projectId, tab }: { s: Sample; projectId: string; tab: string }) {
  if (tab === "summary") return <OverviewSample s={s} projectId={projectId} />;
  const o = overviewSample(s);
  const base = `/p/${projectId}`;

  if (tab === "trends")
    return (
      <>
        <p className="-mt-1 mb-3 text-sm text-text-2">
          Every number that matters, from every tool, on one timeline. The same events are marked on
          each chart, so you can see what moved together.
        </p>
        <MarkerKey
          markers={[{ text: "Price $58 · Hacker News thread · Google update · Deploy v2.14.0" }]}
        />
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
          {o.trends.map((t) => {
            const good = t.pct > 0 === (t.better === "up");
            const color = good ? "var(--good)" : "var(--bad)";
            return (
              <Link
                key={t.key}
                href={`${base}/${t.section}`}
                className="card block px-4 py-3.5 hover:bg-muted/40"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-[13px] font-medium text-text-2">{t.label}</div>
                    <div className="mt-0.5 flex items-baseline gap-2">
                      <span className="num text-2xl font-semibold tracking-tight">{t.value}</span>
                      <Delta pct={t.pct} better={t.better} />
                    </div>
                  </div>
                  <span className="text-[11px] text-text-2">{t.source}</span>
                </div>
                <div className="mt-2">
                  <MiniLine values={t.values} color={color} markers={o.markers} />
                </div>
                <div className="mt-1 flex justify-between text-[10px] text-text-2">
                  <span>{o.axis[0]}</span>
                  <span>{o.axis.at(-1)}</span>
                </div>
              </Link>
            );
          })}
        </div>
      </>
    );

  if (tab === "moved") {
    const sorted = [...o.moved].sort((a, b) => {
      const ga = a.pct > 0 === (a.better === "up");
      const gb = b.pct > 0 === (b.better === "up");
      return ga === gb ? Math.abs(b.pct) - Math.abs(a.pct) : ga ? 1 : -1;
    });
    const bad = sorted.filter((m) => m.pct > 0 !== (m.better === "up"));
    const good = sorted.filter((m) => m.pct > 0 === (m.better === "up"));
    const rows = (list: typeof sorted) =>
      list.map((m) => ({
        id: m.metric,
        label: m.metric,
        sub: `${m.source} · ${SECTION_BY_KEY[m.section as SectionKey].label}`,
        pct: m.pct,
        good: m.pct > 0 === (m.better === "up"),
        href: `${base}/${m.section}`,
      }));
    return (
      <>
        <Answer
          tone="warn"
          title={`${bad.length} numbers got worse, ${good.length} got better this month.`}
          sub="The worst ones share a cause: the deploy 3 days ago. The best ones come from the Hacker News thread and AI assistants."
        />
        <Panel
          className="mt-4"
          title="Got worse"
          sub="Last 28 days vs the 28 before · red means worse, whichever way it moved"
        >
          <Diverging rows={rows(bad)} />
        </Panel>
        <Panel className="mt-4" title="Got better" sub="Last 28 days vs the 28 before">
          <Diverging rows={rows(good)} />
        </Panel>
      </>
    );
  }

  // Problems
  const W = 600;
  const H = 200;
  const n = o.health.length;
  const x = (i: number) => (i / (n - 1)) * W;
  const healthPts = o.health.map((v, i) => `${x(i)},${H - ((v - 50) / 50) * H}`).join(" ");
  const maxErr = Math.max(...o.errors);
  return (
    <>
      <Answer
        tone="bad"
        title={`Health fell from ${o.healthBefore} to ${o.healthNow} in 3 days. Errors, failed payments and cancellations all rose at once.`}
        sub="One cause explains most of it: the checkout error since the last deploy."
      />
      <Panel
        className="mt-4"
        title="Everything that went wrong, on one chart"
        sub="Sentry errors, Stripe failed payments and cancellations, and the health score that combines them"
      >
        <Legend
          items={[
            { label: "Health score (right axis)", color: "var(--brand)" },
            { label: "Errors a day", color: tint("var(--bad)", 45) },
            { label: "Failed payments", color: "var(--warn)", round: true },
            { label: "Cancellations", color: "var(--text)", round: true },
          ]}
        />
        <div className="relative h-[220px]">
          <svg
            role="img"
            aria-label="Health score, errors, failed payments and cancellations per day"
            viewBox={`0 0 ${W} ${H}`}
            preserveAspectRatio="none"
            className="block h-full w-full"
          >
            {o.errors.map((e, i) => (
              <rect
                // biome-ignore lint/suspicious/noArrayIndexKey: one bar per day
                key={i}
                x={x(i) - 7}
                width="14"
                y={H - (e / maxErr) * H * 0.9}
                height={(e / maxErr) * H * 0.9}
                fill="var(--bad)"
                fillOpacity="0.28"
              />
            ))}
            <polyline
              points={healthPts}
              fill="none"
              stroke="var(--brand)"
              strokeWidth="2.5"
              vectorEffect="non-scaling-stroke"
            />
            {o.markers.map((m) => (
              <line
                key={m.text}
                x1={m.pos * W}
                x2={m.pos * W}
                y1="0"
                y2={H}
                stroke="var(--text-2)"
                strokeDasharray="3 4"
                vectorEffect="non-scaling-stroke"
              />
            ))}
          </svg>
          <div className="pointer-events-none absolute inset-0">
            {o.failed.map((f, i) =>
              f > 0 ? (
                <span
                  // biome-ignore lint/suspicious/noArrayIndexKey: one dot per day
                  key={`f${i}`}
                  className="absolute h-2.5 w-2.5 -translate-x-1/2 rounded-full bg-warn"
                  style={{ left: `${(i / (n - 1)) * 100}%`, bottom: `${8 + f * 4}%` }}
                />
              ) : null,
            )}
            {o.churn.map((c, i) =>
              c >= 1 ? (
                <span
                  // biome-ignore lint/suspicious/noArrayIndexKey: one dot per day
                  key={`c${i}`}
                  className="absolute h-2.5 w-2.5 -translate-x-1/2 rounded-full bg-text"
                  style={{ left: `${(i / (n - 1)) * 100}%`, bottom: `${2 + c * 3}%` }}
                />
              ) : null,
            )}
            <span className="absolute top-0 right-1 text-[11px] text-text-2">100</span>
            <span className="absolute right-1 bottom-0 text-[11px] text-text-2">50</span>
          </div>
        </div>
        <div className="mt-1.5 flex justify-between text-[11px] text-text-2">
          {o.axis.map((t) => (
            <span key={t}>{t}</span>
          ))}
        </div>
        <div className="mt-2 flex flex-wrap gap-x-4 text-xs text-text-2">
          {o.markers.map((m) => (
            <span key={m.text}>┆ {m.text}</span>
          ))}
        </div>
      </Panel>
      <Panel
        className="mt-4"
        title="Open problems"
        sub="From every tool, priced in money or visitors · worst first"
      >
        {o.issues.map((p, i) => (
          <Link
            key={p.title}
            href={`${base}/${p.section}`}
            className={`flex items-center gap-3 py-3 hover:bg-muted/40 ${i ? "border-t border-border" : ""}`}
          >
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ background: TONE_COLOR[p.tone] }}
            />
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold">{p.title}</div>
              <div className="text-xs text-text-2">
                Since {p.since} · {p.sources}
              </div>
            </div>
            <span className="hidden text-right text-[13px] sm:block">{p.cost}</span>
            <span className="w-24 text-right text-xs text-text-2">
              {SECTION_BY_KEY[p.section as SectionKey].label}
            </span>
            <ArrowRight size={15} className="shrink-0 text-brand" />
          </Link>
        ))}
      </Panel>
    </>
  );
}
