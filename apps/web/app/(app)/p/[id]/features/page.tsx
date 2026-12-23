import { Boxes, Bug, Eye, MousePointerClick, RefreshCw, Target } from "lucide-react";
import Link from "next/link";
import { refreshGrowthPlanAction } from "@/app/actions";
import { openActionCount, SectionActions } from "@/components/action-list";
import { ActionOpen } from "@/components/action-open";
import { AutoRefresh } from "@/components/auto-refresh";
import { DoneToggle, IconTile, keyOf } from "@/components/bits";
import { pickTab, Tabs } from "@/components/tabs";
import { PageHeader } from "@/components/ui";
import { Chip, Spark, TONE_COLOR, type Tone } from "@/components/viz";
import { aiStatus } from "@/lib/ai/engine";
import { type Feature, featureStats, featuresState, type Series } from "@/lib/ai/features";
import { ago } from "@/lib/format";
import { parsePlatform, platformLabel } from "@/lib/platform";
import { projectOr404 } from "@/lib/server";

const STATUS: Record<Feature["status"], { label: string; tone: Tone }> = {
  broken: { label: "Broken", tone: "bad" },
  watch: { label: "Watch", tone: "warn" },
  healthy: { label: "Healthy", tone: "good" },
  unused: { label: "Barely used", tone: "neutral" },
};
const ORDER: Feature["status"][] = ["broken", "watch", "healthy", "unused"];

const fmt = (n: number) =>
  n >= 10_000
    ? `${(n / 1000).toFixed(0)}k`
    : n >= 1000
      ? `${(n / 1000).toFixed(1)}k`
      : `${Math.round(n)}`;

function Stat({
  icon: Icon,
  label,
  s,
  upIsGood = true,
}: {
  icon: typeof Eye;
  label: string;
  s: Series | null;
  upIsGood?: boolean;
}) {
  if (!s) return null;
  const change = s.prev ? ((s.cur - s.prev) / s.prev) * 100 : null;
  const good = change == null ? null : change >= 0 === upIsGood;
  const tone: Tone = change == null || Math.abs(change) < 5 ? "neutral" : good ? "good" : "bad";
  return (
    <div className="min-w-0 rounded-lg border border-border p-3">
      <div className="flex items-center gap-1.5 text-xs text-text-2">
        <Icon size={12} /> {label}
      </div>
      <div className="mt-1 flex items-baseline gap-2">
        <span className="num text-lg font-semibold">{fmt(s.cur)}</span>
        {change != null && (
          <span
            className={`num text-xs ${tone === "good" ? "text-good" : tone === "bad" ? "text-bad" : "text-text-2"}`}
          >
            {change > 0 ? "+" : ""}
            {change.toFixed(0)}%
          </span>
        )}
      </div>
      <div className="mt-1">
        <Spark values={s.daily} color={TONE_COLOR[tone === "neutral" ? "brand" : tone]} />
      </div>
    </div>
  );
}

const TABS = [
  { id: "features", label: "Features" },
  { id: "actions", label: "Actions" },
] as const;

