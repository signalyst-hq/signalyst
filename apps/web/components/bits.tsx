/**
 * Small visual pieces shared by the AI pages: logos, tick boxes, score rings,
 * "show more". Server components; forms work without JavaScript.
 */

import { getProject } from "@signalyst/db";
import type { LucideIcon } from "lucide-react";
import {
  Ban,
  BookOpen,
  Briefcase,
  CheckCircle2,
  ChevronDown,
  Circle,
  FileText,
  Handshake,
  LayoutList,
  Mail,
  Megaphone,
  MessagesSquare,
  Mic,
  Search,
  Sparkles,
  Users,
  Video,
} from "lucide-react";
import { cache } from "react";
import { setActionStatusAction } from "@/app/actions";
import { TONE_COLOR, type Tone, tint } from "@/components/viz";
import { type ActionStatus, actionStatuses } from "@/lib/ai/jobs";
import { db } from "@/lib/server";

export function bareDomain(u?: string | null) {
  if (!u) return "";
  try {
    return new URL(u.includes("://") ? u : `https://${u}`).hostname.replace(/^www\./, "");
  } catch {
    return u;
  }
}

/** A site's own icon (proxied, cached). Falls back to a letter tile. */
export function Favicon({ domain, size = 18 }: { domain?: string | null; size?: number }) {
  const d = bareDomain(domain);
  if (!d)
    return (
      <span
        className="inline-block shrink-0 rounded bg-muted"
        style={{ width: size, height: size }}
      />
    );
  return (
    // biome-ignore lint/performance/noImgElement: tiny proxied icons, no optimisation needed
    <img
      src={`/api/icon?d=${encodeURIComponent(d)}`}
      alt=""
      width={size}
      height={size}
      loading="lazy"
      className="shrink-0 rounded"
      style={{ width: size, height: size }}
    />
  );
}

export function IconTile({
  icon: Icon,
  tone = "brand",
  size = 34,
}: {
  icon: LucideIcon;
  tone?: Tone;
  size?: number;
}) {
  const c = TONE_COLOR[tone];
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-lg"
      style={{ width: size, height: size, background: tint(c, 13), color: c }}
    >
      <Icon size={Math.round(size * 0.5)} strokeWidth={1.9} />
    </span>
  );
}

/** A tick box that remembers. `k` is a stable key for the item. */
const statusFor = cache(async (projectId: string) => {
  const p = await getProject(db(), projectId);
  return p ? actionStatuses(p) : new Map<string, ActionStatus>();
});

/** Done / Ignore for any suggestion, task or win. Looks up its own state. */
export async function DoneToggle({
  projectId,
  k,
  label,
}: {
  projectId: string;
  k: string;
  done?: boolean;
  label?: string;
}) {
  const st = (await statusFor(projectId)).get(k) ?? "open";
  const form = (status: ActionStatus, children: React.ReactNode, title: string, cls: string) => (
    <form action={setActionStatusAction} className="inline-flex">
      <input type="hidden" name="projectId" value={projectId} />
      <input type="hidden" name="key" value={k} />
      <input type="hidden" name="status" value={status} />
      <button
        type="submit"
        title={title}
        className={`inline-flex items-center gap-1.5 rounded-md px-1.5 py-1 text-xs transition-colors hover:bg-muted ${cls}`}
      >
        {children}
      </button>
    </form>
  );
  if (st === "done")
    return form(
      "open",
      <>
        <CheckCircle2 size={16} />
        {label && "Done"}
      </>,
      "Done. Click to reopen",
      "text-good",
    );
  if (st === "ignored")
    return form(
      "open",
      <>
        <Ban size={14} /> Ignored · undo
      </>,
      "Ignored. Click to bring it back",
      "text-text-2",
    );
  return (
    <span className="inline-flex items-center">
      {form(
        "done",
        <>
          <Circle size={16} />
          {label && <span>{label}</span>}
        </>,
        "Mark as done",
        "text-text-2",
      )}
      {form(
        "ignored",
        <Ban size={13} />,
        "Ignore: not doing this",
        "text-text-2 opacity-60 hover:opacity-100",
      )}
    </span>
  );
}

/** Short stable key for a piece of text. */
export function keyOf(prefix: string, text: string) {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0;
  return `${prefix}:${(h >>> 0).toString(36)}`;
}

