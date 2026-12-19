import {
  BadgeCheck,
  ExternalLink,
  Frown,
  Lightbulb,
  Link2,
  Megaphone,
  MessageCircleQuestion,
  RefreshCw,
  ShieldQuestion,
  Smile,
  Star,
} from "lucide-react";
import Link from "next/link";
import { refreshGrowthPlanAction } from "@/app/actions";
import { ActionOpen } from "@/components/action-open";
import { AutoRefresh } from "@/components/auto-refresh";
import { DoneToggle, Favicon, IconTile, keyOf } from "@/components/bits";
import { Chip, type Tone } from "@/components/viz";
import { aiStatus } from "@/lib/ai/engine";
import { visibility } from "@/lib/ai/jobs";
import {
  type Mention,
  type MentionKind,
  type MentionProof,
  mentionsState,
  type Sentiment,
} from "@/lib/ai/mentions";
import { ago } from "@/lib/format";

type P = { id: string; workspaceId: string; url: string | null; name: string };

const PROOF: Record<MentionProof, { label: string; tone: Tone }> = {
  api: { label: "Official API", tone: "good" },
  verified: { label: "Page checked", tone: "good" },
  search: { label: "Found by search", tone: "warn" },
};
const MOOD: Record<Sentiment, Tone> = { positive: "good", neutral: "neutral", negative: "bad" };
const KIND: Record<MentionKind, string> = {
  praise: "Praise",
  complaint: "Complaint",
  question: "Question",
  request: "Request",
  mention: "Mention",
};

