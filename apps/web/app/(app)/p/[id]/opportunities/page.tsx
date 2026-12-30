import {
  Clapperboard,
  ExternalLink,
  Link2,
  Lock,
  type LucideIcon,
  MessagesSquare,
  PenLine,
  RefreshCw,
  Search,
  Send,
} from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { refreshGrowthPlanAction } from "@/app/actions";
import { SectionActions } from "@/components/action-list";
import { ActionOpen } from "@/components/action-open";
import { AutoRefresh } from "@/components/auto-refresh";
import { DoneToggle, IconTile, keyOf } from "@/components/bits";
import { LockedFeature } from "@/components/locked-feature";
import {
  BLOG,
  ChannelCard,
  EffortChip,
  FilterBar,
  type Filters,
  MediaCard,
  type Platform,
  platformOf,
  RedditGuide,
  RedditPostCard,
  type Status,
} from "@/components/opp-ui";
import { DemandPanel, HelpFirst, PostCard, ThreadRow } from "@/components/opportunities";
import { pickTab, Tabs } from "@/components/tabs";
import { PageHeader } from "@/components/ui";
import { Chip } from "@/components/viz";
import type { Effort } from "@/lib/ai/community";
import { communityState } from "@/lib/ai/community";
import { aiStatus } from "@/lib/ai/engine";
import { actionStatuses } from "@/lib/ai/jobs";
import { deepLink } from "@/lib/deep-links";
import { ago } from "@/lib/format";
import { lockedFeature, opportunityTabs } from "@/lib/plugins";
import { seoState } from "@/lib/seo";
import { projectOr404 } from "@/lib/server";
import { siteScan } from "@/lib/site-scan";

const TABS = [
  { id: "help", label: "Help people", icon: MessagesSquare },
  { id: "posts", label: "Posts to write", icon: PenLine },
  { id: "seo", label: "SEO", icon: Search },
  { id: "media", label: "Video & social", icon: Clapperboard },
  { id: "links", label: "Backlinks", icon: Link2 },
  { id: "reach", label: "Reach out", icon: Send },
] as const;
type Tab = (typeof TABS)[number]["id"];

/** Old tab ids still land somewhere sensible. */
const LEGACY: Record<string, Tab> = { reddit: "posts", listings: "links", lists: "links" };

const BLURB: Record<Tab, string> = {
  help: "Open threads where someone asks for what you make, with a suggested reply and the best time to post it. Answer first, then say you made it.",
  posts:
    "Posts to write, each with where it goes: Reddit, your blog, dev.to, Show HN, Indie Hackers, X, LinkedIn and more, with that platform's rules and the best time.",
  seo: "From Search Console: searches with low click-through, pages almost on page 1 and pages losing clicks, each with what to do. Plus what people type, pages worth improving and on-page fixes from the site scan. New blog posts for these searches are under Posts to write.",
  media:
    "YouTube videos and Shorts from what people search on YouTube, plus Reels and other channels that bring visits, each with a hook, beats and the best time.",
  reach:
    "Where to launch, lists to get into, communities to join and people to contact, picked for your stage, each with a ready-to-send draft.",
  links:
    "Places to earn links: directories you aren't on, lists that name competitors but not you, awesome lists, newsletters, podcasts and roundups, with how to apply.",
};

interface Item {
  k: string;
  platform: Platform;
  effort: Effort;
  node: React.ReactNode;
}

