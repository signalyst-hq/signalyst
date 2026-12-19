import { existsSync } from "node:fs";
import { listCompetitors } from "@signalyst/db";
import type { MetricKey } from "@signalyst/shared";
import { addDays, todayIso } from "@signalyst/shared";
import {
  AlertTriangle,
  BadgeDollarSign,
  BarChart3,
  Briefcase,
  CheckCircle2,
  ChevronDown,
  CreditCard,
  ExternalLink,
  FlaskConical,
  Frown,
  Gauge,
  Gift,
  GraduationCap,
  Handshake,
  Mail,
  MapPin,
  Megaphone,
  MessageCircleQuestion,
  PenLine,
  Phone,
  Quote,
  RefreshCw,
  Rocket,
  Search,
  Table2,
  Target,
  UserRound,
  Users,
  Zap,
} from "lucide-react";
import Link from "next/link";
import { refreshGrowthPlanAction } from "@/app/actions";
import { ActionOpen } from "@/components/action-open";
import { AutoRefresh } from "@/components/auto-refresh";
import {
  bareDomain,
  ChannelMark,
  DoneToggle,
  Favicon,
  firstSentences,
  IconTile,
  keyOf,
  Meter,
  ScoreRing,
} from "@/components/bits";
import { Sparkline } from "@/components/charts";
import { isGood } from "@/components/ui";
import { Chip, Delta, Panel, tint } from "@/components/viz";
import { aiStatus } from "@/lib/ai/engine";
import {
  doneSet,
  type GtmPlan,
  type JobState,
  jobState,
  type ProductProfile,
  visibility,
} from "@/lib/ai/jobs";
import { kpis, period } from "@/lib/data";
import { ago, formatMetric } from "@/lib/format";
import { db } from "@/lib/server";
import { scanHistory, siteScan } from "@/lib/site-scan";
import { findChrome, shotFile, takeShot } from "@/lib/web-checks";

const PERSONA = [UserRound, Briefcase, GraduationCap, Users];

type P = { id: string; workspaceId: string; url: string | null; name: string };

function Refresh({
  p,
  what,
  state,
  label,
}: {
  p: P;
  what: string;
  state: JobState<unknown> | null;
  label: string;
}) {
  const runningNow = state?.status === "running";
  return (
    <form action={refreshGrowthPlanAction}>
      <input type="hidden" name="projectId" value={p.id} />
      <input type="hidden" name="what" value={what} />
      <button type="submit" className="btn btn-secondary btn-sm" disabled={runningNow}>
        <RefreshCw size={13} className={runningNow ? "animate-spin" : undefined} />
        {runningNow ? "Working…" : state?.items ? "Refresh" : label}
      </button>
    </form>
  );
}

function Status({
  state,
  who,
  what,
}: {
  state: JobState<unknown> | null;
  who: string;
  what: string;
}) {
  return (
    <p className="text-sm text-text-2">
      {state?.status === "running"
        ? `${who} is ${what}. Takes 1 to 3 minutes; this page updates by itself.`
        : state?.finishedAt
          ? `Written ${ago(state.finishedAt)} by ${who}.`
          : `Not written yet.`}
      {state?.status === "error" && (
        <span className="text-bad"> Last try failed: {state.error}</span>
      )}
    </p>
  );
}

function NeedsAi() {
  return (
    <section className="card flex flex-col items-center px-6 py-12 text-center">
      <Target size={22} className="text-brand" />
      <h2 className="mt-3 text-lg font-semibold">Connect an AI first</h2>
      <p className="mt-1 mb-5 max-w-md text-sm text-text-2">
        Your growth plan is written by the AI from your site, numbers and competitors.
      </p>
      <Link href="/settings?tab=ai" className="btn btn-primary">
        Connect AI
      </Link>
    </section>
  );
}

// ---------- My product ----------

function Shot({ p }: { p: P }) {
  const has = existsSync(shotFile(p.id));
  if (!has && p.url && findChrome()) void takeShot(p.id, p.url);
  return (
    <div className="relative aspect-[16/10] w-full overflow-hidden rounded-lg border border-border bg-muted">
      {has ? (
        // biome-ignore lint/performance/noImgElement: local screenshot served by our route
        <img
          src={`/api/shot/${p.id}`}
          alt={`${p.name} homepage`}
          className="h-full w-full object-cover object-top"
        />
      ) : (
        <div className="flex h-full flex-col items-center justify-center gap-2 text-sm text-text-2">
          <Favicon domain={p.url} size={40} />
          {findChrome() ? "Taking a picture of your homepage…" : bareDomain(p.url)}
        </div>
      )}
    </div>
  );
}

