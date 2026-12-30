/**
 * Competitor intelligence UI: the you-vs-them bars, the ranked board, the
 * monitoring feed (every change with its source link) and the full profile page.
 */
import { competitorFeed, listCompetitors } from "@signalyst/db";
import { addDays, todayIso } from "@signalyst/shared";
import {
  AppWindow,
  ArrowDownRight,
  ArrowUpRight,
  BadgeCheck,
  Ban,
  BriefcaseBusiness,
  CircleCheck,
  CircleDollarSign,
  ExternalLink,
  Globe,
  type LucideIcon,
  Megaphone,
  MessageSquareQuote,
  Newspaper,
  Package,
  RefreshCw,
  Rocket,
  ScanSearch,
  Search,
  ShieldQuestion,
  Star,
  Tag,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  TrendingUp,
  Users,
} from "lucide-react";
import Link from "next/link";
import { cache } from "react";
import { pullCompetitorAction, removeCompetitorAction } from "@/app/actions";
import { ActionOpen } from "@/components/action-open";
import { AutoRefresh } from "@/components/auto-refresh";
import { DoneToggle, Favicon, keyOf, More, ScoreRing } from "@/components/bits";
import { Chip, Panel, type Tone } from "@/components/viz";
import { aiStatus } from "@/lib/ai/engine";
import {
  CAT_LABEL,
  CATS,
  type Cat,
  isPulling,
  overall,
  type Proof,
  type RivalProfile,
  type RivalState,
  rivalState,
} from "@/lib/ai/rivals";
import { ago, shortDate } from "@/lib/format";
import { db } from "@/lib/server";
import { googleQueries } from "@/lib/web-checks";

type P = { id: string; workspaceId: string; name: string; url: string | null };

export const CAT_ICON: Record<Cat, LucideIcon> = {
  product: Package,
  pricing: CircleDollarSign,
  website: ScanSearch,
  visibility: Globe,
  search: Search,
  social: Users,
  reviews: Star,
  momentum: TrendingUp,
};

const KIND_ICON: Record<string, LucideIcon> = {
  pricing: Tag,
  launch: Rocket,
  hiring: BriefcaseBusiness,
  page: Newspaper,
  press: Megaphone,
  review: Star,
  listing: Globe,
  social: Users,
  seo: ScanSearch,
  rank: TrendingUp,
};

export const loadRivals = cache(async (p: P) => {
  const rows = await listCompetitors(db(), p.id);
  const states = await Promise.all(rows.map((r) => rivalState(p.workspaceId, r.id)));
  return rows
    .map((r, i) => ({ ...r, state: states[i] ?? null, pulling: isPulling(r.id) }))
    .sort(
      (a, b) =>
        Number(Boolean(b.state?.profile)) - Number(Boolean(a.state?.profile)) ||
        (b.state?.profile?.match ?? 0) - (a.state?.profile?.match ?? 0),
    );
});

// ---------- small pieces ----------

function ProofChip({ proof }: { proof: Proof | "link" }) {
  const map = {
    api: ["Official API", "good"],
    verified: ["Page checked", "good"],
    search: ["Found by search", "neutral"],
    you: ["You said so", "brand"],
    link: ["On their site", "neutral"],
  } as const;
  const [label, tone] = map[proof];
  return (
    <Chip tone={tone}>
      {tone === "good" ? <BadgeCheck size={11} /> : <ShieldQuestion size={11} />}
      {label}
    </Chip>
  );
}

/** Centre line = level. Green to the right when you're ahead, red to the left when behind. */
export function GapBar({ you, them, height = 8 }: { you: number; them: number; height?: number }) {
  const gap = Math.max(-100, Math.min(100, you - them));
  const w = Math.abs(gap) / 2;
  return (
    <div className="relative w-full rounded-full bg-muted" style={{ height }}>
      <span className="absolute top-[-3px] bottom-[-3px] left-1/2 w-px bg-text-2/50" />
      <span
        className={`absolute top-0 bottom-0 rounded-full ${gap >= 0 ? "bg-good" : "bg-bad"}`}
        style={
          gap >= 0 ? { left: "50%", width: `${Math.max(w, 1)}%` } : { right: "50%", width: `${w}%` }
        }
      />
    </div>
  );
}