export default async function FeaturesPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string; platform?: string }>;
}) {
  const { id } = await params;
  const project = await projectOr404(id);
  const sp = await searchParams;
  const tab = pickTab(TABS, sp.tab);
  const platform = parsePlatform(
    sp.platform ??
      (await (await import("next/headers")).cookies()).get("signalyst_platform")?.value,
  );
  const openN = await openActionCount(project.id, ["features"]);
  const header = (
    <>
      <PageHeader
        title="Features"
        description="How each part of your product is doing: usage, visits, errors and the loose ends behind them, from your analytics, Sentry and Google Analytics."
      />
      <Tabs
        base={`/p/${project.id}/features`}
        active={tab}
        tabs={TABS.map((t) => ({
          ...t,
          badge: t.id === "actions" && openN ? String(openN) : undefined,
        }))}
      />
    </>
  );
  if (tab === "actions")
    return (
      <div className="flex flex-col gap-5">
        {header}
        <SectionActions
          projectId={project.id}
          sources={["features"]}
          goal="the health of your product: loose ends in each feature and the next step for each"
        />
      </div>
    );
  const [ai, state] = await Promise.all([aiStatus(project.workspaceId), featuresState(project)]);
  const features = state?.items ?? [];
  const stats = await featureStats(project.id, features, 28, platform);
  const runningNow = state?.status === "running";
  const order = features
    .map((f, i) => ({ f, s: stats[i] }))
    .sort((a, b) => ORDER.indexOf(a.f.status) - ORDER.indexOf(b.f.status));

  return (
    <div className="flex flex-col gap-5">
      {runningNow && <AutoRefresh every={6000} />}
      {header}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-text-2">
          {runningNow
            ? `${ai.label} is grouping your events, pages and errors into features. 1 to 3 minutes.`
            : state?.finishedAt
              ? `Grouped ${ago(state.finishedAt)}. Numbers are the last 28 days against the 28 before, and update with every sync.${platform ? ` Showing ${platformLabel(platform)} only: events for that platform${platform === "web" ? ", pages" : ""}; errors are for all platforms.` : ""}`
              : "Signalyst groups your tracked events, landing pages and errors into features and tells you how each one is doing."}
          {state?.status === "error" && (
            <span className="text-bad"> Last try failed: {state.error}</span>
          )}
        </p>
        {ai.ready ? (
          <form action={refreshGrowthPlanAction}>
            <input type="hidden" name="projectId" value={project.id} />
            <input type="hidden" name="what" value="features" />
            <button type="submit" className="btn btn-secondary btn-sm" disabled={runningNow}>
              <RefreshCw size={13} className={runningNow ? "animate-spin" : undefined} />
              {runningNow ? "Working…" : features.length ? "Refresh" : "Find my features"}
            </button>
          </form>
        ) : (
          <Link href="/settings?tab=ai" className="btn btn-primary btn-sm">
            Connect AI
          </Link>
        )}
      </div>

      {!features.length && !runningNow && (
        <section className="card flex flex-col items-center px-6 py-12 text-center">
          <IconTile icon={Boxes} size={44} />
          <h2 className="mt-3 text-lg font-semibold">See every feature's health</h2>
          <p className="mt-1 mb-5 max-w-lg text-sm text-text-2">
            Works best with event tracking (Amplitude or PostHog), Sentry for errors and Google
            Analytics for pages. Signalyst reads them together and names your features for you.
          </p>
          <Link href={`/p/${project.id}/sources`} className="btn btn-secondary">
            Check your sources
          </Link>
        </section>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        {order.map(({ f, s }) => (
          <section key={f.name} className="card flex flex-col gap-4 p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-base font-semibold">{f.name}</h2>
                <p className="text-sm text-text-2">{f.what}</p>
              </div>
              <Chip tone={STATUS[f.status].tone}>{STATUS[f.status].label}</Chip>
            </div>
            <p className="text-sm">{f.summary}</p>
            {s && (s.usage || s.visits || s.errors || s.goal) && (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <Stat icon={MousePointerClick} label="Usage" s={s.usage} />
                <Stat icon={Target} label={f.goal ?? "Goal"} s={s.goal} />
                <Stat icon={Eye} label="Page visits" s={s.visits} />
                <Stat icon={Bug} label="Errors" s={s.errors} upIsGood={false} />
              </div>
            )}
            {(f.looseEnds.length > 0 || f.action) && (
              <ul className="flex flex-col divide-y divide-border rounded-lg border border-border">
                {[...f.looseEnds, ...(f.action ? [f.action] : [])].map((t, i) => {
                  const k = keyOf("feat", `${f.name}: ${t}`);
                  const isAction = i === f.looseEnds.length;
                  return (
                    <li key={k} className="flex items-start gap-3 px-3 py-2.5">
                      <div className="min-w-0 flex-1 text-sm">
                        {isAction && (
                          <span className="mr-1.5 text-xs font-medium text-brand">Next step</span>
                        )}
                        <ActionOpen
                          projectId={project.id}
                          k={k}
                          title={`${f.name}: ${t}`}
                          hint={`${f.summary} Loose ends: ${f.looseEnds.join("; ")}`}
                        >
                          {t}
                        </ActionOpen>
                      </div>
                      <DoneToggle projectId={project.id} k={k} />
                    </li>
                  );
                })}
              </ul>
            )}
            <p className="text-xs text-text-2">
              {[
                f.events.length ? `${f.events.length} events` : "",
                f.pages.length ? `${f.pages.length} pages` : "",
                f.errors.length ? `${f.errors.length} error issues` : "",
              ]
                .filter(Boolean)
                .join(" · ") || "No tracked data matched yet"}
            </p>
          </section>
        ))}
      </div>
    </div>
  );
}
