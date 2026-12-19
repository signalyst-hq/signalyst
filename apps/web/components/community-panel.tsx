import {
  BadgeCheck,
  ExternalLink,
  HeartHandshake,
  MessageSquareText,
  MessagesSquare,
  PenLine,
  RefreshCw,
  ShieldQuestion,
} from "lucide-react";
import Link from "next/link";
import { refreshGrowthPlanAction } from "@/app/actions";
import { ActionOpen } from "@/components/action-open";
import { AutoRefresh } from "@/components/auto-refresh";
import { DoneToggle, Favicon, IconTile, keyOf } from "@/components/bits";
import { Chip, type Tone } from "@/components/viz";
import {
  communityState,
  type PostIdea,
  postTodo,
  type Thread,
  type ThreadKind,
  threadTodo,
} from "@/lib/ai/community";
import { aiStatus } from "@/lib/ai/engine";
import type { MentionProof } from "@/lib/ai/mentions";
import { ago } from "@/lib/format";

type P = { id: string; workspaceId: string; url: string | null; name: string };

const PROOF: Record<MentionProof, { label: string; tone: Tone }> = {
  api: { label: "Official API", tone: "good" },
  verified: { label: "Page checked", tone: "good" },
  search: { label: "Found by search", tone: "warn" },
};
const KIND: Record<ThreadKind, string> = {
  question: "Asking for help",
  alternative: "Wants an alternative",
  complaint: "Has the problem",
  discussion: "Discussion",
  comments: "Open comments",
};

