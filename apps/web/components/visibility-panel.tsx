import {
  BadgeCheck,
  Bot,
  Check,
  ExternalLink,
  Link2,
  ListChecks,
  MessageSquare,
  RefreshCw,
  Search,
  ShieldQuestion,
  TrendingUp,
  X,
} from "lucide-react";
import Link from "next/link";
import { refreshGrowthPlanAction, setListingAction } from "@/app/actions";
import { ActionOpen } from "@/components/action-open";
import { AutoRefresh } from "@/components/auto-refresh";
import {
  bareDomain,
  DoneToggle,
  Favicon,
  firstSentences,
  IconTile,
  keyOf,
  Meter,
  More,
  ScoreRing,
} from "@/components/bits";
import { Chip, Panel, type Tone } from "@/components/viz";
import { aiStatus } from "@/lib/ai/engine";
import { doneSet, type Proof, type Visibility, visibility } from "@/lib/ai/jobs";
import { ago } from "@/lib/format";

type P = { id: string; workspaceId: string; url: string | null; name: string };

const PROOF: Record<Proof, { label: string; tone: Tone }> = {
  api: { label: "Official API", tone: "good" },
  verified: { label: "Page checked", tone: "good" },
  unverified: { label: "Found by search", tone: "warn" },
  you: { label: "You said", tone: "brand" },
};

function ProofChip({ proof }: { proof?: Proof }) {
  if (!proof) return null;
  const x = PROOF[proof];
  return (
    <Chip tone={x.tone}>
      {proof === "unverified" ? <ShieldQuestion size={11} /> : <BadgeCheck size={11} />}
      {x.label}
    </Chip>
  );
}

function posTone(pos: number): Tone {
  return pos <= 3 ? "good" : pos <= 10 ? "brand" : pos <= 20 ? "warn" : "neutral";
}

function Pos({ pos }: { pos: number }) {
  return (
    <Chip tone={posTone(pos)}>
      <span className="num">#{pos % 1 ? pos.toFixed(1) : pos}</span>
    </Chip>
  );
}

export function visibilityScore(v: Visibility) {
  const share = (a: number, b: number) => (b ? a / b : 0);
  const rank = share(
    v.searches.filter((s) => s.youRank != null && s.youRank <= 10).length,
    v.searches.length,
  );
  const list = share(v.listings.filter((l) => l.listed).length, v.listings.length);
  const ai = share(v.aiAnswers.filter((a) => a.mentioned).length, v.aiAnswers.length);
  const links = Math.min(1, v.backlinks.length / 15);
  return Math.round(100 * (0.3 * rank + 0.3 * list + 0.2 * ai + 0.2 * links));
}

function ListingTile({ l, projectId }: { l: Visibility["listings"][number]; projectId: string }) {
  const domain = l.domain ?? bareDomain(l.url);
  return (
    <li className="card flex flex-col gap-2 px-4 py-3">
      <div className="flex items-center gap-2.5">
        <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-surface">
          <Favicon domain={domain} size={20} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold">{l.site}</div>
          <div className="truncate text-xs text-text-2">{domain}</div>
        </div>
        {l.listed ? (
          <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-good text-white">
            <Check size={14} strokeWidth={3} />
          </span>
        ) : (
          <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-muted text-text-2">
            <X size={14} strokeWidth={3} />
          </span>
        )}
      </div>
      <p className="line-clamp-2 text-xs text-text-2">{l.note}</p>
      <div className="mt-auto flex flex-wrap items-center gap-1.5">
        {l.listed ? (
          <ProofChip proof={l.proof} />
        ) : (
          <Chip tone={l.priority === "high" ? "bad" : l.priority === "medium" ? "warn" : "neutral"}>
            {l.priority} priority
          </Chip>
        )}
        {l.listed && l.url && (
          <a
            href={l.url}
            target="_blank"
            rel="noreferrer"
            className="text-xs text-brand hover:underline"
          >
            Open
          </a>
        )}
        {!l.listed && l.submitUrl && (
          <a
            href={l.submitUrl}
            target="_blank"
            rel="noreferrer"
            className="text-xs text-brand hover:underline"
          >
            Submit
          </a>
        )}
        <details className="group ml-auto">
          <summary className="cursor-pointer list-none text-xs text-text-2 hover:text-text">
            {l.listed ? "Wrong?" : "I'm listed"}
          </summary>
          <form action={setListingAction} className="mt-2 flex gap-1.5">
            <input type="hidden" name="projectId" value={projectId} />
            <input type="hidden" name="site" value={l.site} />
            <input type="hidden" name="listed" value={l.listed ? "0" : "1"} />
            {!l.listed && (
              <input
                name="url"
                placeholder="Link to your page"
                className="input h-7 min-w-0 flex-1 text-xs"
              />
            )}
            <button type="submit" className="btn btn-secondary btn-sm">
              {l.listed ? "Not listed" : "Save"}
            </button>
          </form>
        </details>
      </div>
    </li>
  );
}

