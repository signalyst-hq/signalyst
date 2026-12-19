import { BadgeCheck, ExternalLink, HeartHandshake, ShieldQuestion, Store } from "lucide-react";
import { setListingAction } from "@/app/actions";
import { ActionOpen } from "@/components/action-open";
import { DoneToggle, Favicon, keyOf } from "@/components/bits";
import { Chip, type Tone } from "@/components/viz";
import {
  type PostIdea,
  postTodo,
  type Thread,
  type ThreadKind,
  threadTodo,
} from "@/lib/ai/community";
import type { Visibility } from "@/lib/ai/jobs";
import type { MentionProof } from "@/lib/ai/mentions";

/**
 * The pieces of the Opportunities page: threads to answer, posts to write, sites
 * to get listed on and lists to get added to. Keys and wording match
 * lib/actions.ts, so ticking one here ticks it in Actions and everywhere else.
 */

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

export const host = (u?: string) => {
  try {
    return u ? new URL(u).hostname.replace(/^www\./, "") : "";
  } catch {
    return "";
  }
};

export const listingTodo = (l: Visibility["listings"][number]) => ({
  k: keyOf("win", l.site),
  title: `Get listed on ${l.site}`,
  hint: `${l.note ?? ""} Submit page: ${l.submitUrl ?? l.url ?? "unknown"}. Free submissions only.`,
});
export const gapTodo = (g: Visibility["gaps"][number]) => ({
  k: keyOf("win", g.url),
  title: `Ask to be added: ${g.source}`,
  hint: `This page lists competitors (${g.competitors.join(", ")}) but not you: ${g.url}. ${g.why ?? ""}`,
});

function Fav({ url, domain }: { url?: string; domain?: string }) {
  return (
    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-surface">
      <Favicon domain={domain || host(url)} size={16} />
    </span>
  );
}

export function HelpFirst() {
  return (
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
  );
}

export function ThreadRow({ t, projectId }: { t: Thread; projectId: string }) {
  const k = keyOf("help", t.url);
  const todo = threadTodo(t);
  return (
    <li className="flex gap-3 px-4 py-3.5">
      <Fav url={t.url} />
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

export function PostCard({ x, projectId }: { x: PostIdea; projectId: string }) {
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

const PRIORITY: Record<string, Tone> = { high: "bad", medium: "warn", low: "neutral" };

export function ListingRow({
  l,
  projectId,
}: {
  l: Visibility["listings"][number];
  projectId: string;
}) {
  const t = listingTodo(l);
  return (
    <li className="flex gap-3 px-4 py-3">
      <Fav url={l.url ?? l.submitUrl} domain={l.domain} />
      <div className="min-w-0 flex-1">
        <ActionOpen
          projectId={projectId}
          k={t.k}
          title={t.title}
          hint={t.hint}
          className="text-sm font-medium"
        >
          {t.title}
        </ActionOpen>
        {l.note && <p className="mt-0.5 text-sm text-text-2">{l.note}</p>}
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs">
          <Chip tone={PRIORITY[l.priority] ?? "neutral"}>{l.priority} priority</Chip>
          {l.submitUrl && (
            <a
              href={l.submitUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-medium text-brand hover:underline"
            >
              <Store size={11} /> Submit page <ExternalLink size={10} />
            </a>
          )}
          <details className="ml-auto">
            <summary className="cursor-pointer list-none text-text-2 hover:text-text">
              Already listed?
            </summary>
            <form action={setListingAction} className="mt-2 flex gap-1.5">
              <input type="hidden" name="projectId" value={projectId} />
              <input type="hidden" name="site" value={l.site} />
              <input type="hidden" name="listed" value="1" />
              <input
                name="url"
                placeholder="Link to your page"
                className="input h-7 min-w-0 flex-1 text-xs"
              />
              <button type="submit" className="btn btn-secondary btn-sm">
                Save
              </button>
            </form>
          </details>
        </div>
      </div>
      <DoneToggle projectId={projectId} k={t.k} />
    </li>
  );
}

export function GapRow({ g, projectId }: { g: Visibility["gaps"][number]; projectId: string }) {
  const t = gapTodo(g);
  return (
    <li className="flex gap-3 px-4 py-3">
      <Fav url={g.url} />
      <div className="min-w-0 flex-1">
        <a
          href={g.url}
          target="_blank"
          rel="noreferrer"
          className="group inline-flex items-start gap-1 text-sm font-medium hover:text-brand"
        >
          <span className="line-clamp-2">{g.source}</span>
          <ExternalLink size={12} className="mt-1 shrink-0 opacity-50 group-hover:opacity-100" />
        </a>
        {g.why && <p className="mt-0.5 text-sm text-text-2">{g.why}</p>}
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-text-2">
          Lists
          {g.competitors.slice(0, 4).map((c) => (
            <span key={c} className="rounded-full bg-muted px-2 py-0.5">
              {c}
            </span>
          ))}
          but not you ·
          <ActionOpen
            projectId={projectId}
            k={t.k}
            title={t.title}
            hint={t.hint}
            className="font-medium text-brand hover:underline"
          >
            Write the ask
          </ActionOpen>
        </div>
      </div>
      <DoneToggle projectId={projectId} k={t.k} />
    </li>
  );
}
