import { getSetting, listCompetitors } from "@signalyst/db";
import type { MetricKey } from "@signalyst/shared";
import { ArrowRight, Check, Circle, Lightbulb } from "lucide-react";
import Link from "next/link";
import { ActionOpen } from "@/components/action-open";
import { DoneToggle, Favicon } from "@/components/bits";
import { ProjectInputsForm } from "@/components/project-inputs-form";
import { KpiGrid, KpiTile } from "@/components/ui";
import { collectActions } from "@/lib/actions";
import { aiStatus } from "@/lib/ai/engine";
import { type FoundCompetitor, jobState, visibility } from "@/lib/ai/jobs";
import { projectStatus } from "@/lib/ai/stage";
import { connectedSources, kpis, type Period } from "@/lib/data";
import { ago } from "@/lib/format";
import type { PlatformId } from "@/lib/platform";
import { INPUT_FIELDS, projectInputs } from "@/lib/project-inputs";
import { db } from "@/lib/server";
import { scanHistory, siteScan } from "@/lib/site-scan";
import { templateOf } from "@/lib/stage-templates";

type P = { id: string; workspaceId: string; name: string; url: string | null; currency: string };

/** The numbers worth a glance, each linked to the page that explains it. */
const TILES: { metric: MetricKey; label: string; href: string }[] = [
  { metric: "traffic.users", label: "Visitors", href: "/discovery?tab=visitors" },
  { metric: "search.impressions", label: "Seen in Google", href: "/discovery?tab=search" },
  { metric: "search.clicks", label: "Clicks from Google", href: "/discovery?tab=search" },
  { metric: "product.active_users", label: "Active users", href: "/conversion" },
  { metric: "product.signups", label: "Signups", href: "/conversion" },
  { metric: "product.activations", label: "Activated", href: "/conversion" },
  { metric: "revenue.mrr", label: "MRR", href: "/revenue" },
  { metric: "quality.errors", label: "Errors", href: "/health" },
];

function Panel({
  title,
  href,
  link,
  children,
}: {
  title: string;
  href?: string;
  link?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="card flex flex-col">
      <div className="card-header">
        <h2 className="card-title">{title}</h2>
        {href && (
          <Link
            href={href}
            className="inline-flex items-center gap-1 text-xs text-text-2 hover:text-text"
          >
            {link} <ArrowRight size={12} />
          </Link>
        )}
      </div>
      <div className="flex-1 px-5 py-4">{children}</div>
    </section>
  );
}

