import type { MetricKey } from "@signalyst/shared";
import type { LucideIcon } from "lucide-react";
import {
  ArrowRight,
  CreditCard,
  Globe,
  Lightbulb,
  MessageCircleQuestion,
  MousePointerClick,
  RefreshCw,
  Search,
  Sparkles,
  Swords,
  Users,
} from "lucide-react";
import Link from "next/link";
import { refreshInsightsAction } from "@/app/actions";
import { ActionOpen } from "@/components/action-open";
import { AutoRefresh } from "@/components/auto-refresh";
import { DoneToggle, IconTile, keyOf, More } from "@/components/bits";
import { TrendChart } from "@/components/charts";
import { Delta, type Tone } from "@/components/viz";
import { aiStatus } from "@/lib/ai/engine";
import { doneSet, type Insight, jobState } from "@/lib/ai/jobs";
import { type Kpi, kpis, period } from "@/lib/data";
import { ago, formatMetric } from "@/lib/format";

export const AREA: Record<Insight["area"], { label: string; icon: LucideIcon }> = {
  search: { label: "Google search", icon: Search },
  ai: { label: "AI answers", icon: Sparkles },
  traffic: { label: "Traffic", icon: Users },
  product: { label: "Product", icon: MousePointerClick },
  revenue: { label: "Revenue", icon: CreditCard },
  competitors: { label: "Competitors", icon: Swords },
  site: { label: "Website", icon: Globe },
};

const TONE: Record<Insight["priority"], Tone> = { high: "bad", medium: "warn", low: "brand" };

/** Charts shown when the AI didn't tie insights to a number. */
const FALLBACK: MetricKey[] = [
  "traffic.users",
  "search.impressions",
  "product.active_users",
  "product.signups",
  "search.clicks",
  "revenue.mrr",
];

export function insightKey(i: Insight) {
  return keyOf("ins", i.title);
}

/** One suggestion: icon, title, the action; why and evidence behind a click. */
export function InsightCard({
  i,
  projectId,
  done,
  kpi,
  compact = false,
}: {
  i: Insight;
  projectId: string;
  done: boolean;
  kpi?: Kpi;
  compact?: boolean;
}) {
  const area = AREA[i.area] ?? AREA.site;
  const tone = TONE[i.priority] ?? "brand";
  return (
    <article
      className={`card flex gap-3 px-4 py-3.5 transition-opacity ${done ? "opacity-55" : ""}`}
    >
      <IconTile icon={area.icon} tone={done ? "neutral" : tone} />
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <h3 className={`text-sm leading-snug font-semibold ${done ? "line-through" : ""}`}>
            <ActionOpen
              projectId={projectId}
              k={insightKey(i)}
              title={i.action || i.title}
              hint={`${i.title}. ${i.what} ${i.why} Evidence: ${i.evidence.join("; ")}`}
            >
              {i.title}
            </ActionOpen>
          </h3>
          <DoneToggle projectId={projectId} k={insightKey(i)} done={done} />
        </div>
        <p className="mt-0.5 text-sm text-text-2">{i.action}</p>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {kpi && (
            <Link
              href={compact ? `/p/${projectId}?tab=insights#m-${kpi.metric}` : `#m-${kpi.metric}`}
              className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs hover:text-brand"
            >
              {kpi.label}
              {kpi.change != null && (
                <span
                  className={`num ${(kpi.change > 0) === (kpi.better === "up") ? "text-good" : "text-bad"}`}
                >
                  {kpi.change > 0 ? "+" : ""}
                  {Math.round(kpi.change)}%
                </span>
              )}
            </Link>
          )}
          {!compact &&
            i.evidence?.slice(0, 2).map((e) => (
              <span
                key={e}
                className="num rounded-full border border-border px-2 py-0.5 text-xs text-text-2"
              >
                {e}
              </span>
            ))}
        </div>
        {!compact && (
          <details className="group mt-1.5">
            <summary className="cursor-pointer list-none text-xs text-text-2 hover:text-text">
              <span className="group-open:hidden">Why this matters ›</span>
              <span className="hidden group-open:inline">Hide</span>
            </summary>
            <div className="mt-2 flex flex-col gap-1.5 rounded-lg bg-muted px-3 py-2 text-sm">
              <p>{i.what}</p>
              <p className="text-text-2">{i.why}</p>
              <Link
                href={`/p/${projectId}/ask?q=${encodeURIComponent(`${i.title}. How exactly do I do this: ${i.action}`)}`}
                className="inline-flex items-center gap-1 self-start text-xs text-brand hover:underline"
              >
                <MessageCircleQuestion size={13} /> Ask AI how
              </Link>
            </div>
          </details>
        )}
      </div>
    </article>
  );
}

function MetricChart({ k, currency }: { k: Kpi; currency: string }) {
  return (
    <section id={`m-${k.metric}`} className="card scroll-mt-20 px-5 pt-4 pb-2">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-sm font-medium text-text-2">{k.label}</div>
          <div className="mt-0.5 flex items-baseline gap-2">
            <span className="num text-2xl font-semibold">
              {formatMetric(k.current, k.unit, currency, true)}
            </span>
            {k.change != null && <Delta pct={k.change} better={k.better} />}
          </div>
        </div>
        <span className="text-xs text-text-2">last 28 days vs before</span>
      </div>
      <TrendChart
        id={`ins-${k.metric}`}
        data={k.points}
        kind="area"
        unit={k.unit}
        currency={currency}
        compare
        height={150}
      />
    </section>
  );
}

