import { ListPlus, type LucideIcon, MessagesSquare, PenLine, RefreshCw, Store } from "lucide-react";
import Link from "next/link";
import { refreshGrowthPlanAction } from "@/app/actions";
import { SectionActions } from "@/components/action-list";
import { AutoRefresh } from "@/components/auto-refresh";
import { IconTile, keyOf } from "@/components/bits";
import {
  DemandPanel,
  GapRow,
  gapTodo,
  HelpFirst,
  ListingRow,
  listingTodo,
  PostCard,
  ThreadRow,
} from "@/components/opportunities";
import { pickTab, Tabs } from "@/components/tabs";
import { PageHeader } from "@/components/ui";
import { communityState } from "@/lib/ai/community";
import { aiStatus } from "@/lib/ai/engine";
import { actionStatuses, visibility } from "@/lib/ai/jobs";
import { ago } from "@/lib/format";
import { projectOr404 } from "@/lib/server";

const TABS = [
  { id: "help", label: "Help people", icon: MessagesSquare },
  { id: "posts", label: "Posts to write", icon: PenLine },
  { id: "listings", label: "Get listed", icon: Store },
  { id: "lists", label: "Get on lists", icon: ListPlus },
] as const;
type Tab = (typeof TABS)[number]["id"];

const BLURB: Record<Tab, string> = {
  help: "Open threads where someone is asking for what you make. Answer them well and say you made it.",
  posts:
    "Posts picked from what people actually search: Google searches you already show up for, what people type into Google, and questions in threads. Each one names the search it targets and the proof.",
  listings:
    "Directories, launch sites and review sites that matter for your category, where you aren't listed yet.",
  lists:
    '"Best of" lists, comparison articles and directories that name your competitors but not you. Ask each one to add you.',
};

export default async function OpportunitiesPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const { id } = await params;
  const p = await projectOr404(id);
  const tab = pickTab([...TABS, { id: "actions" as const }], (await searchParams).tab);
  const [ai, comm, vis, status] = await Promise.all([
    aiStatus(p.workspaceId),
    communityState(p),
    visibility(p),
    actionStatuses(p),
  ]);
  const c = comm?.items?.[0];
  const v = vis.v;
  const open = (k: string) => (status.get(k) ?? "open") === "open";
  const rank = { high: 0, medium: 1, low: 2 } as const;
  const listings = (v?.listings ?? [])
    .filter((l) => !l.listed)
    .sort((a, b) => rank[a.priority] - rank[b.priority]);
  const gaps = v?.gaps ?? [];
  const threads = c?.threads ?? [];
  const posts = c?.posts ?? [];
  const byOpen = <T,>(xs: T[], k: (x: T) => string) =>
    [...xs].sort((a, b) => Number(!open(k(a))) - Number(!open(k(b))));

  const counts: Record<Tab, number> = {
    help: threads.filter((t) => open(keyOf("help", t.url))).length,
    posts: posts.filter((x) => open(keyOf("post", x.title))).length,
    listings: listings.filter((l) => open(listingTodo(l).k)).length,
    lists: gaps.filter((g) => open(gapTodo(g).k)).length,
  };

  const fromCommunity = tab === "help" || tab === "posts";
  const state = fromCommunity ? comm : vis.state;
  const runningNow = state?.status === "running";
  const has = fromCommunity ? !!c : !!v;
  const base = `/p/${p.id}/opportunities`;

  return (
    <div className="flex flex-col gap-5">
      {runningNow && <AutoRefresh every={6000} />}
      <PageHeader
        title="Opportunities"
        description="Places to show up and be useful: threads to answer, posts to write, sites to list on and lists to get added to. Signalyst finds them and drafts the words. You do the posting."
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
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
              <div className="num text-xl font-semibold">{counts[t.id]}</div>
              <div className="text-xs text-text-2">{t.label} · open</div>
            </div>
          </Link>
        ))}
      </div>

      <Tabs
        base={base}
        active={tab}
        tabs={[
          ...TABS.map((t) => ({ id: t.id, label: t.label, badge: String(counts[t.id]) })),
          { id: "actions", label: "Actions" },
        ]}
      />

      {tab === "actions" ? (
        <SectionActions
          projectId={p.id}
          sources={["opportunities"]}
          goal="how often you show up where buyers look: every thread, post, listing and list above, in one checklist"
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
                ? `Searching now, 3 to 8 minutes.`
                : state?.finishedAt
                  ? `Checked ${ago(state.finishedAt)}. Signalyst looks again every week.`
                  : ""}
              {state?.status === "error" && (
                <span className="text-bad"> Last try failed: {state.error}</span>
              )}
            </p>
            <form action={refreshGrowthPlanAction}>
              <input type="hidden" name="projectId" value={p.id} />
              <input type="hidden" name="what" value={fromCommunity ? "community" : "visibility"} />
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

          {tab === "help" && c && (
            <>
              <section className="card grid gap-5 p-5 md:grid-cols-[1.4fr_1fr]">
                <p className="text-[15px] leading-relaxed">{c.summary}</p>
                <HelpFirst />
              </section>
              <section className="card">
                {threads.length ? (
                  <ul className="divide-y divide-border">
                    {byOpen(threads, (t) => keyOf("help", t.url)).map((t) => (
                      <ThreadRow key={t.url} t={t} projectId={p.id} />
                    ))}
                  </ul>
                ) : (
                  <Empty>
                    No open threads found this week. The posts give you something to share when one
                    comes up.
                  </Empty>
                )}
              </section>
            </>
          )}

          {tab === "posts" && c && (
            <>
              <DemandPanel demand={c.demand ?? []} />
              <ul className="grid gap-4 md:grid-cols-2">
                {byOpen(
                  [...posts].sort(
                    (a, b) =>
                      ["high", "medium", "low"].indexOf(a.demand ?? "low") -
                      ["high", "medium", "low"].indexOf(b.demand ?? "low"),
                  ),
                  (x) => keyOf("post", x.title),
                ).map((x) => (
                  <PostCard key={x.title} x={x} projectId={p.id} />
                ))}
                {!posts.length && <Empty>No post ideas yet.</Empty>}
              </ul>
            </>
          )}

          {tab === "listings" && v && (
            <section className="card">
              {listings.length ? (
                <ul className="divide-y divide-border">
                  {byOpen(listings, (l) => listingTodo(l).k).map((l) => (
                    <ListingRow key={l.site} l={l} projectId={p.id} />
                  ))}
                </ul>
              ) : (
                <Empty>You're on every site that matters for your category. Nice.</Empty>
              )}
            </section>
          )}

          {tab === "lists" && v && (
            <section className="card">
              {gaps.length ? (
                <ul className="divide-y divide-border">
                  {byOpen(gaps, (g) => gapTodo(g).k).map((g) => (
                    <GapRow key={g.url} g={g} projectId={p.id} />
                  ))}
                </ul>
              ) : (
                <Empty>No lists found that name your competitors and leave you out.</Empty>
              )}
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