export async function TodayView({
  p,
  per,
  compareLabel,
  platform,
}: {
  p: P;
  per: Period;
  compareLabel: string;
  platform?: PlatformId;
}) {
  const base = `/p/${p.id}`;
  const [ai, ks, scan, hist, vis, found, tracked, sources] = await Promise.all([
    aiStatus(p.workspaceId),
    kpis(
      p.id,
      TILES.map((t) => t.metric),
      per,
      platform,
    ),
    siteScan(p.workspaceId, p.id),
    scanHistory(p.workspaceId, p.id),
    visibility(p),
    jobState<FoundCompetitor>(p, "competitor_suggestions"),
    listCompetitors(db(), p.id),
    connectedSources(p.id),
  ]);
  // The stage template decides which numbers lead.
  const tpl = templateOf(
    await getSetting<string | null>(db(), p.workspaceId, `stage_template:${p.id}`),
  );
  const rank = (m: MetricKey) => {
    const i = tpl.tiles.indexOf(m);
    return i === -1 ? 99 : i;
  };
  const tiles = TILES.map((t) => ({ t, k: ks.find((k) => k.metric === t.metric) }))
    .filter((x) => x.k && (x.k.current || x.k.previous))
    .sort((a, b) => rank(a.t.metric) - rank(b.t.metric))
    .slice(0, 4);
  const s = scan?.scan;
  const prevScore = hist.length > 1 ? hist[hist.length - 2]?.score : undefined;
  const v = vis.v;

  const geoSaved = await getSetting<string[] | null>(db(), p.workspaceId, `geo_prompts:${p.id}`);
  const doneOf = (d?: string) =>
    d === "competitors"
      ? tracked.length > 0
      : d === "geo"
        ? Boolean(geoSaved?.length)
        : d === "amplitude"
          ? sources.has("amplitude") || sources.has("posthog")
          : d
            ? sources.has(d)
            : false;
  const steps = [
    { done: Boolean(p.url), label: "Add your website", href: "/settings" },
    { done: ai.ready, label: "Connect AI", href: "/settings?tab=ai" },
    ...tpl.steps.map((s) => ({ done: doneOf(s.done), label: s.label, href: `${base}${s.path}` })),
  ];
  const left = steps.filter((x) => !x.done);

  return (
    <div className="flex flex-col gap-5">
      {left.length > 0 && (
        <section className="card flex flex-wrap items-center gap-x-5 gap-y-2 px-5 py-3">
          <span className="text-sm font-medium">
            Finish setup{" "}
            <span className="num text-text-2">
              {steps.length - left.length}/{steps.length}
            </span>
          </span>
          {steps.map((x) => (
            <Link
              key={x.label}
              href={x.href}
              className={`flex items-center gap-1.5 text-sm ${x.done ? "text-text-2" : "hover:text-brand"}`}
            >
              {x.done ? (
                <Check size={14} className="text-good" />
              ) : (
                <Circle size={14} className="text-text-2" />
              )}
              {x.label}
            </Link>
          ))}
        </section>
      )}

      <ProjectInputsCard p={p} />

      <Panel title="Do these first" href={`${base}/actions`} link="All actions">
        {!ai.ready ? (
          <p className="text-sm text-text-2">
            <Link href="/settings?tab=ai" className="text-brand hover:underline">
              Connect an AI
            </Link>{" "}
            and Signalyst writes what changed and what to do, from all your tools.
          </p>
        ) : (
          <TopActions p={p} />
        )}
      </Panel>

      {tiles.length > 0 && (
        <KpiGrid cols={tiles.length === 3 ? 3 : 4}>
          {tiles.map(({ t, k }) =>
            k ? (
              <KpiTile
                key={t.metric}
                kpi={{ ...k, label: t.label }}
                currency={p.currency}
                compareLabel={compareLabel}
                href={`${base}${t.href}`}
              />
            ) : null,
          )}
        </KpiGrid>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel
          title="How visible you are"
          href={`${base}/discovery?tab=visibility`}
          link="Visibility"
        >
          {!s && !v ? (
            <p className="text-sm text-text-2">No scan yet. Discovery → Site scan.</p>
          ) : (
            <div className="flex flex-col gap-3 text-sm">
              {s && (
                <div className="flex items-baseline gap-3">
                  <span className="num text-3xl font-semibold">{s.score}</span>
                  <span className="text-text-2">
                    site score
                    {prevScore != null && prevScore !== s.score && (
                      <span className={s.score > prevScore ? "text-good" : "text-bad"}>
                        {" "}
                        ({s.score > prevScore ? "+" : ""}
                        {s.score - prevScore} since last scan)
                      </span>
                    )}
                    {` · scanned ${ago(s.finishedAt)}`}
                  </span>
                </div>
              )}
              {v && (
                <ul className="flex flex-col gap-1 text-text-2">
                  <li>
                    Ranks on Google page 1 for{" "}
                    <span className="text-text">
                      {v.searches.filter((x) => x.youRank != null).length} of {v.searches.length}
                    </span>{" "}
                    buyer searches
                  </li>
                  <li>
                    Listed on{" "}
                    <span className="text-text">
                      {v.listings.filter((x) => x.listed).length} of {v.listings.length}
                    </span>{" "}
                    key sites · <span className="text-text">{v.gaps.length}</span> pages list rivals
                    but not you
                  </li>
                </ul>
              )}
            </div>
          )}
        </Panel>
        <Panel title="Competitors" href={`${base}/competitors`} link="Competitors">
          {tracked.length ? (
            <p className="text-sm text-text-2">
              Watching <span className="text-text">{tracked.map((t) => t.name).join(", ")}</span>.
            </p>
          ) : found?.items?.length ? (
            <div className="text-sm">
              <p className="text-text-2">Found from your site, not added yet:</p>
              <p className="mt-1">
                {found.items
                  .slice(0, 6)
                  .map((c) => c.name)
                  .join(", ")}
              </p>
              <Link
                href={`${base}/competitors`}
                className="mt-2 inline-flex items-center gap-1 text-brand hover:underline"
              >
                <Lightbulb size={13} /> Review and add
              </Link>
            </div>
          ) : (
            <p className="text-sm text-text-2">No competitors yet.</p>
          )}
        </Panel>
      </div>
    </div>
  );
}

/** The three most important open to-dos, straight from Actions. */
async function TopActions({ p }: { p: P }) {
  const open = (await collectActions(p)).filter((a) => a.status === "open");
  if (!open.length)
    return (
      <p className="text-sm text-text-2">
        Nothing open. New to-dos appear as Signalyst reads your tools, site and competitors.
      </p>
    );
  return (
    <ul className="flex flex-col divide-y divide-border">
      {open.slice(0, 3).map((a) => (
        <li key={a.k} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border">
            {a.domain ? (
              <Favicon domain={a.domain} size={16} />
            ) : (
              <Lightbulb size={15} className="text-text-2" />
            )}
          </span>
          <div className="min-w-0 flex-1">
            <ActionOpen
              projectId={p.id}
              k={a.k}
              title={a.title}
              hint={a.hint}
              className="text-sm font-medium"
            >
              {a.title}
            </ActionOpen>
            <div className="text-xs text-text-2">
              {[a.from, ...a.also.map((x) => x.from)].join(" · ")}
            </div>
          </div>
          <DoneToggle projectId={p.id} k={a.k} />
        </li>
      ))}
    </ul>
  );
}

/**
 * A few optional questions Signalyst can't answer from data. Saving them rebuilds
 * Opportunities, which also read the project's stage from its numbers.
 */
async function ProjectInputsCard({ p }: { p: P }) {
  const [inputs, status] = await Promise.all([projectInputs(p), projectStatus(p)]);
  const answered = INPUT_FIELDS.filter((f) => inputs[f.key]?.trim()).length;
  const all = answered === INPUT_FIELDS.length;
  const head = (
    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
      <h2 className="text-sm font-semibold">{all ? "About this project" : "Pending inputs"}</h2>
      <span className="text-xs text-text-2">
        Stage: <span className="font-medium text-text">{status.stage}</span> · {answered} of{" "}
        {INPUT_FIELDS.length} answered. Answers shape Opportunities to where you are now.
      </span>
    </div>
  );
  const form = (
    <ProjectInputsForm
      projectId={p.id}
      fields={INPUT_FIELDS}
      values={inputs as Record<string, string | undefined>}
    />
  );
  return all ? (
    <details className="card px-5 py-4">
      <summary className="cursor-pointer list-none">{head}</summary>
      <div className="mt-4">{form}</div>
    </details>
  ) : (
    <section className="card flex flex-col gap-4 px-5 py-4">
      {head}
      {form}
    </section>
  );
}