const split = (s: string) =>
  s
    .split(/,|;|\band\b/)
    .map((x) => x.trim())
    .filter(Boolean)
    .slice(0, 5);

export async function MyProduct({ p }: { p: P }) {
  const [ai, state, tracked, done] = await Promise.all([
    aiStatus(p.workspaceId),
    jobState<ProductProfile>(p, "product_profile"),
    listCompetitors(db(), p.id),
    doneSet(p),
  ]);
  if (!ai.ready) return <NeedsAi />;
  const x = state?.items?.[0];
  const domainOf = (name: string, d?: string) =>
    d ?? tracked.find((t) => t.name.toLowerCase() === name.toLowerCase())?.domain;
  return (
    <div className="flex flex-col gap-5">
      {state?.status === "running" && <AutoRefresh every={5000} />}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Status state={state} who={ai.label} what="reading your site and searching the web" />
        <Refresh p={p} what="profile" state={state} label="Understand my product" />
      </div>
      {!p.url && <p className="text-sm text-bad">Add your website in Settings → Project first.</p>}
      {x && (
        <>
          <section className="card grid gap-6 p-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
            <Shot p={p} />
            <div className="flex min-w-0 flex-col justify-center gap-3">
              <div className="flex items-center gap-2.5">
                <Favicon domain={p.url} size={28} />
                <span className="text-lg font-semibold">{p.name}</span>
                <Chip tone="brand">{x.category}</Chip>
              </div>
              <h2 className="text-2xl leading-tight font-semibold tracking-tight">{x.oneLiner}</h2>
              <p className="text-sm leading-relaxed text-text-2">{x.whatItDoes}</p>
              <div className="flex flex-wrap gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1 text-xs">
                  <CreditCard size={13} /> {x.pricing}
                </span>
                {p.url && (
                  <a
                    href={p.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1 text-xs hover:text-brand"
                  >
                    <ExternalLink size={13} /> {bareDomain(p.url)}
                  </a>
                )}
              </div>
              <details className="group">
                <summary className="cursor-pointer list-none text-xs text-text-2 hover:text-text">
                  Positioning statement ›
                </summary>
                <p className="mt-2 rounded-lg bg-muted px-3 py-2 text-sm">{x.positioning}</p>
              </details>
            </div>
          </section>

          <div>
            <h2 className="mb-2.5 text-sm font-semibold text-text-2">Who it's for</h2>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {x.customers.map((c, i) => (
                <section key={c.who} className="card flex flex-col gap-3 px-5 py-4">
                  <div className="flex items-center gap-3">
                    <IconTile icon={PERSONA[i % PERSONA.length] ?? Users} size={38} />
                    <span className="font-semibold leading-snug">{c.who}</span>
                  </div>
                  <p className="flex gap-2 text-sm">
                    <Frown size={15} className="mt-0.5 shrink-0 text-bad" />
                    {c.pain}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {split(c.whereTheyAre).map((w) => (
                      <span
                        key={w}
                        className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5 text-xs"
                      >
                        <MapPin size={11} className="text-text-2" /> {w}
                      </span>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          </div>

          <section className="card px-5 py-4">
            <h2 className="mb-3 text-sm font-semibold">Jobs they hire it for</h2>
            <div className="flex flex-wrap gap-2">
              {x.jobs.map((j) => (
                <span
                  key={j}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-muted px-3 py-1.5 text-sm"
                >
                  <Briefcase size={14} className="text-brand" /> {j}
                </span>
              ))}
            </div>
          </section>

          <div className="grid gap-4 lg:grid-cols-2">
            <Panel title="Strengths" right={<Chip tone="good">{x.strengths.length}</Chip>}>
              <ul className="flex flex-col gap-2">
                {x.strengths.map((s) => (
                  <li key={s} className="flex gap-2 text-sm">
                    <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-good" />
                    {s}
                  </li>
                ))}
              </ul>
            </Panel>
            <Panel title="Gaps to fix" right={<Chip tone="warn">{x.gaps.length}</Chip>}>
              <ul className="flex flex-col gap-1">
                {x.gaps.map((g) => (
                  <li key={g} className="flex items-start justify-between gap-2 text-sm">
                    <span
                      className={`flex gap-2 py-1 ${done.has(keyOf("gap", g)) ? "text-text-2 line-through" : ""}`}
                    >
                      <AlertTriangle size={16} className="mt-0.5 shrink-0 text-warn" />
                      <ActionOpen
                        projectId={p.id}
                        k={keyOf("gap", g)}
                        title={`Fix: ${g}`}
                        hint="A gap in how the product or website explains itself."
                      >
                        {g}
                      </ActionOpen>
                    </span>
                    <DoneToggle
                      projectId={p.id}
                      k={keyOf("gap", g)}
                      done={done.has(keyOf("gap", g))}
                    />
                  </li>
                ))}
              </ul>
            </Panel>
          </div>

          <Panel title="You vs competitors" sub="How each one differs from you">
            <ul className="flex flex-col divide-y divide-border">
              {x.vsCompetitors.map((v) => (
                <li key={v.name} className="flex items-center gap-3 py-2.5 text-sm">
                  <Favicon domain={domainOf(v.name, v.domain)} size={22} />
                  <span className="w-32 shrink-0 font-medium">{v.name}</span>
                  <span className="text-text-2">{v.difference}</span>
                </li>
              ))}
            </ul>
          </Panel>

          <Panel
            title="What buyers search for"
            right={
              <Link
                href={`/p/${p.id}/discovery?tab=visibility`}
                className="text-xs text-brand hover:underline"
              >
                Where you rank
              </Link>
            }
          >
            <div className="flex flex-wrap gap-2">
              {x.searches.map((s) => (
                <span
                  key={s}
                  className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1 text-sm"
                >
                  <Search size={13} className="text-text-2" /> {s}
                </span>
              ))}
            </div>
          </Panel>
        </>
      )}
    </div>
  );
}

// ---------- Growth log ----------

const LOG: { metric: MetricKey; label: string }[] = [
  { metric: "traffic.users", label: "Visitors" },
  { metric: "traffic.visits", label: "Visits" },
  { metric: "search.impressions", label: "Search impressions" },
  { metric: "search.clicks", label: "Search clicks" },
  { metric: "search.position", label: "Avg. search position" },
  { metric: "product.active_users", label: "Active users" },
  { metric: "product.signups", label: "Signups" },
  { metric: "product.activations", label: "Activated" },
  { metric: "revenue.new_subs", label: "New customers" },
  { metric: "revenue.mrr", label: "MRR" },
];

function pct(a: number, b: number) {
  if (!b) return a ? "new" : "—";
  const v = Math.round(((a - b) / b) * 100);
  return `${v > 0 ? "+" : ""}${v}%`;
}

const n = (v: number) =>
  Math.abs(v) >= 100 ? Math.round(v).toLocaleString("en-US") : String(Math.round(v * 10) / 10);

/** Bars for one metric over the log's columns; the latest bar is highlighted. */
function LogBars({
  values,
  labels,
  lowerIsBetter,
}: {
  values: number[];
  labels: string[];
  lowerIsBetter?: boolean;
}) {
  const max = Math.max(...values, 1);
  const w = 100 / values.length;
  return (
    <svg viewBox="0 0 100 44" className="h-24 w-full" preserveAspectRatio="none" aria-hidden="true">
      {values.map((v, i) => {
        const shown = lowerIsBetter && v ? max - v + max * 0.08 : v;
        const h = v ? Math.max(1.5, (shown / (lowerIsBetter ? max * 1.08 : max)) * 40) : 0;
        const last = i === values.length - 1;
        return (
          <rect
            key={labels[i]}
            x={i * w + w * 0.15}
            y={42 - h}
            width={w * 0.7}
            height={h}
            rx={0.8}
            className={last ? "fill-brand" : "fill-brand/30"}
          >
            <title>{`${labels[i]}: ${v ? n(v) : "–"}`}</title>
          </rect>
        );
      })}
      <line x1="0" x2="100" y1="42.5" y2="42.5" className="stroke-border" strokeWidth="0.4" />
    </svg>
  );
}

function ScoreLine({ points }: { points: { date: string; score: number }[] }) {
  if (points.length < 2) return null;
  const xs = (i: number) => (i / (points.length - 1)) * 100;
  const ys = (v: number) => 38 - (v / 100) * 34;
  const d = points.map((p, i) => `${i ? "L" : "M"}${xs(i)},${ys(p.score)}`).join(" ");
  return (
    <svg viewBox="0 0 100 40" className="h-32 w-full" preserveAspectRatio="none" aria-hidden="true">
      <path d={`${d} L100,40 L0,40 Z`} className="fill-brand/10" />
      <path
        d={d}
        className="stroke-brand"
        fill="none"
        strokeWidth="1"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

export async function GrowthLog({
  p,
  view,
  display = "chart",
}: {
  p: P;
  view: "weekly" | "daily";
  display?: "chart" | "table";
}) {
  const per = period("90d");
  const [rows, hist] = await Promise.all([
    kpis(
      p.id,
      LOG.map((l) => l.metric),
      per,
    ),
    scanHistory(p.workspaceId, p.id),
  ]);
  const have = LOG.map((l) => ({ ...l, k: rows.find((r) => r.metric === l.metric) })).filter(
    (l) => l.k && l.k.points.some((x) => x.value),
  );
  const today = todayIso();
  const cols =
    view === "weekly"
      ? Array.from({ length: 8 }, (_, i) => {
          const end = addDays(today, -7 * i);
          return {
            label: i === 0 ? "This week" : `w/e ${end.slice(5)}`,
            from: addDays(end, -6),
            to: end,
          };
        }).reverse()
      : Array.from({ length: 14 }, (_, i) => {
          const d = addDays(today, -i);
          return { label: d.slice(5), from: d, to: d };
        }).reverse();
  const level = (m: MetricKey) => m === "search.position" || m === "revenue.mrr";
  const val = (k: NonNullable<(typeof have)[number]["k"]>, from: string, to: string) => {
    const pts = k.points.filter((x) => x.date >= from && x.date <= to);
    if (!pts.length) return 0;
    if (level(k.metric)) {
      const nz = pts.filter((x) => x.value);
      return nz.length ? nz.reduce((s, x) => s + x.value, 0) / nz.length : 0;
    }
    return pts.reduce((s, x) => s + x.value, 0);
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1">
          {(["weekly", "daily"] as const).map((v) => (
            <Link
              key={v}
              href={`/p/${p.id}?tab=log&view=${v}&display=${display}`}
              className={`btn btn-sm ${v === view ? "btn-secondary" : "btn-ghost"}`}
            >
              {v === "weekly" ? "Week by week" : "Day by day"}
            </Link>
          ))}
        </div>
        <div className="flex gap-1 rounded-lg bg-muted p-1">
          {(
            [
              ["chart", "Chart", BarChart3],
              ["table", "Table", Table2],
            ] as const
          ).map(([d, label, Icon]) => (
            <Link
              key={d}
              href={`/p/${p.id}?tab=log&view=${view}&display=${d}`}
              aria-label={label}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-sm ${d === display ? "bg-surface font-medium shadow-sm" : "text-text-2 hover:text-text"}`}
            >
              <Icon size={14} /> {label}
            </Link>
          ))}
        </div>
      </div>
      {display === "chart" && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {have.length === 0 && (
            <p className="card px-5 py-8 text-center text-sm text-text-2 sm:col-span-2 xl:col-span-3">
              No numbers yet. Connect GA4, Search Console or Amplitude in Sources.
            </p>
          )}
          {have.map(({ metric, label, k }) => {
            if (!k) return null;
            const vals = cols.map((c) => val(k, c.from, c.to));
            const last = vals.at(-1) ?? 0;
            const prev = vals.at(-2) ?? 0;
            const better = metric === "search.position" ? last < prev : last > prev;
            const ch = pct(last, prev);
            return (
              <section key={metric} className="card px-4 py-3.5">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-sm font-medium">{label}</span>
                  <span className="text-xs text-text-2">{k.source}</span>
                </div>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="num text-2xl font-semibold tracking-tight">
                    {last ? n(last) : "–"}
                  </span>
                  <span
                    className={`num text-xs font-medium ${ch === "—" || ch === "new" || last === prev ? "text-text-2" : better ? "text-good" : "text-bad"}`}
                  >
                    {ch} {view === "weekly" ? "vs last week" : "vs yesterday"}
                  </span>
                </div>
                <div className="mt-2">
                  <LogBars
                    values={vals}
                    labels={cols.map((c) => c.label)}
                    lowerIsBetter={metric === "search.position"}
                  />
                </div>
                <div className="num mt-1 flex justify-between text-[10px] text-text-2">
                  <span>{cols[0]?.label}</span>
                  <span>{cols.at(-1)?.label}</span>
                </div>
              </section>
            );
          })}
        </div>
      )}
      <section className={`card overflow-x-auto ${display === "chart" ? "hidden" : ""}`}>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-xs text-text-2">
              <th className="px-4 py-2.5 text-left font-medium">Metric</th>
              {cols.map((c) => (
                <th
                  key={c.label}
                  className="num px-3 py-2.5 text-right font-medium whitespace-nowrap"
                >
                  {c.label}
                </th>
              ))}
              <th className="px-4 py-2.5 text-right font-medium">
                {view === "weekly" ? "vs last week" : "vs yesterday"}
              </th>
            </tr>
          </thead>
          <tbody>
            {have.length === 0 && (
              <tr>
                <td colSpan={cols.length + 2} className="px-4 py-8 text-center text-text-2">
                  No numbers yet. Connect GA4, Search Console or Amplitude in Sources.
                </td>
              </tr>
            )}
            {have.map(({ metric, label, k }) => {
              if (!k) return null;
              const vals = cols.map((c) => val(k, c.from, c.to));
              const last = vals.at(-1) ?? 0;
              const prev = vals.at(-2) ?? 0;
              const better = metric === "search.position" ? last < prev : last > prev;
              const ch = pct(last, prev);
              return (
                <tr key={metric} className="border-b border-border last:border-0">
                  <td className="px-4 py-2.5 whitespace-nowrap">
                    {label} <span className="text-xs text-text-2">· {k.source}</span>
                  </td>
                  {vals.map((v, i) => (
                    <td key={cols[i]?.label} className="num px-3 py-2.5 text-right">
                      {v ? n(v) : <span className="text-text-2">–</span>}
                    </td>
                  ))}
                  <td
                    className={`num px-4 py-2.5 text-right font-medium ${ch === "—" || ch === "new" || last === prev ? "text-text-2" : better ? "text-good" : "text-bad"}`}
                  >
                    {ch}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
      <section className="card">
        <div className="card-header">
          <h2 className="card-title">Visibility score after each site scan</h2>
        </div>
        {display === "chart" && hist.length > 1 && (
          <div className="px-5 pb-4">
            <ScoreLine points={hist.slice(-30)} />
            <div className="num mt-1 flex justify-between text-[10px] text-text-2">
              <span>{hist.slice(-30)[0]?.date}</span>
              <span>latest {hist.at(-1)?.score}</span>
            </div>
          </div>
        )}
        {display === "chart" && hist.length > 1 ? null : hist.length === 0 ? (
          <p className="px-5 py-4 text-sm text-text-2">
            No scans yet. Discovery → Site scan → Scan now.
          </p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-xs text-text-2">
                {["Date", "Score", "Google search", "AI answers", "Speed", "Trust", "Pages"].map(
                  (h) => (
                    <th key={h} className="px-4 py-2.5 text-left font-medium">
                      {h}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {[...hist]
                .reverse()
                .slice(0, 20)
                .map((h, i, arr) => {
                  const before = arr[i + 1];
                  return (
                    <tr key={h.date} className="border-b border-border last:border-0">
                      <td className="num px-4 py-2.5">{h.date}</td>
                      <td className="num px-4 py-2.5 font-medium">
                        {h.score}
                        {before && h.score !== before.score && (
                          <span
                            className={`ml-1.5 text-xs ${h.score > before.score ? "text-good" : "text-bad"}`}
                          >
                            {h.score > before.score ? "+" : ""}
                            {h.score - before.score}
                          </span>
                        )}
                      </td>
                      <td className="num px-4 py-2.5">{h.search}</td>
                      <td className="num px-4 py-2.5">{h.ai}</td>
                      <td className="num px-4 py-2.5">{h.speed}</td>
                      <td className="num px-4 py-2.5">{h.trust}</td>
                      <td className="num px-4 py-2.5">{h.pages}</td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}

// ---------- GTM plan ----------

const LMH = { low: 0, medium: 1, high: 2 } as const;
const lvl = (x: string) => LMH[x as keyof typeof LMH] ?? 1;

/** Impact (up) against effort (right). Top-left is "quick wins". */
function Matrix({ channels }: { channels: GtmPlan["channels"] }) {
  const W = 260;
  const H = 210;
  const cw = W / 3;
  const ch = H / 3;
  const cells = new Map<string, number>();
  return (
    <svg viewBox={`-26 0 ${W + 30} ${H + 24}`} className="w-full max-w-[340px]" role="img">
      <title>Impact against effort</title>
      <rect x={0} y={0} width={cw} height={ch} rx={8} fill={tint("var(--good)", 14)} />
      <text x={6} y={14} fontSize={10} fill="var(--good)" fontWeight={600}>
        Quick wins
      </text>
      {[1, 2].map((i) => (
        <g key={i}>
          <line x1={cw * i} y1={0} x2={cw * i} y2={H} stroke="var(--border)" />
          <line x1={0} y1={ch * i} x2={W} y2={ch * i} stroke="var(--border)" />
        </g>
      ))}
      <rect x={0} y={0} width={W} height={H} rx={8} fill="none" stroke="var(--border)" />
      {channels.map((c, i) => {
        const cx = lvl(c.effort);
        const cy = 2 - lvl(c.impact);
        const k = `${cx}${cy}`;
        const n = cells.get(k) ?? 0;
        cells.set(k, n + 1);
        const x = cw * cx + 22 + (n % 3) * 26;
        const y = ch * cy + 32 + Math.floor(n / 3) * 24;
        return (
          <g key={c.channel}>
            <circle cx={x} cy={y} r={10} fill="var(--brand)" />
            <text x={x} y={y + 3.5} fontSize={10} textAnchor="middle" fill="white" fontWeight={700}>
              {i + 1}
            </text>
          </g>
        );
      })}
      <text x={W / 2} y={H + 18} fontSize={10} textAnchor="middle" fill="var(--text-2)">
        Effort →
      </text>
      <text
        x={-12}
        y={H / 2}
        fontSize={10}
        textAnchor="middle"
        fill="var(--text-2)"
        transform={`rotate(-90 -12 ${H / 2})`}
      >
        Impact →
      </text>
    </svg>
  );
}

const GTM_TILES: { metric: MetricKey; label: string }[] = [
  { metric: "traffic.users", label: "Visitors" },
  { metric: "search.impressions", label: "Seen in Google" },
  { metric: "product.signups", label: "Signups" },
  { metric: "product.activations", label: "Activated" },
  { metric: "product.active_users", label: "Active users" },
  { metric: "revenue.mrr", label: "MRR" },
];

const PLAY_ICONS = [Megaphone, Rocket, PenLine, Users, Mail];
const SALE_ICONS = [BadgeDollarSign, Handshake, Phone, Gift];

export async function GtmView({ p }: { p: P & { currency?: string } }) {
  const [ai, state, done, ks, scan, vis] = await Promise.all([
    aiStatus(p.workspaceId),
    jobState<GtmPlan>(p, "gtm_plan"),
    doneSet(p),
    kpis(
      p.id,
      GTM_TILES.map((t) => t.metric),
      period("28d"),
    ),
    siteScan(p.workspaceId, p.id),
    visibility(p),
  ]);
  if (!ai.ready) return <NeedsAi />;
  const g = state?.items?.[0];
  const ask = (q: string) => `/p/${p.id}/ask?q=${encodeURIComponent(q)}`;
  const tiles = GTM_TILES.map((t) => ({ t, k: ks.find((k) => k.metric === t.metric) }))
    .filter((x) => x.k && (x.k.current || x.k.previous))
    .slice(0, 4);
  const v = vis.v;
  const week = g?.plan[0]?.tasks.slice(0, 3) ?? [];
  return (
    <div className="flex flex-col gap-5">
      {state?.status === "running" && <AutoRefresh every={5000} />}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Status state={state} who={ai.label} what="writing your go-to-market plan" />
        <Refresh p={p} what="gtm" state={state} label="Write my GTM plan" />
      </div>
      {g && (
        <>
          <div className="grid items-stretch gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
            <Panel
              title="Where you stand"
              sub="Last 28 days, from your tools"
              right={
                <Link href={`/p/${p.id}?tab=log`} className="text-xs text-brand hover:underline">
                  Growth log
                </Link>
              }
            >
              <div className="grid grid-cols-2 gap-3">
                {tiles.map(({ t, k }) =>
                  k ? (
                    <div key={t.metric} className="rounded-lg border border-border px-3 pt-2.5">
                      <div className="text-xs text-text-2">{t.label}</div>
                      <div className="flex items-baseline gap-2">
                        <span className="num text-xl font-semibold">
                          {formatMetric(k.current, k.unit, p.currency ?? "USD", true)}
                        </span>
                        {k.change != null && <Delta pct={k.change} better={k.better} />}
                      </div>
                      <Sparkline id={`gtm-${t.metric}`} data={k.points} good={isGood(k)} />
                    </div>
                  ) : null,
                )}
                {scan?.scan && (
                  <div className="flex items-center gap-3 rounded-lg border border-border px-3 py-2.5">
                    <ScoreRing value={scan.scan.score} size={52} />
                    <div className="text-xs text-text-2">
                      Site score
                      <div className="text-sm text-text">
                        {scan.scan.pages.length} pages scanned
                      </div>
                    </div>
                  </div>
                )}
                {v && (
                  <div className="flex flex-col justify-center gap-1.5 rounded-lg border border-border px-3 py-2.5">
                    <div className="text-xs text-text-2">Listed on key sites</div>
                    <div className="num text-xl font-semibold">
                      {v.listings.filter((l) => l.listed).length}
                      <span className="text-sm text-text-2"> / {v.listings.length}</span>
                    </div>
                    <Meter
                      value={v.listings.filter((l) => l.listed).length}
                      max={v.listings.length}
                      tone="warn"
                    />
                  </div>
                )}
              </div>
              {g.summary && (
                <p className="mt-3 text-sm text-text-2">{firstSentences(g.summary, 2)}</p>
              )}
            </Panel>

            <section className="card flex flex-col gap-4 px-5 py-4">
              <div className="flex gap-3">
                <IconTile icon={Zap} tone="brand" size={38} />
                <div>
                  <div className="text-xs font-medium text-text-2 uppercase">Biggest lever</div>
                  <p className="mt-0.5 text-[15px] leading-snug font-semibold">
                    {g.lever ?? firstSentences(g.summary)}
                  </p>
                </div>
              </div>
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-sm font-semibold">This week</span>
                  <span className="num text-xs text-text-2">
                    {week.filter((t) => done.has(keyOf("task", t))).length}/{week.length} done
                  </span>
                </div>
                <ul className="flex flex-col">
                  {week.map((t) => {
                    const d = done.has(keyOf("task", t));
                    return (
                      <li
                        key={t}
                        className="flex items-start gap-1 border-b border-border py-1 last:border-0"
                      >
                        <DoneToggle projectId={p.id} k={keyOf("task", t)} done={d} />
                        <ActionOpen
                          projectId={p.id}
                          k={keyOf("task", t)}
                          title={t}
                          hint="This week's task from the go-to-market plan."
                          className={`pt-1 text-sm ${d ? "text-text-2 line-through" : ""}`}
                        >
                          {t}
                        </ActionOpen>
                      </li>
                    );
                  })}
                </ul>
              </div>
              <div className="mt-auto rounded-lg bg-muted px-3 py-2 text-sm">
                <span className="text-xs font-medium text-text-2">Positioning · </span>
                {g.positioning}
              </div>
            </section>
          </div>

          <div>
            <h2 className="mb-2.5 text-sm font-semibold text-text-2">Who to go after first</h2>
            <div className="grid gap-4 md:grid-cols-3">
              {g.segments.map((s, i) => (
                <section key={s.name} className="card flex flex-col gap-2 px-5 py-4">
                  <div className="flex items-center gap-3">
                    <IconTile icon={PERSONA[i % PERSONA.length] ?? Users} size={38} />
                    <div>
                      <div className="text-xs text-text-2">Segment {i + 1}</div>
                      <div className="font-semibold leading-snug">{s.name}</div>
                    </div>
                  </div>
                  <p className="text-sm text-text-2">{s.why}</p>
                  <span className="mt-auto inline-flex items-center gap-1 self-start rounded-full bg-muted px-2 py-0.5 text-xs">
                    <Users size={11} /> {s.size}
                  </span>
                </section>
              ))}
            </div>
          </div>

          <section className="card">
            <div className="card-header">
              <h2 className="card-title">Channels, best first</h2>
              <span className="text-xs text-text-2">Numbers match the chart</span>
            </div>
            <div className="grid gap-5 px-5 py-4 lg:grid-cols-[300px_minmax(0,1fr)]">
              <div className="flex justify-center lg:block">
                <Matrix channels={g.channels} />
              </div>
              <ul className="flex flex-col divide-y divide-border">
                {g.channels.map((c, i) => (
                  <li key={c.channel} className="py-2.5 first:pt-0">
                    <div className="flex items-center gap-3">
                      <span className="num flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand text-[10px] font-bold text-white">
                        {i + 1}
                      </span>
                      <ChannelMark name={c.channel} />
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-semibold">{c.channel}</div>
                        <div className="truncate text-xs text-text-2">{c.why}</div>
                      </div>
                      <Chip
                        tone={
                          c.impact === "high" ? "good" : c.impact === "medium" ? "warn" : "neutral"
                        }
                      >
                        {c.impact} impact
                      </Chip>
                      <Chip>{c.effort} effort</Chip>
                    </div>
                    <details className="group ml-[4.25rem]">
                      <summary className="mt-1 cursor-pointer list-none text-xs text-text-2 hover:text-text">
                        <span className="group-open:hidden">How ›</span>
                        <span className="hidden group-open:inline">Hide</span>
                      </summary>
                      <p className="mt-1 text-sm">{c.how}</p>
                      <Link
                        href={ask(`Help me run this channel for ${p.name}: ${c.channel}. ${c.how}`)}
                        className="mt-1 inline-flex items-center gap-1 text-xs text-brand hover:underline"
                      >
                        <MessageCircleQuestion size={13} /> Ask AI to plan it
                      </Link>
                    </details>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          <div>
            <h2 className="mb-2.5 text-sm font-semibold text-text-2">90-day plan</h2>
            <div className="grid gap-4 lg:grid-cols-3">
              {g.plan.map((s, n) => {
                const total = s.tasks.length;
                const did = s.tasks.filter((t) => done.has(keyOf("task", t))).length;
                return (
                  <section key={s.when} className="card flex flex-col px-5 py-4">
                    <div className="flex items-center gap-2">
                      <span className="num flex h-6 w-6 items-center justify-center rounded-full bg-muted text-xs font-semibold">
                        {n + 1}
                      </span>
                      <span className="text-xs font-medium text-text-2 uppercase">{s.when}</span>
                      <span className="num ml-auto text-xs text-text-2">
                        {did}/{total}
                      </span>
                    </div>
                    <div className="mt-2 font-semibold">{s.focus}</div>
                    <div className="mt-2">
                      <Meter value={did} max={total} tone="good" />
                    </div>
                    <ul className="mt-2 flex flex-col">
                      {s.tasks.map((t) => {
                        const d = done.has(keyOf("task", t));
                        return (
                          <li key={t} className="flex items-start gap-1">
                            <DoneToggle projectId={p.id} k={keyOf("task", t)} done={d} />
                            <ActionOpen
                              projectId={p.id}
                              k={keyOf("task", t)}
                              title={t}
                              hint={`Go-to-market plan, ${s.when}: ${s.focus}`}
                              className={`pt-1 text-sm ${d ? "text-text-2 line-through" : ""}`}
                            >
                              {t}
                            </ActionOpen>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                );
              })}
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            {(
              [
                ["Marketing plays", g.marketing, PLAY_ICONS],
                ["Sales plays", g.sales, SALE_ICONS],
              ] as const
            ).map(([title, plays, icons]) => (
              <Panel key={title} title={title}>
                <ul className="flex flex-col gap-1">
                  {plays.map((m, i) => (
                    <li key={m.title}>
                      <details className="group rounded-lg px-1 py-1 hover:bg-muted/50">
                        <summary className="flex cursor-pointer list-none items-center gap-3">
                          <IconTile icon={icons[i % icons.length] ?? Megaphone} size={30} />
                          <span className="flex-1 text-sm font-medium">{m.title}</span>
                          <ChevronDown
                            size={14}
                            className="text-text-2 transition-transform group-open:rotate-180"
                          />
                        </summary>
                        <p className="mt-1.5 ml-[2.6rem] text-sm text-text-2">{m.detail}</p>
                      </details>
                    </li>
                  ))}
                </ul>
              </Panel>
            ))}
          </div>

          <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
            <Panel title="Experiments to run">
              <ul className="flex flex-col gap-2.5">
                {g.experiments.map((e) => (
                  <li
                    key={e.idea}
                    className="flex items-start gap-3 rounded-lg border border-border px-3 py-2.5"
                  >
                    <IconTile icon={FlaskConical} size={30} tone="warn" />
                    <div className="min-w-0">
                      <div className="text-sm font-medium">{e.idea}</div>
                      <div className="mt-1 flex flex-wrap gap-1.5 text-xs">
                        <span className="rounded-full bg-muted px-2 py-0.5">Watch: {e.metric}</span>
                        <span className="rounded-full bg-muted px-2 py-0.5">Goal: {e.target}</span>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </Panel>
            <div className="flex flex-col gap-4">
              <Panel title="Messages to test">
                <ul className="flex flex-col gap-2">
                  {g.messages.map((m) => (
                    <li
                      key={m}
                      className="flex gap-2 rounded-lg border-l-[3px] border-brand bg-muted px-3 py-2 text-sm"
                    >
                      <Quote size={14} className="mt-0.5 shrink-0 text-brand" />
                      {m}
                    </li>
                  ))}
                </ul>
              </Panel>
              <Panel title="Watch every week">
                <div className="flex flex-wrap gap-1.5">
                  {g.metrics.map((m) => (
                    <span
                      key={m}
                      className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-1 text-xs"
                    >
                      <Gauge size={12} className="text-brand" /> {m}
                    </span>
                  ))}
                </div>
              </Panel>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