function verdict(gap: number) {
  if (gap >= 8) return { text: `Ahead by ${gap}`, tone: "good" as Tone, Icon: ArrowUpRight };
  if (gap <= -8) return { text: `Behind by ${-gap}`, tone: "bad" as Tone, Icon: ArrowDownRight };
  return { text: "About level", tone: "neutral" as Tone, Icon: TrendingUp };
}

function PullButton({
  projectId,
  rival,
  label,
  disabled,
}: {
  projectId: string;
  rival: { id: string };
  label: string;
  disabled?: boolean;
}) {
  return (
    <form action={pullCompetitorAction}>
      <input type="hidden" name="projectId" value={projectId} />
      <input type="hidden" name="competitorId" value={rival.id} />
      <button type="submit" className="btn btn-secondary btn-sm" disabled={disabled}>
        <RefreshCw size={13} /> {label}
      </button>
    </form>
  );
}

function pullNote(s: RivalState | null, pulling: boolean) {
  if (pulling || s?.status === "running") return "Pulling now · 1–3 minutes";
  if (s?.status === "error") return `Last pull failed: ${s.error}`;
  if (s?.profile) return `Checked ${ago(s.profile.checkedAt)}`;
  return "Not pulled yet";
}

// ---------- the board (Compare tab) ----------