export default async function OpportunitiesPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string } & Filters>;
}) {
  const { id } = await params;
  const p = await projectOr404(id);
  const sp = await searchParams;
  const fromPlugins = opportunityTabs(p.workspaceId);
  // Reach out and Backlinks are core places that a plugin (Enterprise) fills.
  const PLUGGED: Record<string, string> = { reach: "reach", links: "backlinks" };
  const extra = fromPlugins.filter((t) => !(t.id in PLUGGED));
  const pluginTab = fromPlugins.find((t) => t.id === sp.tab);
  // To-dos live in one place now: old Actions links go to the to-do list.
  if (sp.tab === "actions") redirect(`/p/${id}/actions`);
  const tab = pickTab([...TABS, { id: "actions" as const }], LEGACY[sp.tab ?? ""] ?? sp.tab);
  const f: Filters = { pl: sp.pl, ef: sp.ef, st: sp.st };
  const [ai, comm, status, scan, seoGsc] = await Promise.all([
    aiStatus(p.workspaceId),
    communityState(p),
    actionStatuses(p),
    siteScan(p.workspaceId, p.id),
    seoState(p),
  ]);
  const c = comm?.items?.[0];
  const st = (k: string): Status => (status.get(k) as Status | undefined) ?? "open";
  const domain = (() => {
    try {
      return p.url ? new URL(p.url).hostname.replace(/^www\./, "") : null;
    } catch {
      return null;
    }
  })();

  // ---------- items per tab ----------
  const help: Item[] = (c?.threads ?? []).map((t) => ({
    k: keyOf("help", t.url),
    platform: platformOf(t.site, t.url),
    effort: "quick",
    node: <ThreadRow key={t.url} t={t} projectId={p.id} />,
  }));

  const posts: Item[] = [
    ...(c?.channels ?? []).map((x) => ({
      k: keyOf("chan", `${x.platform} ${x.title}`),
      platform: platformOf(x.platform),
      effort: x.effort ?? "medium",
      node: <ChannelCard key={x.platform + x.title} x={x} projectId={p.id} />,
    })),
    ...(c?.reddit?.posts ?? []).map((x) => ({
      k: keyOf("reddit", x.title),
      platform: platformOf("Reddit"),
      effort: "medium" as Effort,
      node: <RedditPostCard key={x.title} x={x} projectId={p.id} />,
    })),
    ...(c?.posts ?? [])
      .filter((x) => !x.update)
      .map((x) => ({
        k: keyOf("post", x.title),
        platform: { ...BLOG, domain: domain ?? undefined },
        effort: "big" as Effort,
        node: <PostCard key={x.title} x={x} projectId={p.id} domain={domain} />,
      })),
  ];

  const SEO_GROUP = {
    ctr: "Low click-through",
    striking: "Almost on page 1",
    declining: "Losing clicks",
  } as const;
  const seo: Item[] = [
    ...(seoGsc?.items ?? []).map((x) => {
      const k = keyOf("seo", `${x.kind} ${x.key}`);
      const link = deepLink(
        "gsc",
        seoGsc?.site,
        x.dimension === "page" ? "search-pages" : "queries",
      );
      return {
        k,
        platform: { key: x.kind, label: SEO_GROUP[x.kind], domain: domain ?? undefined },
        effort: (x.kind === "ctr" ? "quick" : "medium") as Effort,
        node: (
          <li key={k} className="card flex items-start gap-2 p-4">
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <Chip tone={x.kind === "declining" ? "bad" : x.kind === "ctr" ? "warn" : "good"}>
                  {SEO_GROUP[x.kind]}
                </Chip>
                <EffortChip e={x.kind === "ctr" ? "quick" : "medium"} />
                <span className="text-xs text-text-2">
                  Search Console · {x.dimension === "page" ? "page" : "search"} · last 28 days
                </span>
              </div>
              <ActionOpen
                projectId={p.id}
                k={k}
                title={x.title}
                hint={`${x.why}. ${x.action}`}
                className="block text-[15px] leading-snug font-semibold"
              >
                {x.title}
              </ActionOpen>
              <p className="text-sm text-text-2">{x.why}</p>
              <p className="text-sm">
                <span className="font-medium">Do this:</span> {x.action}
              </p>
              {link && (
                <a
                  href={link.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs text-brand hover:underline"
                >
                  {link.label} <ExternalLink size={11} />
                </a>
              )}
            </div>
            <DoneToggle projectId={p.id} k={k} />
          </li>
        ),
      };
    }),
    ...(c?.posts ?? [])
      .filter((x) => x.update)
      .map((x) => ({
        k: keyOf("post", x.title),
        platform: { key: "improve", label: "Pages to improve", domain: domain ?? undefined },
        effort: "medium" as Effort,
        node: <PostCard key={x.title} x={x} projectId={p.id} domain={domain} />,
      })),
    ...(scan?.scan?.checks ?? [])
      .filter((x) => (x.status === "fail" || x.status === "warn") && x.group !== "speed")
      .map((x) => {
        const k = keyOf("fix", x.id);
        return {
          k,
          platform: { key: "fix", label: "On-page fixes", domain: domain ?? undefined },
          effort: "quick" as Effort,
          node: (
            <li key={x.id} className="card flex items-start gap-2 p-4">
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Chip tone={x.status === "fail" ? "bad" : "warn"}>
                    {x.status === "fail" ? "Failing" : "Worth fixing"}
                  </Chip>
                  <EffortChip e="quick" />
                  <span className="text-xs text-text-2">From the site scan · {x.label}</span>
                </div>
                <ActionOpen
                  projectId={p.id}
                  k={k}
                  title={x.fix || x.label}
                  hint={`Site scan check "${x.label}": ${x.detail}`}
                  className="block text-[15px] leading-snug font-semibold"
                >
                  {x.fix || x.label}
                </ActionOpen>
                <p className="text-sm text-text-2">{x.detail}</p>
              </div>
              <DoneToggle projectId={p.id} k={k} />
            </li>
          ),
        };
      }),
  ];

  const media: Item[] = (c?.media ?? []).map((x) => ({
    k: keyOf("media", `${x.platform} ${x.title}`),
    platform: platformOf(x.platform),
    effort: x.effort ?? (/^youtube$/i.test(x.platform) ? "big" : "medium"),
    node: <MediaCard key={x.platform + x.title} x={x} projectId={p.id} />,
  }));

  const all: Record<Tab, Item[]> = { help, posts, seo, media, links: [], reach: [] };
  const ctx = { project: p, searchParams: sp as Record<string, string | undefined> };
  const plugged = async (id: string) => {
    const t = fromPlugins.find((x) => x.id === id);
    return t?.count ? t.count(ctx) : null;
  };
  const counts = Object.fromEntries(
    await Promise.all(
      TABS.map(async (t) => [
        t.id,
        t.id in PLUGGED ? await plugged(t.id) : all[t.id].filter((i) => st(i.k) === "open").length,
      ]),
    ),
  ) as Record<Tab, number | null>;
  const locked = (id: string) => (id in PLUGGED ? lockedFeature(PLUGGED[id] as string) : null);

  const state = comm;
  const runningNow = state?.status === "running";
  const has = !!c;
  const base = `/p/${p.id}/opportunities`;

  // ---------- filtering ----------
  const items = tab === "actions" ? [] : all[tab];
  const byStatus = (i: Item) => !f.st || f.st === "all" || st(i.k) === (f.st as Status);
  const isOpen = (i: Item) => (f.st ? byStatus(i) : st(i.k) === "open");
  const shown = items.filter(
    (i) => isOpen(i) && (!f.pl || i.platform.key === f.pl) && (!f.ef || i.effort === f.ef),
  );
  const tally = <K extends string>(xs: Item[], key: (i: Item) => K) => {
    const m = new Map<K, number>();
    for (const i of xs) m.set(key(i), (m.get(key(i)) ?? 0) + 1);
    return m;
  };
  const scope = items.filter(isOpen);
  const plats = [...tally(scope, (i) => i.platform.key)]
    .map(([key, n]) => ({
      ...(scope.find((i) => i.platform.key === key)?.platform as Platform),
      n,
    }))
    .sort((a, b) => b.n - a.n);
  const efforts = (["quick", "medium", "big"] as Effort[])
    .map((key) => ({ key, n: scope.filter((i) => i.effort === key).length }))
    .filter((e) => e.n);
  const statuses = (["open", "done", "ignored"] as Status[]).map((key) => ({
    key,
    n: items.filter((i) => st(i.k) === key).length,
  }));
  const asCards = tab === "posts" || tab === "media" || tab === "seo";
  const showReddit =
    c?.reddit && (tab === "help" || tab === "posts") && (!f.pl || f.pl === "reddit");

  return (
    <div className="flex flex-col gap-5">
      {runningNow && <AutoRefresh every={6000} />}
      <PageHeader
        title="Opportunities"
        description={`Places to show up and bring visitors, picked for where ${p.name} is now${c?.stage ? ` (${c.stage})` : ""}. Signalyst finds them and drafts the words. You do the posting.`}
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        {TABS.map((t) => (
          <Link
            key={t.id}
            href={t.id === "help" ? base : `${base}?tab=${t.id}`}
            scroll={false}
            className={`card flex items-center gap-3 px-4 py-3 transition-colors hover:border-brand/40 ${tab === t.id ? "border-brand/60" : ""}`}
          >
            <IconTile
              icon={t.icon as LucideIcon}
              size={34}
              tone={tab === t.id ? "brand" : "neutral"}
            />
            <div>
              <div className="num text-xl font-semibold">
                {counts[t.id] ?? <Lock size={16} className="text-text-2" />}
              </div>
              <div className="text-xs text-text-2">
                {t.label} · {locked(t.id) ? "Enterprise" : "open"}
              </div>
            </div>
          </Link>
        ))}
      </div>

      <Tabs
        base={base}
        active={pluginTab?.id ?? tab}
        tabs={[
          ...TABS.map((t) => ({
            id: t.id,
            label: t.label,
            badge:
              counts[t.id] == null
                ? locked(t.id)
                  ? "Enterprise"
                  : undefined
                : String(counts[t.id]),
          })),
          ...extra.map((t) => ({ id: t.id, label: t.label })),
        ]}
      />

      {pluginTab ? (
        (pluginTab.render(ctx) as React.ReactNode)
      ) : locked(tab) ? (
        <LockedFeature feature={locked(tab) as NonNullable<ReturnType<typeof locked>>} />
      ) : tab === "actions" ? (
        <SectionActions
          projectId={p.id}
          sources={["opportunities"]}
          goal="how often you show up where buyers look: every reply, post, video and link above, in one checklist"
        />
      ) : !ai.ready || !ai.web ? (
        <section className="card flex flex-col items-center px-6 py-12 text-center">
          <IconTile icon={MessagesSquare} size={44} />
          <h2 className="mt-3 text-lg font-semibold">
            Finding opportunities needs an AI with web search
          </h2>
          <p className="mt-1 mb-5 text-sm text-text-2">
            Claude Code on this computer or an API key.
          </p>
          <Link href="/settings?tab=ai" className="btn btn-primary">
            Connect AI
          </Link>
        </section>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="max-w-3xl text-sm text-text-2">
              {BLURB[tab]}{" "}
              {runningNow
                ? "Searching now, 3 to 8 minutes."
                : state?.finishedAt
                  ? `Checked ${ago(state.finishedAt)}.`
                  : ""}
              {state?.status === "error" && (
                <span className="text-bad"> Last try failed: {state.error}</span>
              )}
            </p>
            <form action={refreshGrowthPlanAction}>
              <input type="hidden" name="projectId" value={p.id} />
              <input type="hidden" name="what" value="community" />
              <button
                type="submit"
                className="btn btn-secondary btn-sm"
                disabled={runningNow || !p.url}
              >
                <RefreshCw size={13} className={runningNow ? "animate-spin" : undefined} />
                {runningNow ? "Searching…" : has ? "Search again" : "Find opportunities"}
              </button>
            </form>
          </div>

          {items.length > 0 && (
            <FilterBar
              base={base}
              tab={tab}
              f={f}
              platforms={plats}
              efforts={efforts}
              statuses={statuses}
            />
          )}

          {tab === "help" && c?.summary && !f.pl && (
            <section className="card grid gap-5 p-5 md:grid-cols-[1.4fr_1fr]">
              <p className="text-[15px] leading-relaxed">{c.summary}</p>
              <HelpFirst />
            </section>
          )}
          {showReddit && c?.reddit && <RedditGuide plan={c.reddit} />}
          {tab === "seo" && !f.pl && (
            <section className="card flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3 text-sm">
              {seoGsc ? (
                <span className="text-text-2">
                  From Search Console ({seoGsc.site}), last 28 days vs the 28 before · checked{" "}
                  {ago(seoGsc.at)}
                  {seoGsc.error && (
                    <span className="text-bad"> · last check failed: {seoGsc.error}</span>
                  )}
                </span>
              ) : (
                <span className="text-text-2">
                  Connect Search Console to find searches with low click-through, pages almost on
                  page 1 and pages losing clicks.{" "}
                  <Link href={`/p/${p.id}/connect/gsc`} className="text-brand hover:underline">
                    Connect Search Console
                  </Link>
                </span>
              )}
              <Link
                href={`/p/${p.id}/discovery?tab=ai`}
                className="ml-auto text-brand hover:underline"
              >
                AI answers (GEO) →
              </Link>
            </section>
          )}
          {tab === "seo" && c && !f.pl && <DemandPanel demand={c.demand ?? []} />}

          {shown.length ? (
            asCards ? (
              <ul className="grid gap-4 lg:grid-cols-2">{shown.map((i) => i.node)}</ul>
            ) : (
              <section className="card">
                <ul className="divide-y divide-border">{shown.map((i) => i.node)}</ul>
              </section>
            )
          ) : (
            <section className="card">
              <Empty>
                {!has
                  ? "Nothing yet. Click Find opportunities."
                  : items.length
                    ? "Nothing matches these filters."
                    : tab === "media" || (tab === "posts" && !c?.channels)
                      ? "Click Search again to get these ideas: this tab is new."
                      : "Nothing open here right now."}
              </Empty>
            </section>
          )}
        </>
      )}
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="px-4 py-8 text-center text-sm text-text-2">{children}</p>;
}
