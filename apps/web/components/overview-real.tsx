import { competitorFeed, listCompetitors, listConnections } from "@signalyst/db";
import { addDays, type MetricKey, shareOfVoice, todayIso } from "@signalyst/shared";
import { ArrowRight, Check, Circle, Lightbulb } from "lucide-react";
import Link from "next/link";
import { ActionOpen } from "@/components/action-open";
import { DoneToggle, Favicon } from "@/components/bits";
import { ProjectInputsForm } from "@/components/project-inputs-form";
import { KpiGrid, KpiTile } from "@/components/ui";
import { GaEmptyWarning } from "@/components/visitors-panel";
import { collectActions } from "@/lib/actions";
import { aiStatus } from "@/lib/ai/engine";
import { kpis, type Period } from "@/lib/data";
import { eventLabels } from "@/lib/decisions";
import { geoRuns } from "@/lib/geo";
import type { PlatformId } from "@/lib/platform";
import { INPUT_FIELDS, projectInputs } from "@/lib/project-inputs";
import { db } from "@/lib/server";
import { gaEmpty, visitorSources } from "@/lib/visitors";

type P = { id: string; workspaceId: string; name: string; url: string | null; currency: string };

/** The numbers worth a glance, each linked to the page that explains it. */
const _TILES: { metric: MetricKey; label: string; href: string }[] = [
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
  const [ai, ks, tracked, runs, feed, labels, vSources, gaZero] = await Promise.all([
    aiStatus(p.workspaceId),
    kpis(p.id, ["traffic.users", "product.signups", "search.impressions"], per, platform),
    listCompetitors(db(), p.id),
    geoRuns(p),
    competitorFeed(db(), p.id, addDays(todayIso(), -7), 100),
    eventLabels(p),
    visitorSources(p.id, per, platform),
    gaEmpty(p),
  ]);

  // 1. Must-have setup: the three things every other page needs.
  const conns = await listConnections(db(), p.id);
  const has = (src: string) => conns.some((c) => c.source === src);
  const must = [
    {
      done: has("ga4"),
      label: "Google Analytics",
      why: "who visits and from where",
      href: `${base}/connect/ga4`,
    },
    {
      done: has("gsc"),
      label: "Search Console",
      why: "what people search to find you",
      href: `${base}/connect/gsc`,
    },
    {
      done: tracked.length > 0,
      label: "One competitor",
      why: "who you're up against",
      href: `${base}/competitors?tab=competitors#add`,
    },
  ];
  const mustDone = must.filter((m) => m.done).length;

  // 2. Headline numbers.
  // Visitors from the best tool that has numbers (GA4 first; else Cloudflare,
  // Amplitude or Google Search clicks), labelled with where they come from.
  const best = vSources[0];
  const visitors = best
    ? {
        ...best.kpi,
        scopeNote:
          best.source === "ga4"
            ? best.kpi.scopeNote
            : `${best.label}${vSources.length > 1 ? ` · ${vSources.length} sources` : ""}`,
      }
    : ks.find((k) => k.metric === "traffic.users");
  const signups = ks.find((k) => k.metric === "product.signups");
  const seen = ks.find((k) => k.metric === "search.impressions");
  const last = runs.at(-1);
  const sov = last
    ? shareOfVoice(
        last.answers.filter((a) => !a.error).map((a) => a.named),
        [p.name],
      )[p.name]
    : null;

  // 4. Competitors this week: changes labelled Act or Watch.
  const moves = feed
    .map((e) => ({ e, l: labels[e.id] }))
    .filter((x) => x.l && x.l.d !== "ignore")
    .slice(0, 3);

  return (
    <div className="flex flex-col gap-5">
      {mustDone < must.length && (
        <section className="card px-5 py-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold">
              Must-have setup · {mustDone} of {must.length} done
            </h2>
            <span className="text-xs text-text-2">
              Optional later: Stripe, Amplitude, Cloudflare
            </span>
          </div>
          <ul className="mt-3 grid gap-2 sm:grid-cols-3">
            {must.map((m) => (
              <li key={m.label}>
                {m.done ? (
                  <span className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm text-text-2">
                    <Check size={15} className="text-good" /> {m.label}
                  </span>
                ) : (
                  <Link
                    href={m.href}
                    className="flex items-center gap-2 rounded-lg border border-brand/40 bg-brand/5 px-3 py-2 text-sm hover:bg-brand/10"
                  >
                    <Circle size={15} className="text-brand" />
                    <span>
                      <span className="font-medium">Connect {m.label}</span>
                      <span className="block text-xs text-text-2">{m.why}</span>
                    </span>
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {gaZero && <GaEmptyWarning projectId={p.id} info={gaZero} />}

      <KpiGrid cols={3}>
        {visitors ? (
          <KpiTile
            kpi={{ ...visitors, label: "Visitors" }}
            currency={p.currency}
            compareLabel={compareLabel}
            href={`${base}/discovery?tab=visitors`}
          />
        ) : (
          <EmptyTile
            label="Visitors"
            text="No visitor numbers yet. Open to see why and fix it."
            href={`${base}/discovery?tab=visitors`}
          />
        )}
        {signups ? (
          <KpiTile
            kpi={{ ...signups, label: "Signups" }}
            currency={p.currency}
            compareLabel={compareLabel}
            href={`${base}/conversion`}
          />
        ) : (
          <EmptyTile
            label="Signups"
            text="No signups counted yet. Open to see why and fix it."
            href={`${base}/conversion`}
          />
        )}
        {seen ? (
          <KpiTile
            kpi={{
              ...seen,
              label: "Google & AI visibility",
              scopeNote: sov != null ? `AI answers name you ${sov}%` : undefined,
            }}
            currency={p.currency}
            compareLabel={compareLabel}
            href={`${base}/discovery?tab=search`}
          />
        ) : (
          <EmptyTile
            label="Google & AI visibility"
            text="No Google numbers yet. Open to see why and fix it."
            href={`${base}/discovery?tab=search`}
          />
        )}
      </KpiGrid>

      <Panel title="Do these 3 this week" href={`${base}/opportunities`} link="All opportunities">
        {!ai.ready ? (
          <p className="text-sm text-text-2">
            <Link href="/settings?tab=ai" className="text-brand hover:underline">
              Connect an AI
            </Link>{" "}
            and Signalyst finds threads to answer, posts to write and places to get listed.
          </p>
        ) : (
          <TopActions p={p} />
        )}
      </Panel>

      <Panel
        title="Competitors this week"
        href={`${base}/competitors?tab=changes`}
        link="All changes"
      >
        {moves.length ? (
          <ul className="flex flex-col gap-2 text-sm">
            {moves.map(({ e, l }) => (
              <li key={e.id}>
                <span className="font-medium">{e.competitor}</span>: {e.title}{" "}
                <span className={l?.d === "act" ? "text-bad" : "text-warn"}>
                  · {l?.d === "act" ? "act this week" : "watch"}
                </span>
                {l?.move && <div className="text-xs text-text-2">Move: {l.move}</div>}
              </li>
            ))}
          </ul>
        ) : tracked.length ? (
          <p className="text-sm text-text-2">
            Nothing to act on from{" "}
            {tracked
              .slice(0, 4)
              .map((t) => t.name)
              .join(", ")}
            {tracked.length > 4 ? " and others" : ""} this week.
          </p>
        ) : (
          <p className="text-sm text-text-2">
            Add a competitor to see their price changes, launches and where you're behind.
          </p>
        )}
      </Panel>

      <ProjectInputsCard p={p} />
    </div>
  );
}

function EmptyTile({ label, text, href }: { label: string; text: string; href: string }) {
  return (
    <Link href={href} className="card flex flex-col gap-1 px-4 py-3.5 hover:border-brand/40">
      <span className="text-sm text-text-2">{label}</span>
      <span className="text-sm">{text}</span>
    </Link>
  );
}

/** Top 3 open opportunities, each with the data behind it. */
async function TopActions({ p }: { p: P }) {
  const open = (await collectActions(p)).filter(
    (a) => a.status === "open" && a.source === "opportunities",
  );
  if (!open.length)
    return (
      <p className="text-sm text-text-2">
        Open Opportunities and click Find opportunities: threads to answer, posts to write and
        places to get listed.
      </p>
    );
  const why = (h: string) => {
    const first = h.split(/(?<=[.!?])\s/)[0] ?? h;
    return first.length > 150 ? `${first.slice(0, 147)}…` : first;
  };
  return (
    <ul className="flex flex-col divide-y divide-border">
      {open.slice(0, 3).map((a) => (
        <li key={a.k} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border">
            {a.domain ? (
              <Favicon domain={a.domain} size={16} />
            ) : (
              <Lightbulb size={15} className="text-text-2" />
            )}
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-medium">{a.title}</div>
            <div className="text-xs text-text-2">
              <span className="font-medium text-text">Why:</span> {a.from}: {why(a.hint)}
            </div>
          </div>
          <ActionOpen
            projectId={p.id}
            k={a.k}
            title={a.title}
            hint={a.hint}
            className="btn btn-secondary btn-sm shrink-0"
          >
            Do it
          </ActionOpen>
          <DoneToggle projectId={p.id} k={a.k} />
        </li>
      ))}
    </ul>
  );
}

/** The optional project questions, as a one-line tip at the bottom. */
async function ProjectInputsCard({ p }: { p: P }) {
  const inputs = await projectInputs(p);
  const answered = INPUT_FIELDS.filter((f) => inputs[f.key]?.trim()).length;
  if (answered === INPUT_FIELDS.length) return null;
  return (
    <details className="px-1 text-sm">
      <summary className="cursor-pointer list-none text-text-2 hover:text-text">
        💡 Answer {INPUT_FIELDS.length - answered} quick questions for sharper tips →
      </summary>
      <div className="card mt-3 p-5">
        <ProjectInputsForm
          projectId={p.id}
          fields={INPUT_FIELDS}
          values={inputs as Record<string, string | undefined>}
        />
      </div>
    </details>
  );
}