const host = (u: string) => {
  try {
    return new URL(u).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
};

function Row({ m }: { m: Mention }) {
  return (
    <li className="flex gap-3 px-4 py-3">
      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-surface">
        <Favicon domain={host(m.url)} size={16} />
      </span>
      <div className="min-w-0 flex-1">
        <a
          href={m.url}
          target="_blank"
          rel="noreferrer"
          className="group inline-flex items-start gap-1 text-sm font-medium hover:text-brand"
        >
          <span className="line-clamp-1">{m.title}</span>
          <ExternalLink size={12} className="mt-1 shrink-0 opacity-50 group-hover:opacity-100" />
        </a>
        {m.snippet && m.snippet !== m.title && (
          <p className="mt-0.5 line-clamp-2 text-sm text-text-2">{m.snippet}</p>
        )}
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-text-2">
          <span>{m.source}</span>
          {m.date && <span>· {m.date}</span>}
          <Chip tone={MOOD[m.sentiment]}>{KIND[m.kind]}</Chip>
          <Chip tone={PROOF[m.proof].tone}>
            {m.proof === "search" ? <ShieldQuestion size={11} /> : <BadgeCheck size={11} />}
            {PROOF[m.proof].label}
          </Chip>
        </div>
      </div>
    </li>
  );
}

function Themes({
  icon: Icon,
  title,
  items,
  tone,
}: {
  icon: typeof Smile;
  title: string;
  items: string[];
  tone: string;
}) {
  return (
    <section className="card p-4">
      <h3 className="flex items-center gap-2 text-sm font-semibold">
        <Icon size={15} className={tone} /> {title}
      </h3>
      {items.length ? (
        <ul className="mt-2 flex flex-col gap-1.5 text-sm text-text-2">
          {items.map((t) => (
            <li key={t}>· {t}</li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-sm text-text-2">Nothing yet.</p>
      )}
    </section>
  );
}

/** What people say about the product, and how it's rated, across the web. */
export async function MentionsPanel({ p }: { p: P }) {
  const [ai, state, vis] = await Promise.all([
    aiStatus(p.workspaceId),
    mentionsState(p),
    visibility(p),
  ]);
  const backlinks = vis.v?.backlinks ?? [];
  const m = state?.items?.[0];
  const runningNow = state?.status === "running";
  if (!ai.ready || !ai.web)
    return (
      <section className="card flex flex-col items-center px-6 py-12 text-center">
        <IconTile icon={Megaphone} size={44} />
        <h2 className="mt-3 text-lg font-semibold">Mentions need an AI with web search</h2>
        <p className="mt-1 mb-5 text-sm text-text-2">Claude Code on this computer or an API key.</p>
        <Link href="/settings?tab=ai" className="btn btn-primary">
          Connect AI
        </Link>
      </section>
    );

  const header = (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-text-2">
        {runningNow
          ? `Reading Hacker News, Bluesky and App Store reviews, then ${ai.label} searches X, Reddit, blogs and review sites. 3 to 8 minutes.`
          : state?.finishedAt
            ? `Checked ${ago(state.finishedAt)}. Signalyst checks again every week.`
            : "What people say about you on Hacker News, Reddit, X, Bluesky, blogs and review sites."}
        {state?.status === "error" && (
          <span className="text-bad"> Last try failed: {state.error}</span>
        )}
      </p>
      <form action={refreshGrowthPlanAction}>
        <input type="hidden" name="projectId" value={p.id} />
        <input type="hidden" name="what" value="mentions" />
        <button type="submit" className="btn btn-secondary btn-sm" disabled={runningNow || !p.url}>
          <RefreshCw size={13} className={runningNow ? "animate-spin" : undefined} />
          {runningNow ? "Checking…" : m ? "Check again" : "Find mentions"}
        </button>
      </form>
    </div>
  );
  if (!m)
    return (
      <div className="flex flex-col gap-5">
        {runningNow && <AutoRefresh every={6000} />}
        {header}
      </div>
    );

  const total = m.mood.positive + m.mood.neutral + m.mood.negative || 1;
  const pct = (n: number) => Math.round((n / total) * 100);

  return (
    <div className="flex flex-col gap-5">
      {runningNow && <AutoRefresh every={6000} />}
      {header}

      <section className="card grid gap-5 p-5 md:grid-cols-[1.4fr_1fr]">
        <div>
          <p className="text-[15px] leading-relaxed">{m.summary}</p>
          <div className="mt-4 flex h-2.5 overflow-hidden rounded-full bg-muted">
            <span className="bg-good" style={{ width: `${pct(m.mood.positive)}%` }} />
            <span className="bg-text-2/30" style={{ width: `${pct(m.mood.neutral)}%` }} />
            <span className="bg-bad" style={{ width: `${pct(m.mood.negative)}%` }} />
          </div>
          <p className="mt-2 flex gap-4 text-xs text-text-2">
            <span>{m.mood.positive} positive</span>
            <span>{m.mood.neutral} neutral</span>
            <span>{m.mood.negative} negative</span>
            <span>· {m.mentions.length} mentions</span>
          </p>
        </div>
        <div>
          <h3 className="text-sm font-semibold">Your ratings</h3>
          {m.reviews.length ? (
            <ul className="mt-2 flex flex-col gap-2">
              {m.reviews.map((r) => (
                <li key={r.url} className="flex items-center gap-2 text-sm">
                  <Favicon domain={host(r.url)} size={14} />
                  <a href={r.url} target="_blank" rel="noreferrer" className="hover:text-brand">
                    {r.site}
                  </a>
                  <span className="ml-auto inline-flex items-center gap-1 font-medium">
                    {r.rating != null ? (
                      <>
                        <Star size={12} className="fill-warn text-warn" /> {r.rating}
                      </>
                    ) : (
                      "listed"
                    )}
                  </span>
                  {r.count != null && <span className="text-xs text-text-2">({r.count})</span>}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-text-2">
              No review-site listings found yet. Getting your first 10 reviews on G2 or Product Hunt
              makes you show up in comparisons.
            </p>
          )}
        </div>
      </section>

      {m.actions.length > 0 && (
        <section className="card">
          <h3 className="border-b border-border px-4 py-3 text-sm font-semibold">
            What to do about it
          </h3>
          <ul className="divide-y divide-border">
            {m.actions.map((a) => {
              const k = keyOf("sig", a.text);
              return (
                <li key={k} className="flex items-start gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <ActionOpen
                      projectId={p.id}
                      k={k}
                      title={a.text}
                      hint={a.why}
                      className="text-sm font-medium"
                    >
                      {a.text}
                    </ActionOpen>
                    <p className="mt-0.5 text-xs text-text-2">{a.why}</p>
                  </div>
                  <DoneToggle projectId={p.id} k={k} />
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <div className="grid gap-4 md:grid-cols-3">
        <Themes icon={Smile} title="What people like" items={m.praise} tone="text-good" />
        <Themes
          icon={Frown}
          title="What they complain about"
          items={m.complaints}
          tone="text-bad"
        />
        <Themes icon={Lightbulb} title="What they ask for" items={m.requests} tone="text-brand" />
      </div>

      <section className="card">
        <h3 className="flex items-center gap-2 border-b border-border px-4 py-3 text-sm font-semibold">
          <MessageCircleQuestion size={15} /> Mentions, newest first
        </h3>
        {m.mentions.length ? (
          <ul className="divide-y divide-border">
            {m.mentions.map((x) => (
              <Row key={x.url + x.title} m={x} />
            ))}
          </ul>
        ) : (
          <p className="px-4 py-8 text-center text-sm text-text-2">
            No mentions found in the last year. A Show HN, a Reddit post in your niche or a launch
            on Product Hunt is the quickest way to start the conversation.
          </p>
        )}
      </section>

      {backlinks.length > 0 && (
        <section className="card">
          <h3 className="flex items-center gap-2 border-b border-border px-4 py-3 text-sm font-semibold">
            <Link2 size={15} /> Pages that link to you
            <span className="font-normal text-text-2">
              · articles, directories and posts, found with the visibility check
            </span>
          </h3>
          <ul className="grid gap-x-6 px-4 md:grid-cols-2">
            {backlinks.map((b) => (
              <li key={b.url} className="flex items-center gap-2.5 border-b border-border py-2">
                <Favicon domain={host(b.url)} size={16} />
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
        </section>
      )}
    </div>
  );
}