export function ScoreRing({
  value,
  size = 96,
  label,
}: {
  value: number;
  size?: number;
  label?: string;
}) {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  const tone: Tone = v >= 70 ? "good" : v >= 40 ? "warn" : "bad";
  // Line and text scale with the ring, so small rings stay readable.
  const stroke = Math.max(4, Math.round(size * 0.08));
  const r = size / 2 - stroke / 2 - 1;
  const c = 2 * Math.PI * r;
  const showLabel = Boolean(label) && size >= 72;
  const font = Math.round(size * (showLabel ? 0.26 : 0.3));
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--muted)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={TONE_COLOR[tone]}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${(v / 100) * c} ${c}`}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="num leading-none font-semibold" style={{ fontSize: font }}>
          {v}
        </span>
        {showLabel && <span className="mt-0.5 text-[10px] text-text-2 uppercase">{label}</span>}
      </div>
    </div>
  );
}

/** "Show N more" without JavaScript. */
export function More({ count, children }: { count: number; children: React.ReactNode }) {
  if (count <= 0) return null;
  return (
    <details className="group">
      <summary className="flex cursor-pointer list-none items-center gap-1 py-2 text-sm text-text-2 hover:text-text">
        <ChevronDown size={14} className="transition-transform group-open:rotate-180" />
        <span className="group-open:hidden">Show {count} more</span>
        <span className="hidden group-open:inline">Show less</span>
      </summary>
      {children}
    </details>
  );
}

/** Known places get their own logo; the rest get an icon that fits. */
const CHANNEL_SITES: [RegExp, string][] = [
  [/reddit|\br\/\w+/i, "reddit.com"],
  [/hacker ?news|\bhn\b|show hn/i, "news.ycombinator.com"],
  [/product ?hunt/i, "producthunt.com"],
  [/youtube/i, "youtube.com"],
  [/linkedin/i, "linkedin.com"],
  [/twitter|\bx\b|x\.com/i, "x.com"],
  [/indie ?hackers/i, "indiehackers.com"],
  [/app store|mac app|setapp/i, "apple.com"],
  [/discord/i, "discord.com"],
  [/slack/i, "slack.com"],
  [/github/i, "github.com"],
  [/alternativeto/i, "alternativeto.net"],
  [/saashub/i, "saashub.com"],
  [/g2\b/i, "g2.com"],
  [/capterra/i, "capterra.com"],
  [/substack|newsletter sponsor/i, "substack.com"],
  [/medium/i, "medium.com"],
  [/quora/i, "quora.com"],
  [/tiktok/i, "tiktok.com"],
  [/instagram/i, "instagram.com"],
  [/futurepedia/i, "futurepedia.io"],
  [/there'?s an ai/i, "theresanaiforthat.com"],
];

const CHANNEL_ICONS: [RegExp, LucideIcon][] = [
  [/seo|search|google|keyword/i, Search],
  [/blog|content|article|guide/i, FileText],
  [/email|newsletter|outreach|cold/i, Mail],
  [/partner|affiliate|integration/i, Handshake],
  [/director|listing/i, LayoutList],
  [/communit|forum|group/i, MessagesSquare],
  [/video|demo/i, Video],
  [/podcast/i, Mic],
  [/ai|chatgpt|geo|llm/i, Sparkles],
  [/sales|b2b|team|enterprise/i, Briefcase],
  [/referral|word of mouth|users/i, Users],
  [/docs|education|course/i, BookOpen],
];

export function ChannelMark({ name, size = 30 }: { name: string; size?: number }) {
  const site = CHANNEL_SITES.find(([re]) => re.test(name))?.[1];
  if (site)
    return (
      <span
        className="inline-flex shrink-0 items-center justify-center rounded-lg border border-border bg-surface"
        style={{ width: size, height: size }}
      >
        <Favicon domain={site} size={Math.round(size * 0.55)} />
      </span>
    );
  const Icon = CHANNEL_ICONS.find(([re]) => re.test(name))?.[1] ?? Megaphone;
  return <IconTile icon={Icon} size={size} />;
}

export function Meter({ value, max, tone = "brand" }: { value: number; max: number; tone?: Tone }) {
  const pct = max ? Math.max(3, Math.min(100, (value / max) * 100)) : 0;
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
      <div
        className="h-full rounded-full"
        style={{ width: `${pct}%`, background: TONE_COLOR[tone] }}
      />
    </div>
  );
}

/** First sentence(s) only: the rest goes behind "more". */
export function firstSentences(text: string, n = 1) {
  // Split only where a sentence really ends: ". " then a capital, so "site.com" stays whole.
  const parts = text.split(/(?<=[.!?])\s+(?=[A-Z("])/);
  return parts.slice(0, n).join(" ").trim();
}