/** AI insights next to the numbers they come from. */
export async function InsightsPanel({
  project,
}: {
  project: { id: string; workspaceId: string; currency: string };
}) {
  const [ai, state, done] = await Promise.all([
    aiStatus(project.workspaceId),
    jobState<Insight>(project, "ai_insights"),
    doneSet(project),
  ]);
  const runningNow = state?.status === "running";

  if (!ai.ready)
    return (
      <section className="card flex flex-col items-center px-6 py-12 text-center">
        <IconTile icon={Lightbulb} size={44} />
        <h2 className="mt-3 text-lg font-semibold">Connect an AI to get insights</h2>
        <p className="mt-1 mb-5 max-w-md text-sm text-text-2">
          Signalyst reads your numbers, site scan and competitors and tells you what to do next.
        </p>
        <Link href="/settings?tab=ai" className="btn btn-primary">
          Connect AI
        </Link>
      </section>
    );

  const items = state?.items ?? [];
  const wanted = [
    ...new Set([
      ...items.map((i) => i.metric).filter((m): m is MetricKey => Boolean(m)),
      ...FALLBACK,
    ]),
  ];
  const ks = (await kpis(project.id, wanted, period("28d"))).filter((k) => k.current || k.previous);
  const byMetric = new Map(ks.map((k) => [k.metric, k]));
  const charts = wanted
    .map((m) => byMetric.get(m))
    .filter((k): k is Kpi => Boolean(k))
    .slice(0, 3);
  const sorted = [...items].sort(
    (a, b) => Number(done.has(insightKey(a))) - Number(done.has(insightKey(b))),
  );
  const open = items.filter((i) => !done.has(insightKey(i))).length;
  const card = (i: Insight) => (
    <InsightCard
      key={i.title}
      i={i}
      projectId={project.id}
      done={done.has(insightKey(i))}
      kpi={i.metric ? byMetric.get(i.metric as MetricKey) : undefined}
    />
  );

  return (
    <section className="flex flex-col gap-4">
      {runningNow && <AutoRefresh every={5000} />}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-text-2">
          {runningNow
            ? `${ai.label} is reading your data. About a minute.`
            : state?.finishedAt
              ? `${open} of ${items.length} to do · written ${ago(state.finishedAt)} by ${ai.label}`
              : `Uses ${ai.label}.`}
          {state?.status === "error" && (
            <span className="text-bad"> Last try failed: {state.error}</span>
          )}
        </p>
        <form action={refreshInsightsAction}>
          <input type="hidden" name="projectId" value={project.id} />
          <button type="submit" className="btn btn-secondary btn-sm" disabled={runningNow}>
            <RefreshCw size={13} className={runningNow ? "animate-spin" : undefined} />
            {runningNow ? "Thinking…" : items.length ? "Refresh" : "Write insights"}
          </button>
        </form>
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-4">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-text-2">The numbers</h2>
          {charts.length ? (
            charts.map((k) => <MetricChart key={k.metric} k={k} currency={project.currency} />)
          ) : (
            <div className="card px-5 py-10 text-center text-sm text-text-2">
              No numbers yet.{" "}
              <Link href={`/p/${project.id}/sources/add`} className="text-brand hover:underline">
                Connect a tool
              </Link>{" "}
              and charts show up here.
            </div>
          )}
        </div>
        <div className="flex flex-col gap-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-text-2">What to do</h2>
          {!items.length && (
            <div className="card px-5 py-10 text-center text-sm text-text-2">
              {runningNow ? "Reading metrics, site scan and competitors…" : "No insights yet."}
            </div>
          )}
          {sorted.slice(0, 4).map(card)}
          <More count={sorted.length - 4}>
            <div className="flex flex-col gap-3">{sorted.slice(4).map(card)}</div>
          </More>
        </div>
      </div>
    </section>
  );
}

/** Today's top 3, small. */
export async function TopInsights({
  p,
}: {
  p: { id: string; workspaceId: string; currency: string };
}) {
  const [state, done] = await Promise.all([jobState<Insight>(p, "ai_insights"), doneSet(p)]);
  const items = (state?.items ?? []).filter((i) => !done.has(insightKey(i))).slice(0, 3);
  const metrics = items.map((i) => i.metric).filter((m): m is MetricKey => Boolean(m));
  const ks = metrics.length ? await kpis(p.id, metrics, period("28d")) : [];
  if (!items.length)
    return (
      <p className="text-sm text-text-2">
        {state?.status === "running"
          ? "Writing your first insights…"
          : state?.items?.length
            ? "All done. Nice."
            : "No insights yet."}{" "}
        <Link href={`/p/${p.id}?tab=insights`} className="text-brand hover:underline">
          Open insights <ArrowRight size={12} className="inline" />
        </Link>
      </p>
    );
  return (
    <div className="grid gap-3 lg:grid-cols-3">
      {items.map((i) => (
        <InsightCard
          key={i.title}
          i={i}
          projectId={p.id}
          done={false}
          compact
          kpi={ks.find((k) => k.metric === i.metric)}
        />
      ))}
    </div>
  );
}