/** Where you show up on the web, and where you don't. */
export async function VisibilityPanel({ p }: { p: P }) {
  const [ai, { state, v }, done] = await Promise.all([
    aiStatus(p.workspaceId),
    visibility(p),
    doneSet(p),
  ]);
  const runningNow = state?.status === "running";
  if (!ai.ready || !ai.web)
    return (
      <section className="card flex flex-col items-center px-6 py-12 text-center">
        <IconTile icon={Search} size={44} />
        <h2 className="mt-3 text-lg font-semibold">Visibility needs an AI with web search</h2>
        <p className="mt-1 mb-5 text-sm text-text-2">
          Claude Code on this computer or an Anthropic key.
        </p>
        <Link href="/settings?tab=ai" className="btn btn-primary">
          Connect AI
        </Link>
      </section>
    );

  const header = (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-text-2">
        {runningNow
          ? `${ai.label} is searching the web, then Signalyst opens every page it finds to check it. 3 to 8 minutes.`
          : state?.finishedAt
            ? `Checked ${ago(state.finishedAt)}.`
            : "Checks where you show up on the web, and where your competitors do and you don't."}
        {state?.status === "error" && (
          <span className="text-bad"> Last try failed: {state.error}</span>
        )}
      </p>
      <form action={refreshGrowthPlanAction}>
        <input type="hidden" name="projectId" value={p.id} />
        <input type="hidden" name="what" value="visibility" />
        <button type="submit" className="btn btn-secondary btn-sm" disabled={runningNow || !p.url}>
          <RefreshCw size={13} className={runningNow ? "animate-spin" : undefined} />
          {runningNow ? "Checking…" : v ? "Check again" : "Check my visibility"}
        </button>
      </form>
    </div>
  );
  if (!v)
    return (
      <div className="flex flex-col gap-5">
        {runningNow && <AutoRefresh every={6000} />}
        {header}
      </div>
    );

  const listed = v.listings.filter((l) => l.listed);
  const ranked = v.searches.filter((s) => s.youRank != null && s.youRank <= 10).length;
  const named = v.aiAnswers.filter((a) => a.mentioned).length;
  const score = visibilityScore(v);
  const stats = [
    {
      icon: TrendingUp,
      label: "Buyer searches on page 1",
      value: ranked,
      of: v.searches.length,
      tone: "brand" as Tone,
    },
    {
      icon: ListChecks,
      label: "Listed on key sites",
      value: listed.length,
      of: v.listings.length,
      tone: "good" as Tone,
    },
    {
      icon: Bot,
      label: "Named in AI answers",
      value: named,
      of: v.aiAnswers.length,
      tone: "warn" as Tone,
    },
    {
      icon: Link2,
      label: "Pages that mention you",
      value: v.backlinks.length,
      of: 0,
      tone: "brand" as Tone,
    },
  ];

  const wins = [
    ...v.listings
      .filter((l) => !l.listed && l.priority === "high")
      .map((l) => ({
        k: keyOf("win", l.site),
        domain: l.domain ?? bareDomain(l.url),
        title: `Get listed on ${l.site}`,
        sub: l.note,
        href: l.submitUrl,
      })),
    ...v.gaps.slice(0, 3).map((g) => ({
      k: keyOf("win", g.url),
      domain: bareDomain(g.url),
      title: `Ask to be added: ${g.source}`,
      sub: `Lists ${g.competitors.slice(0, 3).join(", ")}`,
      href: g.url,
    })),
  ];
  const openWins = [...wins].sort((a, b) => Number(done.has(a.k)) - Number(done.has(b.k)));
  const keywords = (v.keywords ?? []).slice(0, 10);
  const maxImp = Math.max(1, ...keywords.map((k) => k.impressions));
  const listings = [...v.listings].sort(
    (a, b) =>
      Number(b.listed) - Number(a.listed) ||
      ["high", "medium", "low"].indexOf(a.priority) - ["high", "medium", "low"].indexOf(b.priority),
  );

  return (
    <div className="flex flex-col gap-5">
      {runningNow && <AutoRefresh every={6000} />}
      {header}

      <section className="card grid gap-5 p-5 lg:grid-cols-[auto_minmax(0,1fr)]">
        <div className="flex items-center gap-4">
          <ScoreRing value={score} size={104} label="visibility" />
          <p className="max-w-[16rem] text-sm text-text-2 lg:hidden">{firstSentences(v.summary)}</p>
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <p className="hidden text-[15px] leading-snug font-medium lg:block">
            {firstSentences(v.summary, 2)}
          </p>
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            {stats.map((s) => (
              <div
                key={s.label}
                className="flex flex-col gap-2 rounded-lg border border-border px-3 py-2.5"
              >
                <div className="flex items-center gap-2">
                  <IconTile icon={s.icon} tone={s.tone} size={26} />
                  <span className="text-xs text-text-2">{s.label}</span>
                </div>
                <div className="num text-xl font-semibold">
                  {s.value}
                  {s.of > 0 && <span className="text-sm font-normal text-text-2"> / {s.of}</span>}
                </div>
                {s.of > 0 && <Meter value={s.value} max={s.of} tone={s.tone} />}
              </div>
            ))}
          </div>
        </div>
      </section>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <Panel
          title="What you show up for on Google"
          sub="Search Console, last 28 days"
          right={keywords.length ? <ProofChip proof="api" /> : undefined}
        >
          {keywords.length === 0 ? (
            <p className="text-sm text-text-2">
              {v.keywords === null || v.keywords === undefined ? (
                <>
                  <Link href={`/p/${p.id}/connect/gsc`} className="text-brand hover:underline">
                    Connect Search Console
                  </Link>{" "}
                  to see Google's own positions for your site.
                </>
              ) : (
                "No searches showed your site yet."
              )}
            </p>
          ) : (
            <ul className="flex flex-col gap-2.5">
              {keywords.map((k) => (
                <li
                  key={k.query}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1"
                >
                  <span className="truncate text-sm">{k.query}</span>
                  <Pos pos={k.position} />
                  <Meter value={k.impressions} max={maxImp} />
                  <span className="num text-right text-xs text-text-2">
                    {k.impressions} seen · {k.clicks} clicks
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel
          title="Fastest wins"
          right={<Chip tone="good">{wins.filter((w) => !done.has(w.k)).length} open</Chip>}
        >
          {wins.length === 0 ? (
            <p className="text-sm text-text-2">Nothing urgent. Nice.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-border">
              {openWins.slice(0, 5).map((w) => {
                const d = done.has(w.k);
                return (
                  <li
                    key={w.k}
                    className={`flex items-start gap-2.5 py-2.5 first:pt-0 ${d ? "opacity-55" : ""}`}
                  >
                    <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-border">
                      <Favicon domain={w.domain} size={16} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className={`text-sm font-medium ${d ? "line-through" : ""}`}>
                        <ActionOpen
                          projectId={p.id}
                          k={w.k}
                          title={w.title}
                          hint={`${w.sub ?? ""} ${w.href ? `Link: ${w.href}` : ""} Free submissions only.`}
                        >
                          {w.title}
                        </ActionOpen>
                      </div>
                      <div className="truncate text-xs text-text-2">{w.sub}</div>
                    </div>
                    <DoneToggle projectId={p.id} k={w.k} done={d} />
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
      </div>

      <section className="card overflow-x-auto">
        <div className="card-header">
          <h2 className="card-title">Buyer searches</h2>
          <span className="text-xs text-text-2">
            Google position from Search Console when it has one
          </span>
        </div>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-xs text-text-2">
              <th className="px-5 py-2.5 text-left font-medium">Search</th>
              <th className="px-3 py-2.5 text-left font-medium">You</th>
              <th className="px-5 py-2.5 text-left font-medium">Who shows up instead</th>
            </tr>
          </thead>
          <tbody>
            {v.searches.map((s) => (
              <tr key={s.query} className="border-b border-border last:border-0">
                <td className="px-5 py-2.5">
                  <span className="inline-flex items-center gap-2">
                    <Search size={13} className="shrink-0 text-text-2" />
                    {s.query}
                  </span>
                </td>
                <td className="px-3 py-2.5 whitespace-nowrap">
                  {s.google ? (
                    <span className="inline-flex items-center gap-1.5">
                      <Pos pos={s.google.position} />
                      <span className="num text-xs text-text-2">{s.google.impressions} seen</span>
                    </span>
                  ) : s.youRank ? (
                    <Pos pos={s.youRank} />
                  ) : (
                    <Chip>not seen</Chip>
                  )}
                </td>
                <td className="px-5 py-2.5">
                  <div className="flex flex-wrap gap-1.5">
                    {s.topSites.slice(0, 3).map((t) => (
                      <span
                        key={t}
                        className="inline-flex items-center gap-1.5 rounded-full border border-border px-2 py-0.5 text-xs"
                      >
                        <Favicon domain={t} size={12} /> {bareDomain(t)}
                      </span>
                    ))}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <div>
        <div className="mb-2.5 flex items-baseline justify-between gap-3">
          <h2 className="text-sm font-semibold text-text-2">
            Listings{" "}
            <span className="num font-normal">
              · {listed.length} of {v.listings.length}
            </span>
          </h2>
          <span className="text-xs text-text-2">Wrong? Use "I'm listed" on a tile.</span>
        </div>
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {listings.map((l) => (
            <ListingTile key={l.site} l={l} projectId={p.id} />
          ))}
        </ul>
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-2">
        {v.hn && v.hn.length > 0 && (
          <Panel
            title="Hacker News"
            sub="From HN's own search"
            right={<Favicon domain="news.ycombinator.com" size={20} />}
          >
            <ul className="flex flex-col divide-y divide-border">
              {v.hn.slice(0, 6).map((h) => (
                <li key={h.url} className="flex items-center gap-3 py-2 first:pt-0">
                  <div className="flex w-12 shrink-0 flex-col items-center rounded-md bg-muted py-1">
                    <span className="num text-sm font-semibold">{h.points}</span>
                    <span className="text-[10px] text-text-2">points</span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <a
                      href={h.url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-sm font-medium hover:underline"
                    >
                      {h.title}
                    </a>
                    <div className="flex items-center gap-2 text-xs text-text-2">
                      {h.show && <Chip tone="brand">Show HN</Chip>}
                      <span className="inline-flex items-center gap-1">
                        <MessageSquare size={11} /> {h.comments}
                      </span>
                      <span className="num">{h.date}</span>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </Panel>
        )}
        <Panel title="AI answers" sub="Are you named when buyers ask an AI?">
          <ul className="flex flex-col gap-2.5">
            {v.aiAnswers.map((a) => (
              <li key={a.question} className="flex gap-2.5">
                {a.mentioned ? (
                  <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-good text-white">
                    <Check size={12} strokeWidth={3} />
                  </span>
                ) : (
                  <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-muted text-text-2">
                    <X size={12} strokeWidth={3} />
                  </span>
                )}
                <div className="min-w-0">
                  <div className="text-sm">{a.question}</div>
                  {a.whoIsMentioned.length > 0 && (
                    <div className="mt-1 flex flex-wrap gap-1">
                      {a.whoIsMentioned.slice(0, 5).map((w) => (
                        <span key={w} className="rounded-full bg-muted px-2 py-0.5 text-[11px]">
                          {w}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <Panel title="Pages that list your competitors, not you" sub="Ask each one to add you">
        {v.gaps.length === 0 ? (
          <p className="text-sm text-text-2">None found.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {v.gaps.slice(0, 5).map((g) => (
              <GapRow key={g.url} g={g} />
            ))}
            <More count={v.gaps.length - 5}>
              <ul className="flex flex-col divide-y divide-border">
                {v.gaps.slice(5).map((g) => (
                  <GapRow key={g.url} g={g} />
                ))}
              </ul>
            </More>
          </ul>
        )}
      </Panel>

      <Panel title="Pages that mention you" sub="Backlinks and mentions, each page opened to check">
        {v.backlinks.length === 0 ? (
          <p className="text-sm text-text-2">No pages found yet.</p>
        ) : (
          <ul className="grid gap-x-6 md:grid-cols-2">
            {v.backlinks.map((b) => (
              <li key={b.url} className="flex items-center gap-2.5 border-b border-border py-2">
                <Favicon domain={bareDomain(b.url)} size={16} />
                <a
                  href={b.url}
                  target="_blank"
                  rel="noreferrer"
                  className="min-w-0 flex-1 truncate text-sm hover:underline"
                >
                  {b.source}
                </a>
                <span className="text-[11px] text-text-2">{b.type}</span>
                {b.proof === "unverified" ? (
                  <ShieldQuestion size={14} className="text-warn" aria-label="Found by search" />
                ) : (
                  <BadgeCheck size={14} className="text-good" aria-label="Checked" />
                )}
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <p className="flex flex-wrap items-center gap-2 text-xs text-text-2">
        How this is checked: <ProofChip proof="api" /> Hacker News and Search Console APIs.
        <ProofChip proof="verified" /> Signalyst opened the page and saw your name.
        <ProofChip proof="unverified" /> Found by web search; the site blocks automatic checks.
      </p>
    </div>
  );
}

function GapRow({ g }: { g: Visibility["gaps"][number] }) {
  return (
    <li className="flex items-center gap-3 py-2.5">
      <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border">
        <Favicon domain={bareDomain(g.url)} size={16} />
      </span>
      <div className="min-w-0 flex-1">
        <a
          href={g.url}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 text-sm font-medium hover:underline"
        >
          {g.source} <ExternalLink size={11} />
        </a>
        <div className="truncate text-xs text-text-2">{g.why}</div>
      </div>
      <div className="hidden flex-wrap justify-end gap-1 sm:flex">
        {g.competitors.slice(0, 3).map((c) => (
          <span key={c} className="rounded-full bg-muted px-2 py-0.5 text-[11px]">
            {c}
          </span>
        ))}
      </div>
    </li>
  );
}