export async function RivalBoard({ p }: { p: P }) {
  const [rivals, ai] = await Promise.all([loadRivals(p), aiStatus(p.workspaceId)]);
  const busy = rivals.some((r) => r.pulling || r.state?.status === "running");
  const pulled = rivals.filter((r) => r.state?.profile);
  const suggestions = pulled.flatMap((r) =>
    (r.state?.profile?.suggestions ?? []).map((s) => ({ ...s, rival: r })),
  );
  return (
    <div className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
      {busy && <AutoRefresh every={6000} />}
      <section className="card overflow-hidden">
        <div className="card-header">
          <div>
            <h2 className="card-title">Where you stand</h2>
            <div className="mt-0.5 text-xs text-text-2">
              Ranked by how closely buyers compare you. The bar is you vs them across 8 areas.
            </div>
          </div>
        </div>
        <ul className="divide-y divide-border">
          {rivals.map((r) => {
            const prof = r.state?.profile;
            const o = prof ? overall(prof.scores) : null;
            const v = o ? verdict(o.gap) : null;
            return (
              <li key={r.id} className="px-5 py-3.5">
                <div className="flex items-center gap-3">
                  <Favicon domain={r.domain} size={22} />
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/p/${p.id}/competitors/${r.id}`}
                      className="text-sm font-semibold hover:underline"
                    >
                      {r.name}
                    </Link>
                    <div className="truncate text-xs text-text-2">
                      {prof?.summary || pullNote(r.state, r.pulling)}
                    </div>
                  </div>
                  {prof ? (
                    <div className="flex shrink-0 items-center gap-1.5">
                      <Chip tone="brand">{prof.match}% match</Chip>
                      <Chip
                        tone={
                          prof.threat === "high"
                            ? "bad"
                            : prof.threat === "medium"
                              ? "warn"
                              : "neutral"
                        }
                      >
                        {prof.threat} threat
                      </Chip>
                    </div>
                  ) : (
                    <PullButton
                      projectId={p.id}
                      rival={r}
                      label={r.pulling || r.state?.status === "running" ? "Pulling…" : "Pull data"}
                      disabled={!ai.ready || r.pulling || r.state?.status === "running"}
                    />
                  )}
                </div>
                {prof && o && v && (
                  <div className="mt-3 grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1.5">
                    <GapBar you={o.you} them={o.them} height={10} />
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-medium ${v.tone === "good" ? "text-good" : v.tone === "bad" ? "text-bad" : "text-text-2"}`}
                    >
                      <v.Icon size={13} /> {v.text}
                    </span>
                    <div className="col-span-2 mt-1 grid grid-cols-4 gap-x-3 gap-y-1.5 sm:grid-cols-8">
                      {CATS.map((c) => {
                        const s = prof.scores[c];
                        const Icon = CAT_ICON[c];
                        return (
                          <div
                            key={c}
                            title={`${CAT_LABEL[c]}: you ${s.you}, them ${s.them}. ${s.why}`}
                          >
                            <div className="mb-1 flex items-center gap-1 text-[10px] text-text-2">
                              <Icon size={10} /> <span className="truncate">{CAT_LABEL[c]}</span>
                            </div>
                            <GapBar you={s.you} them={s.them} height={5} />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>
      <Panel
        title="What to do about them"
        sub={
          pulled.length
            ? "From the competitors you've pulled"
            : "Pull a competitor to get suggestions"
        }
      >
        {suggestions.length === 0 ? (
          <p className="py-6 text-center text-sm text-text-2">Nothing yet.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {suggestions.slice(0, 6).map((s) => {
              const Icon = CAT_ICON[s.category];
              const k = keyOf("rival", s.text);
              return (
                <li key={k} className="flex items-start gap-2.5">
                  <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-brand/10 text-brand">
                    <Icon size={14} />
                  </span>
                  <div className="min-w-0 flex-1 text-sm">
                    <ActionOpen
                      projectId={p.id}
                      k={k}
                      title={s.text}
                      hint={`Because of competitor ${s.rival.name} (${s.rival.domain}). ${s.url ? `Source: ${s.url}` : ""}`}
                    >
                      {s.text}
                    </ActionOpen>
                    <div className="mt-0.5 flex items-center gap-1.5 text-xs text-text-2">
                      <Favicon domain={s.rival.domain} size={12} /> {s.rival.name} ·{" "}
                      {CAT_LABEL[s.category]}
                      {s.url && (
                        <a
                          href={s.url}
                          target="_blank"
                          rel="noreferrer"
                          className="hover:text-text"
                        >
                          <ExternalLink size={11} />
                        </a>
                      )}
                    </div>
                  </div>
                  <DoneToggle projectId={p.id} k={k} />
                </li>
              );
            })}
          </ul>
        )}
        {suggestions.length > 6 && (
          <Link
            href={`/p/${p.id}/actions?src=competitors`}
            className="mt-3 inline-block text-sm text-brand hover:underline"
          >
            All {suggestions.length} in Actions →
          </Link>
        )}
      </Panel>
    </div>
  );
}

// ---------- monitoring feed ----------

export async function MonitoringFeed({
  p,
  competitorId,
  limit = 60,
  decision,
}: {
  p: P;
  competitorId?: string;
  limit?: number;
  /** Show only changes labelled this way. */
  decision?: string;
}) {
  const { eventLabels, DECISION_LABEL, AREA_LABEL } = await import("@/lib/decisions");
  const [feed, rivals, labels] = await Promise.all([
    competitorFeed(db(), p.id, addDays(todayIso(), -180), 200),
    listCompetitors(db(), p.id),
    eventLabels(p),
  ]);
  const domain = new Map(rivals.map((r) => [r.id, r.domain]));
  // The same change logged twice (repeated pulls) shows once, newest first.
  const seen = new Set<string>();
  const rows = feed
    .filter((e) => {
      const k = `${e.competitorId}|${e.title.toLowerCase()}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .filter((e) => !competitorId || e.competitorId === competitorId)
    .filter((e) => !decision || labels[e.id]?.d === decision)
    .slice(0, limit);
  if (!rows.length)
    return (
      <p className="py-8 text-center text-sm text-text-2">
        Nothing spotted yet. Every pull compares with the last one; changes show up here with a link
        to the source.
      </p>
    );
  const byDay = new Map<string, typeof rows>();
  for (const e of rows) byDay.set(e.occurredAt, [...(byDay.get(e.occurredAt) ?? []), e]);
  return (
    <div className="flex flex-col gap-5">
      {[...byDay].map(([day, items]) => (
        <div key={day}>
          <div className="mb-2 text-xs font-medium text-text-2">{shortDate(day)}</div>
          <ul className="flex flex-col gap-2">
            {items.map((e) => {
              const Icon = KIND_ICON[e.kind] ?? Globe;
              return (
                <li key={e.id} className="flex items-start gap-3">
                  <span
                    className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-border ${
                      e.importance === "high" ? "bg-brand/10 text-brand" : "bg-muted text-text-2"
                    }`}
                  >
                    <Icon size={14} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 text-sm">
                      {!competitorId && (
                        <span className="inline-flex items-center gap-1 font-medium">
                          <Favicon domain={domain.get(e.competitorId)} size={13} />
                          {e.competitor}
                        </span>
                      )}
                      {e.url ? (
                        <a
                          href={e.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 hover:text-brand hover:underline"
                        >
                          {e.title} <ExternalLink size={11} className="shrink-0 text-text-2" />
                        </a>
                      ) : (
                        <span>{e.title}</span>
                      )}
                      {labels[e.id] ? (
                        <Chip
                          tone={
                            labels[e.id]?.d === "act"
                              ? "bad"
                              : labels[e.id]?.d === "watch"
                                ? "warn"
                                : "neutral"
                          }
                        >
                          {DECISION_LABEL[labels[e.id]?.d ?? "ignore"]} ·{" "}
                          {AREA_LABEL[labels[e.id]?.area ?? "other"]}
                        </Chip>
                      ) : (
                        e.importance === "high" && <Chip tone="bad">Important</Chip>
                      )}
                    </div>
                    {labels[e.id] && labels[e.id]?.d !== "ignore" ? (
                      <p className="mt-0.5 text-xs text-text-2">
                        {labels[e.id]?.why}
                        {labels[e.id]?.move && (
                          <>
                            {" "}
                            <span className="font-medium text-text">Move:</span>{" "}
                            {labels[e.id]?.move}
                          </>
                        )}
                      </p>
                    ) : (
                      e.note && <p className="mt-0.5 text-xs text-text-2">{e.note}</p>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

// ---------- profile page ----------

function Card({
  cat,
  children,
  right,
}: {
  cat: Cat;
  children: React.ReactNode;
  right?: React.ReactNode;
}) {
  const Icon = CAT_ICON[cat];
  return (
    <section className="card min-w-0 px-5 py-4">
      <div className="mb-3 flex items-center gap-2">
        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand/10 text-brand">
          <Icon size={14} />
        </span>
        <h3 className="text-[15px] font-semibold">{CAT_LABEL[cat]}</h3>
        <span className="ml-auto">{right}</span>
      </div>
      {children}
    </section>
  );
}

function Fact({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-lg bg-muted px-3 py-2">
      <div className="text-[11px] text-text-2">{label}</div>
      <div className="num text-sm font-semibold">{value}</div>
    </div>
  );
}

function Stars({ value }: { value: number | null }) {
  if (value == null) return <span className="text-text-2">–</span>;
  return (
    <span className="inline-flex items-center gap-0.5 text-warn">
      <Star size={12} className="fill-current" />
      <span className="num text-text">{value.toFixed(1)}</span>
    </span>
  );
}

const nf = (n: number) => (n >= 10000 ? `${Math.round(n / 1000)}k` : n.toLocaleString());

function ScoreTag({ s }: { s: { you: number; them: number } }) {
  const v = verdict(s.you - s.them);
  return <Chip tone={v.tone}>{v.text}</Chip>;
}

export async function RivalProfilePage({
  p,
  rival,
}: {
  p: P;
  rival: { id: string; name: string; domain: string; createdAt: string };
}) {
  const [s, ai, gsc] = await Promise.all([
    rivalState(p.workspaceId, rival.id),
    aiStatus(p.workspaceId),
    googleQueries(p.id),
  ]);
  const pulling = isPulling(rival.id) || s?.status === "running";
  const prof: RivalProfile | undefined = s?.profile;
  const hero = (
    <section className="card overflow-hidden">
      {pulling && <AutoRefresh every={6000} />}
      <div className="grid gap-0 md:grid-cols-[320px_1fr]">
        <div className="relative hidden min-h-[200px] bg-muted md:block">
          <div className="absolute inset-0 flex items-center justify-center">
            <Favicon domain={rival.domain} size={40} />
          </div>
          <div
            className="absolute inset-0 bg-cover bg-top"
            style={{ backgroundImage: `url(/api/shot/c-${rival.id})` }}
          />
        </div>
        <div className="flex flex-col gap-3 px-6 py-5">
          <div className="flex flex-wrap items-center gap-3">
            <Favicon domain={rival.domain} size={32} />
            <div className="min-w-0 flex-1">
              <h1 className="text-2xl font-semibold tracking-tight">{rival.name}</h1>
              <a
                href={`https://${rival.domain}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-sm text-brand hover:underline"
              >
                {rival.domain} <ExternalLink size={12} />
              </a>
            </div>
            {prof && <ScoreRing value={prof.match} size={64} label="match" />}
          </div>
          {prof?.summary && <p className="text-sm">{prof.summary}</p>}
          <div className="flex flex-wrap items-center gap-2 text-xs text-text-2">
            {prof && (
              <Chip
                tone={
                  prof.threat === "high" ? "bad" : prof.threat === "medium" ? "warn" : "neutral"
                }
              >
                {prof.threat} threat
              </Chip>
            )}
            <span>{pullNote(s, pulling)}</span>
            <span>· Watching since {shortDate(rival.createdAt)}</span>
          </div>
          <div className="mt-auto flex flex-wrap gap-2">
            <PullButton
              projectId={p.id}
              rival={rival}
              label={pulling ? "Pulling…" : prof ? "Refresh now" : "Pull data"}
              disabled={!ai.ready || pulling}
            />
            <form action={removeCompetitorAction}>
              <input type="hidden" name="projectId" value={p.id} />
              <input type="hidden" name="competitorId" value={rival.id} />
              <button type="submit" className="btn btn-ghost btn-sm hover:!text-bad">
                <Trash2 size={13} /> Stop watching
              </button>
            </form>
          </div>
        </div>
      </div>
    </section>
  );

  if (!prof)
    return (
      <div className="flex flex-col gap-4">
        {hero}
        <section className="card px-6 py-10 text-center">
          <h2 className="text-lg font-semibold">
            {pulling ? "Pulling everything public…" : "Not pulled yet"}
          </h2>
          <p className="mx-auto mt-1 max-w-lg text-sm text-text-2">
            {pulling
              ? "Reading their site and pricing, App Store, job boards, blog, Hacker News and social accounts, then one AI web search for listings, reviews and news. Every link gets opened to check it."
              : "Pull to fill 8 areas: product, pricing, website, visibility, search, social, reviews and momentum. Then Signalyst re-checks weekly and lists what changed."}
          </p>
          {!ai.ready && (
            <Link href="/settings?tab=ai" className="btn btn-primary mt-4">
              Connect AI
            </Link>
          )}
        </section>
      </div>
    );

  const f = prof.facts;
  const o = overall(prof.scores);
  const v = verdict(o.gap);
  // Your best Google position for a search: exact, or a query that contains all its words.
  const posFor = (kw: string) => {
    const words = kw
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => w.length > 2);
    const hits = (gsc ?? []).filter((q) => {
      const ql = q.query.toLowerCase();
      return ql === kw.toLowerCase() || (words.length > 0 && words.every((w) => ql.includes(w)));
    });
    return hits.length ? Math.min(...hits.map((h) => h.position)) : null;
  };
  return (
    <div className="flex flex-col gap-4">
      {hero}

      <div className="grid items-start gap-4 lg:grid-cols-[1.4fr_1fr]">
        <Panel
          title={`You vs ${rival.name}`}
          sub="Same 8 areas for both. Right of the line = you're ahead."
          right={<Chip tone={v.tone}>{v.text}</Chip>}
        >
          <ul className="flex flex-col gap-3">
            {CATS.map((c) => {
              const sc = prof.scores[c];
              const Icon = CAT_ICON[c];
              return (
                <li key={c}>
                  <div className="mb-1 flex items-center gap-2 text-sm">
                    <Icon size={14} className="text-text-2" />
                    <span className="font-medium">{CAT_LABEL[c]}</span>
                    <span className="num ml-auto text-xs text-text-2">
                      you {sc.you} · them {sc.them}
                    </span>
                  </div>
                  <GapBar you={sc.you} them={sc.them} />
                  {sc.why && <div className="mt-1 text-xs text-text-2">{sc.why}</div>}
                </li>
              );
            })}
          </ul>
        </Panel>
        <div className="flex flex-col gap-4">
          <Panel title="What to do" sub={`Because of ${rival.name}`}>
            <ul className="flex flex-col gap-3">
              {prof.suggestions.map((sg) => {
                const k = keyOf("rival", sg.text);
                const Icon = CAT_ICON[sg.category];
                return (
                  <li key={k} className="flex items-start gap-2.5">
                    <Icon size={15} className="mt-0.5 shrink-0 text-brand" />
                    <div className="min-w-0 flex-1 text-sm">
                      <ActionOpen
                        projectId={p.id}
                        k={k}
                        title={sg.text}
                        hint={`Because of competitor ${rival.name} (${rival.domain}). ${prof.summary} ${sg.url ? `Source: ${sg.url}` : ""}`}
                      >
                        {sg.text}
                      </ActionOpen>
                      {sg.url && (
                        <a
                          href={sg.url}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-0.5 flex items-center gap-1 text-xs text-text-2 hover:text-text"
                        >
                          <ExternalLink size={11} /> Source
                        </a>
                      )}
                    </div>
                    <DoneToggle projectId={p.id} k={k} />
                  </li>
                );
              })}
            </ul>
          </Panel>
          <Panel title="Monitoring" sub="What changed, with the source">
            <MonitoringFeed p={p} competitorId={rival.id} limit={8} />
          </Panel>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card cat="product" right={<ScoreTag s={prof.scores.product} />}>
          <p className="text-sm font-medium">{prof.product.oneLiner}</p>
          {prof.product.audience && (
            <p className="mt-0.5 text-xs text-text-2">For {prof.product.audience}</p>
          )}
          <div className="mt-3 flex flex-wrap gap-1.5">
            {prof.product.platforms.map((x) => (
              <Chip key={x} tone="brand">
                <AppWindow size={11} /> {x}
              </Chip>
            ))}
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {prof.product.features.map((x) => (
              <span key={x} className="rounded-full border border-border px-2 py-0.5 text-xs">
                {x}
              </span>
            ))}
          </div>
          {prof.product.edge && (
            <p className="mt-3 rounded-lg bg-muted px-3 py-2 text-sm">
              <span className="text-xs font-medium text-text-2">Their edge · </span>
              {prof.product.edge}
            </p>
          )}
        </Card>

        <Card cat="pricing" right={<ScoreTag s={prof.scores.pricing} />}>
          <div className="grid grid-cols-3 gap-2">
            <Fact
              label="Cheapest paid"
              value={prof.pricing.entry != null ? `$${prof.pricing.entry}/mo` : "–"}
            />
            <Fact
              label="Free plan"
              value={prof.pricing.free == null ? "–" : prof.pricing.free ? "Yes" : "No"}
            />
            <Fact label="Trial" value={prof.pricing.trial ?? "–"} />
          </div>
          {prof.pricing.plans.length > 0 && (
            <ul className="mt-3 divide-y divide-border rounded-lg border border-border text-sm">
              {prof.pricing.plans.map((pl) => (
                <li key={pl.name} className="flex justify-between px-3 py-1.5">
                  <span>{pl.name}</span>
                  <span className="num font-medium">{pl.price}</span>
                </li>
              ))}
            </ul>
          )}
          {prof.pricing.url && (
            <a
              href={prof.pricing.url}
              target="_blank"
              rel="noreferrer"
              className="mt-2 inline-flex items-center gap-1 text-xs text-brand hover:underline"
            >
              Pricing page <ExternalLink size={11} />
            </a>
          )}
        </Card>

        <Card cat="website" right={<ScoreTag s={prof.scores.website} />}>
          <div className="flex items-center gap-4">
            {prof.site && <ScoreRing value={prof.site.score} size={72} label="site" />}
            <div className="grid flex-1 grid-cols-2 gap-2">
              <Fact label="Speed" value={prof.site?.speed ?? "–"} />
              <Fact label="Pages checked" value={prof.site?.pages ?? "–"} />
              <Fact label="Domain since" value={f.registered?.slice(0, 4) ?? "–"} />
              <Fact
                label="Popularity rank"
                value={f.popularity ? `#${nf(f.popularity)}` : "Not in top 1M"}
              />
            </div>
          </div>
          <p className="mt-2 text-xs text-text-2">
            Same scan as yours. {f.firstSeen && `First archived ${shortDate(f.firstSeen)}.`}
          </p>
        </Card>

        <Card cat="visibility" right={<ScoreTag s={prof.scores.visibility} />}>
          {prof.listings.length === 0 ? (
            <p className="text-sm text-text-2">No listings found.</p>
          ) : (
            <ul className="grid grid-cols-2 gap-2">
              {prof.listings.slice(0, 8).map((l) => (
                <li key={l.url}>
                  <a
                    href={l.url}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-2 rounded-lg border border-border px-2.5 py-2 text-sm hover:bg-muted"
                  >
                    <Favicon domain={l.url} size={16} />
                    <span className="min-w-0 flex-1 truncate">{l.site}</span>
                    {l.proof !== "search" && (
                      <BadgeCheck size={13} className="shrink-0 text-good" />
                    )}
                  </a>
                </li>
              ))}
            </ul>
          )}
          {prof.listings.length > 8 && (
            <More count={prof.listings.length - 8}>
              <ul className="mt-2 flex flex-wrap gap-1.5 text-xs">
                {prof.listings.slice(8).map((l) => (
                  <a
                    key={l.url}
                    href={l.url}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-full border border-border px-2 py-0.5 hover:bg-muted"
                  >
                    {l.site}
                  </a>
                ))}
              </ul>
            </More>
          )}
          {(f.hn?.length ?? 0) > 0 && (
            <div className="mt-3 text-xs text-text-2">
              Hacker News: {f.hn?.length} posts, best{" "}
              {Math.max(...(f.hn ?? []).map((h) => h.points))} points
            </div>
          )}
        </Card>

        <Card cat="search" right={<ScoreTag s={prof.scores.search} />}>
          <div className="mb-2 text-xs text-text-2">
            Searches they target · your Google position
          </div>
          <ul className="flex flex-col gap-1.5">
            {prof.keywords.map((kw) => {
              const pos = posFor(kw);
              return (
                <li key={kw} className="flex items-center gap-2 text-sm">
                  <Search size={12} className="text-text-2" />
                  <span className="min-w-0 flex-1 truncate">{kw}</span>
                  {pos ? (
                    <Chip tone={pos <= 10 ? "good" : "warn"}>you #{pos.toFixed(1)}</Chip>
                  ) : (
                    <Chip>{gsc ? "you: not ranking" : "you: no Search Console"}</Chip>
                  )}
                </li>
              );
            })}
          </ul>
        </Card>

        <Card cat="social" right={<ScoreTag s={prof.scores.social} />}>
          {prof.social.length === 0 ? (
            <p className="text-sm text-text-2">No social accounts found on their site.</p>
          ) : (
            <ul className="grid grid-cols-2 gap-2">
              {prof.social.map((x) => (
                <li key={x.platform}>
                  <a
                    href={x.url}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-2 rounded-lg border border-border px-2.5 py-2 hover:bg-muted"
                  >
                    <Favicon domain={x.url} size={16} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm">{x.platform}</span>
                      <span className="block text-[11px] text-text-2">
                        {x.followers != null
                          ? `${nf(x.followers)} ${x.platform === "GitHub" && x.handle?.includes("★") ? "stars" : "followers"}`
                          : "count not public"}
                      </span>
                    </span>
                    {x.proof === "api" ? (
                      <BadgeCheck size={13} className="text-good" />
                    ) : x.proof === "search" ? (
                      <ShieldQuestion size={13} className="text-text-2" />
                    ) : null}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card cat="reviews" right={<ScoreTag s={prof.scores.reviews} />}>
          {prof.reviews.length > 0 && (
            <ul className="flex flex-col gap-1.5">
              {prof.reviews.map((r) => (
                <li key={r.url} className="flex items-center gap-2 text-sm">
                  <Favicon domain={r.url} size={14} />
                  <a
                    href={r.url}
                    target="_blank"
                    rel="noreferrer"
                    className="min-w-0 flex-1 truncate hover:underline"
                  >
                    {r.site}
                  </a>
                  <Stars value={r.rating} />
                  <span className="num w-16 text-right text-xs text-text-2">
                    {r.count != null ? `${nf(r.count)} reviews` : ""}
                  </span>
                  <ProofChip proof={r.proof} />
                </li>
              ))}
            </ul>
          )}
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div>
              <div className="mb-1 flex items-center gap-1 text-xs font-medium text-good">
                <ThumbsUp size={12} /> People like
              </div>
              <ul className="flex flex-col gap-1 text-sm">
                {prof.praise.map((x) => (
                  <li key={x} className="flex gap-1.5">
                    <CircleCheck size={13} className="mt-0.5 shrink-0 text-good" />
                    {x}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <div className="mb-1 flex items-center gap-1 text-xs font-medium text-bad">
                <ThumbsDown size={12} /> People complain
              </div>
              <ul className="flex flex-col gap-1 text-sm">
                {prof.complaints.map((x) => (
                  <li key={x} className="flex gap-1.5">
                    <MessageSquareQuote size={13} className="mt-0.5 shrink-0 text-bad" />
                    {x}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </Card>

        <Card cat="momentum" right={<ScoreTag s={prof.scores.momentum} />}>
          <div className="grid grid-cols-3 gap-2">
            <Fact label="Posts, 90 days" value={f.feed?.last90 ?? "–"} />
            <Fact
              label="Open jobs"
              value={
                f.jobs ? (
                  <a href={f.jobs.url} target="_blank" rel="noreferrer" className="hover:underline">
                    {f.jobs.count}
                  </a>
                ) : (
                  "–"
                )
              }
            />
            <Fact label="App version" value={f.apps[0]?.version ?? "–"} />
          </div>
          <ul className="mt-3 flex flex-col gap-1.5">
            {[
              ...prof.news.map((n) => ({ title: n.title, url: n.url, date: n.date })),
              ...(f.feed?.posts ?? []),
            ]
              .sort((a, b) => b.date.localeCompare(a.date))
              .slice(0, 6)
              .map((n) => (
                <li key={n.url} className="flex items-start gap-2 text-sm">
                  <span className="num w-14 shrink-0 pt-0.5 text-[11px] text-text-2">
                    {n.date ? shortDate(n.date) : ""}
                  </span>
                  <a
                    href={n.url}
                    target="_blank"
                    rel="noreferrer"
                    className="min-w-0 flex-1 hover:underline"
                  >
                    {n.title}
                  </a>
                </li>
              ))}
          </ul>
        </Card>
      </div>
      <p className="flex items-start gap-2 text-xs text-text-2">
        <Ban size={12} className="mt-0.5 shrink-0" />
        Public sources only. Counts marked with a tick come from official APIs or a page Signalyst
        opened; the rest were found by AI search. LinkedIn, G2 and Capterra pages are never read
        automatically.
      </p>
    </div>
  );
}