const host = (u: string) => {
  try {
    return new URL(u).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
};

function ThreadRow({ t, projectId }: { t: Thread; projectId: string }) {
  const k = keyOf("help", t.url);
  const todo = threadTodo(t);
  return (
    <li className="flex gap-3 px-4 py-3.5">
      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-surface">
        <Favicon domain={host(t.url)} size={16} />
      </span>
      <div className="min-w-0 flex-1">
        <a
          href={t.url}
          target="_blank"
          rel="noreferrer"
          className="group inline-flex items-start gap-1 text-sm font-medium hover:text-brand"
        >
          <span className="line-clamp-2">{t.title}</span>
          <ExternalLink size={12} className="mt-1 shrink-0 opacity-50 group-hover:opacity-100" />
        </a>
        <p className="mt-1 text-sm text-text-2">
          <span className="font-medium text-text">They want:</span> {t.ask}
        </p>
        {t.fit && (
          <p className="mt-0.5 text-sm text-text-2">
            <span className="font-medium text-text">Why you fit:</span> {t.fit}
          </p>
        )}
        {t.angle && (
          <p className="mt-0.5 text-sm text-text-2">
            <span className="font-medium text-text">How to help:</span> {t.angle}
          </p>
        )}
        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-text-2">
          <span>{t.site}</span>
          {t.date && <span>· {t.date}</span>}
          {t.replies != null && <span>· {t.replies} replies</span>}
          <Chip tone="brand">{KIND[t.kind] ?? "Thread"}</Chip>
          <Chip tone={PROOF[t.proof].tone}>
            {t.proof === "search" ? <ShieldQuestion size={11} /> : <BadgeCheck size={11} />}
            {PROOF[t.proof].label}
          </Chip>
          <ActionOpen
            projectId={projectId}
            k={k}
            title={todo.title}
            hint={todo.hint}
            className="ml-1 font-medium text-brand hover:underline"
          >
            Draft a reply
          </ActionOpen>
        </div>
      </div>
      <DoneToggle projectId={projectId} k={k} />
    </li>
  );
}

function PostCard({ x, projectId }: { x: PostIdea; projectId: string }) {
  const k = keyOf("post", x.title);
  const todo = postTodo(x);
  return (
    <li className="card flex flex-col gap-2 p-4">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <Chip tone="neutral">{x.kind}</Chip>
          <ActionOpen
            projectId={projectId}
            k={k}
            title={todo.title}
            hint={todo.hint}
            className="mt-1.5 block text-[15px] leading-snug font-semibold"
          >
            {x.title}
          </ActionOpen>
        </div>
        <DoneToggle projectId={projectId} k={k} />
      </div>
      <p className="text-sm text-text-2">
        <span className="font-medium text-text">Answers:</span> {x.answers}
      </p>
      <p className="text-sm text-text-2">
        <span className="font-medium text-text">Why:</span> {x.why}
      </p>
      {x.outline.length > 0 && (
        <ul className="flex flex-col gap-0.5 text-sm text-text-2">
          {x.outline.map((o) => (
            <li key={o}>· {o}</li>
          ))}
        </ul>
      )}
      {x.shareIn.length > 0 && (
        <div className="mt-auto flex flex-wrap gap-1.5 pt-1 text-xs text-text-2">
          Share in:
          {x.shareIn.map((s) => (
            <span key={s} className="rounded bg-muted px-1.5">
              {s}
            </span>
          ))}
        </div>
      )}
    </li>
  );
}

/** Threads where the founder can help with the product, and posts worth writing. */
export async function CommunityPanel({ p }: { p: P }) {
  const [ai, state] = await Promise.all([aiStatus(p.workspaceId), communityState(p)]);
  const c = state?.items?.[0];
  const runningNow = state?.status === "running";
  if (!ai.ready || !ai.web)
    return (
      <section className="card flex flex-col items-center px-6 py-12 text-center">
        <IconTile icon={MessagesSquare} size={44} />
        <h2 className="mt-3 text-lg font-semibold">Finding threads needs an AI with web search</h2>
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
          ? `Reading Hacker News and Stack Exchange, then ${ai.label} searches Reddit, Quora, forums and blogs. 3 to 8 minutes.`
          : state?.finishedAt
            ? `Checked ${ago(state.finishedAt)}. Signalyst looks again every week.`
            : "Threads where people ask for what you make, and posts worth writing because people keep asking."}
        {state?.status === "error" && (
          <span className="text-bad"> Last try failed: {state.error}</span>
        )}
      </p>
      <form action={refreshGrowthPlanAction}>
        <input type="hidden" name="projectId" value={p.id} />
        <input type="hidden" name="what" value="community" />
        <button type="submit" className="btn btn-secondary btn-sm" disabled={runningNow || !p.url}>
          <RefreshCw size={13} className={runningNow ? "animate-spin" : undefined} />
          {runningNow ? "Searching…" : c ? "Search again" : "Find threads"}
        </button>
      </form>
    </div>
  );
  if (!c)
    return (
      <div className="flex flex-col gap-5">
        {runningNow && <AutoRefresh every={6000} />}
        {header}
      </div>
    );

  return (
    <div className="flex flex-col gap-5">
      {runningNow && <AutoRefresh every={6000} />}
      {header}

      <section className="card grid gap-5 p-5 md:grid-cols-[1.4fr_1fr]">
        <p className="text-[15px] leading-relaxed">{c.summary}</p>
        <div className="rounded-lg bg-muted/60 p-4 text-sm">
          <h3 className="flex items-center gap-2 font-semibold">
            <HeartHandshake size={15} className="text-good" /> Help first
          </h3>
          <ul className="mt-2 flex flex-col gap-1 text-text-2">
            <li>· Answer the question before you mention the product.</li>
            <li>· Say you made it. People forgive that, not hiding it.</li>
            <li>· Read each community's rules on self-promotion first.</li>
            <li>· Write each reply fresh. Never paste the same text twice.</li>
          </ul>
        </div>
      </section>

      <section className="card">
        <h3 className="flex items-center gap-2 border-b border-border px-4 py-3 text-sm font-semibold">
          <MessageSquareText size={15} /> Threads to answer
          <span className="font-normal text-text-2">· newest first</span>
        </h3>
        {c.threads.length ? (
          <ul className="divide-y divide-border">
            {c.threads.map((t) => (
              <ThreadRow key={t.url} t={t} projectId={p.id} />
            ))}
          </ul>
        ) : (
          <p className="px-4 py-8 text-center text-sm text-text-2">
            No open threads found this week. The posts below give you something to share when one
            comes up.
          </p>
        )}
      </section>

      {c.posts.length > 0 && (
        <section className="flex flex-col gap-3">
          <h3 className="flex items-center gap-2 text-sm font-semibold">
            <PenLine size={15} /> Posts to write
            <span className="font-normal text-text-2">
              · each answers something people keep asking
            </span>
          </h3>
          <ul className="grid gap-4 md:grid-cols-2">
            {c.posts.map((x) => (
              <PostCard key={x.title} x={x} projectId={p.id} />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
