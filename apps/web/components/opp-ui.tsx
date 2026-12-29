import { Clock, ExternalLink, Search, Sprout } from "lucide-react";
import Link from "next/link";
import { ActionOpen } from "@/components/action-open";
import { DoneToggle, Favicon, keyOf } from "@/components/bits";
import { CopyText } from "@/components/copy-text";
import { Chip, type Tone } from "@/components/viz";
import {
  type ChannelPost,
  channelTodo,
  type Effort,
  type LinkTarget,
  linkTodo,
  type MediaIdea,
  mediaTodo,
  type ReachItem,
  type RedditPlan,
  type RedditPost,
  reachTodo,
  redditTodo,
  type Subreddit,
} from "@/lib/ai/community";

// ---------- platforms ----------

const PLATFORMS: { key: string; label: string; domain: string; match: RegExp }[] = [
  { key: "reddit", label: "Reddit", domain: "reddit.com", match: /reddit|^r\//i },
  {
    key: "hn",
    label: "Hacker News",
    domain: "news.ycombinator.com",
    match: /hacker ?news|show hn|ask hn|ycombinator/i,
  },
  { key: "ih", label: "Indie Hackers", domain: "indiehackers.com", match: /indie ?hackers/i },
  { key: "ph", label: "Product Hunt", domain: "producthunt.com", match: /product ?hunt/i },
  { key: "peerlist", label: "Peerlist", domain: "peerlist.io", match: /peerlist/i },
  { key: "quora", label: "Quora", domain: "quora.com", match: /quora/i },
  {
    key: "se",
    label: "Stack Exchange",
    domain: "stackoverflow.com",
    match: /stack ?(exchange|overflow)|software recommendations|superuser|askubuntu/i,
  },
  { key: "github", label: "GitHub", domain: "github.com", match: /github/i },
  { key: "x", label: "X", domain: "x.com", match: /^x\b|x thread|x post|twitter|x\.com/i },
  { key: "linkedin", label: "LinkedIn", domain: "linkedin.com", match: /linkedin/i },
  { key: "devto", label: "dev.to", domain: "dev.to", match: /dev\.to|\bdev\b/i },
  { key: "hashnode", label: "Hashnode", domain: "hashnode.com", match: /hashnode/i },
  { key: "medium", label: "Medium", domain: "medium.com", match: /medium/i },
  { key: "shorts", label: "YouTube Shorts", domain: "youtube.com", match: /shorts/i },
  { key: "youtube", label: "YouTube", domain: "youtube.com", match: /youtube|youtu\.be/i },
  { key: "instagram", label: "Instagram", domain: "instagram.com", match: /instagram|reel/i },
  { key: "tiktok", label: "TikTok", domain: "tiktok.com", match: /tiktok/i },
  { key: "pinterest", label: "Pinterest", domain: "pinterest.com", match: /pinterest/i },
  { key: "discord", label: "Discord", domain: "discord.com", match: /discord/i },
  { key: "slack", label: "Slack", domain: "slack.com", match: /slack/i },
];

export interface Platform {
  key: string;
  label: string;
  domain?: string;
}

/** "r/macapps", "Show HN", "https://dev.to/…" → one platform with an icon. */
export function platformOf(name: string, url?: string): Platform {
  const hay = `${name} ${url ?? ""}`;
  const hit = PLATFORMS.find((p) => p.match.test(name)) ?? PLATFORMS.find((p) => p.match.test(hay));
  if (hit) return { key: hit.key, label: hit.label, domain: hit.domain };
  let domain: string | undefined;
  try {
    domain = url ? new URL(url).hostname.replace(/^www\./, "") : undefined;
  } catch {
    domain = undefined;
  }
  const label = name || domain || "Web";
  return { key: `site:${(domain ?? label).toLowerCase()}`, label, domain };
}

export const BLOG: Platform = { key: "blog", label: "Your blog" };

/** Where an item goes, at a glance: icon + "Post on Reddit · r/macapps". */
export function PlatformBadge({
  p,
  verb,
  detail,
  domain,
}: {
  p: Platform;
  verb?: string;
  detail?: string;
  domain?: string | null;
}) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface py-0.5 pr-2.5 pl-1 text-xs font-medium">
      <Favicon domain={p.domain ?? domain} size={14} />
      {verb ? `${verb} ` : ""}
      {p.label}
      {detail && <span className="font-normal text-text-2">· {detail}</span>}
    </span>
  );
}

// ---------- filters ----------

export type Status = "open" | "done" | "ignored";
export const EFFORT_LABEL: Record<Effort, string> = {
  quick: "Quick (< 1 hr)",
  medium: "Medium (half a day)",
  big: "Big (a day+)",
};

export interface Filters {
  pl?: string;
  ef?: string;
  st?: string;
}

/** Combinable filter chips; each is a link that keeps the other filters. */
export function FilterBar({
  base,
  tab,
  f,
  platforms,
  efforts,
  statuses,
}: {
  base: string;
  tab: string;
  f: Filters;
  platforms: (Platform & { n: number })[];
  efforts: { key: Effort; n: number }[];
  statuses: { key: Status; n: number }[];
}) {
  const href = (patch: Filters) => {
    const q = new URLSearchParams({ tab });
    const next = { ...f, ...patch };
    for (const [k, v] of Object.entries(next)) if (v) q.set(k, v);
    return `${base}?${q.toString()}`;
  };
  const chip = (on: boolean, to: string, children: React.ReactNode, key: string) => (
    <Link
      key={key}
      href={to}
      scroll={false}
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-colors ${on ? "border-brand bg-brand/10 font-medium text-text" : "border-border text-text-2 hover:border-brand/40 hover:text-text"}`}
    >
      {children}
    </Link>
  );
  const row = (label: string, children: React.ReactNode) => (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="w-16 shrink-0 text-xs font-medium text-text-2">{label}</span>
      {children}
    </div>
  );
  const STATUS: Record<Status, string> = { open: "New", done: "Done", ignored: "Skipped" };
  const any = f.pl || f.ef || (f.st && f.st !== "open");
  return (
    <section className="card flex flex-col gap-2 px-4 py-3">
      {platforms.length > 1 &&
        row("Platform", [
          chip(!f.pl, href({ pl: undefined }), "All", "all"),
          ...platforms.map((p) =>
            chip(
              f.pl === p.key,
              href({ pl: f.pl === p.key ? undefined : p.key }),
              <>
                <Favicon domain={p.domain} size={12} /> {p.label}{" "}
                <span className="text-text-2">{p.n}</span>
              </>,
              p.key,
            ),
          ),
        ])}
      {efforts.length > 1 &&
        row("Effort", [
          chip(!f.ef, href({ ef: undefined }), "Any", "any"),
          ...efforts.map((e) =>
            chip(
              f.ef === e.key,
              href({ ef: f.ef === e.key ? undefined : e.key }),
              <>
                {EFFORT_LABEL[e.key]} <span className="text-text-2">{e.n}</span>
              </>,
              e.key,
            ),
          ),
        ])}
      {row("Status", [
        ...statuses.map((s) =>
          chip(
            (f.st ?? "open") === s.key,
            href({ st: s.key === "open" ? undefined : s.key }),
            <>
              {STATUS[s.key]} <span className="text-text-2">{s.n}</span>
            </>,
            s.key,
          ),
        ),
        chip(f.st === "all", href({ st: "all" }), "All", "all"),
        any ? (
          <Link
            key="clear"
            href={`${base}?tab=${tab}`}
            scroll={false}
            className="ml-1 text-xs text-brand hover:underline"
          >
            Clear filters
          </Link>
        ) : null,
      ])}
    </section>
  );
}

// ---------- shared bits ----------

const EFFORT_TONE: Record<Effort, Tone> = { quick: "good", medium: "brand", big: "neutral" };

export function EffortChip({ e }: { e?: Effort }) {
  return e ? <Chip tone={EFFORT_TONE[e]}>{EFFORT_LABEL[e]}</Chip> : null;
}

function When({ when }: { when?: string }) {
  if (!when) return null;
  return (
    <p className="inline-flex items-start gap-1.5 text-sm">
      <Clock size={13} className="mt-0.5 shrink-0 text-text-2" />
      <span>{when}</span>
    </p>
  );
}

function Also({ also }: { also?: { platform: string; tweak: string }[] }) {
  if (!also?.length) return null;
  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs font-medium text-text-2">Also fits</span>
      <ul className="flex flex-col gap-1">
        {also.map((a) => (
          <li key={a.platform} className="flex flex-wrap items-center gap-1.5 text-xs text-text-2">
            <PlatformBadge p={platformOf(a.platform)} />
            {a.tweak}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Title({
  projectId,
  k,
  todo,
  children,
}: {
  projectId: string;
  k: string;
  todo: { title: string; hint: string };
  children: React.ReactNode;
}) {
  return (
    <ActionOpen
      projectId={projectId}
      k={k}
      title={todo.title}
      hint={todo.hint}
      className="block text-[15px] leading-snug font-semibold"
    >
      {children}
    </ActionOpen>
  );
}

// ---------- cards ----------

export function RedditPostCard({ x, projectId }: { x: RedditPost; projectId: string }) {
  const k = keyOf("reddit", x.title);
  const sub = x.subreddit.replace(/^r\//, "");
  return (
    <li className="card flex flex-col gap-2.5 p-4">
      <div className="flex items-start gap-2">
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <PlatformBadge p={platformOf("Reddit")} verb="Post on" detail={x.subreddit} />
            <EffortChip e="medium" />
            {x.flair && <Chip tone="neutral">Flair: {x.flair}</Chip>}
          </div>
          <Title projectId={projectId} k={k} todo={redditTodo(x)}>
            {x.title}
          </Title>
        </div>
        <DoneToggle projectId={projectId} k={k} />
      </div>
      <When when={x.when} />
      <details className="rounded-lg border border-border bg-muted px-3 py-2">
        <summary className="cursor-pointer text-xs font-medium text-text-2">Read the post</summary>
        <p className="mt-2 text-sm leading-relaxed whitespace-pre-line">{x.body}</p>
      </details>
      <div className="flex flex-wrap items-center gap-2">
        <CopyText text={`${x.title}\n\n${x.body}`} label="Copy title and text" />
        <a
          href={`https://www.reddit.com/r/${encodeURIComponent(sub)}/about/rules`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline"
        >
          Read {x.subreddit} rules <ExternalLink size={10} />
        </a>
      </div>
    </li>
  );
}

export function ChannelCard({ x, projectId }: { x: ChannelPost; projectId: string }) {
  const k = keyOf("chan", `${x.platform} ${x.title}`);
  return (
    <li className="card flex flex-col gap-2.5 p-4">
      <div className="flex items-start gap-2">
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <PlatformBadge p={platformOf(x.platform)} verb="Post on" detail={x.platform} />
            <EffortChip e={x.effort} />
          </div>
          <Title projectId={projectId} k={k} todo={channelTodo(x)}>
            {x.title}
          </Title>
        </div>
        <DoneToggle projectId={projectId} k={k} />
      </div>
      <p className="text-sm text-text-2">{x.angle}</p>
      {x.outline.length > 0 && (
        <ul className="list-disc pl-5 text-sm text-text-2">
          {x.outline.map((o) => (
            <li key={o}>{o}</li>
          ))}
        </ul>
      )}
      {x.rules && (
        <p className="text-xs text-text-2">
          <span className="font-medium text-text">Rules:</span> {x.rules}
        </p>
      )}
      <When when={x.when} />
      {x.why && (
        <p className="text-xs text-text-2">
          <span className="font-medium text-text">Why now:</span> {x.why}
        </p>
      )}
      <Also also={x.alsoOn} />
    </li>
  );
}

export function MediaCard({ x, projectId }: { x: MediaIdea; projectId: string }) {
  const k = keyOf("media", `${x.platform} ${x.title}`);
  return (
    <li className="card flex flex-col gap-2.5 p-4">
      <div className="flex items-start gap-2">
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <PlatformBadge p={platformOf(x.platform)} verb="Make for" detail={x.format} />
            <EffortChip e={x.effort ?? (/^youtube$/i.test(x.platform) ? "big" : "medium")} />
          </div>
          <Title projectId={projectId} k={k} todo={mediaTodo(x)}>
            {x.title}
          </Title>
        </div>
        <DoneToggle projectId={projectId} k={k} />
      </div>
      <p className="text-sm">
        <span className="font-medium">Hook:</span> <span className="text-text-2">{x.hook}</span>
      </p>
      {x.outline.length > 0 && (
        <ol className="list-decimal pl-5 text-sm text-text-2">
          {x.outline.map((o) => (
            <li key={o}>{o}</li>
          ))}
        </ol>
      )}
      {x.keywords?.length ? (
        <p className="flex flex-wrap items-center gap-1.5 text-xs">
          <Search size={12} className="text-text-2" />
          {x.keywords.map((q) => (
            <span key={q} className="rounded-full border border-border px-2 py-0.5">
              {q}
            </span>
          ))}
        </p>
      ) : null}
      {x.caption && (
        <div className="rounded-lg border border-border bg-muted px-3 py-2 text-sm">
          <p className="whitespace-pre-line">{x.caption}</p>
          {x.hashtags?.length ? (
            <p className="mt-1 text-xs text-brand">{x.hashtags.join(" ")}</p>
          ) : null}
          <div className="mt-2">
            <CopyText
              text={`${x.caption}${x.hashtags?.length ? `\n\n${x.hashtags.join(" ")}` : ""}`}
              label="Copy caption"
            />
          </div>
        </div>
      )}
      <When when={x.when} />
      {x.why && (
        <p className="text-xs text-text-2">
          <span className="font-medium text-text">Why now:</span> {x.why}
        </p>
      )}
      <Also also={x.alsoOn} />
    </li>
  );
}

const LINK_TYPE: Record<LinkTarget["type"], string> = {
  "awesome-list": "Awesome list",
  directory: "Directory",
  "guest-post": "Guest post",
  podcast: "Podcast",
  roundup: "Roundup article",
  newsletter: "Newsletter",
  other: "Link",
};
export const linkTypeLabel = (t: LinkTarget["type"]) => LINK_TYPE[t];

export function LinkTargetRow({ x, projectId }: { x: LinkTarget; projectId: string }) {
  const k = keyOf("link", x.url);
  const effort: Effort = x.effort === "low" ? "quick" : x.effort === "high" ? "big" : "medium";
  return (
    <li className="flex gap-3 px-4 py-3.5">
      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-surface">
        <Favicon domain={platformOf("", x.url).domain} size={16} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <Chip tone="brand">{LINK_TYPE[x.type]}</Chip>
          <EffortChip e={effort} />
          {x.proof === "verified" && <Chip tone="good">Page checked</Chip>}
        </div>
        <Title projectId={projectId} k={k} todo={linkTodo(x)}>
          {x.name}
        </Title>
        <a
          href={x.url}
          target="_blank"
          rel="noreferrer"
          className="inline-flex max-w-full items-center gap-1 truncate text-xs text-brand hover:underline"
        >
          {x.url.replace(/^https?:\/\//, "").slice(0, 80)} <ExternalLink size={10} />
        </a>
        <p className="mt-1 text-sm text-text-2">{x.why}</p>
        <p className="mt-0.5 text-sm">
          <span className="font-medium">How:</span> <span className="text-text-2">{x.how}</span>
        </p>
      </div>
      <DoneToggle projectId={projectId} k={k} />
    </li>
  );
}

const PROMO: Record<Subreddit["selfPromo"], { tone: Tone; label: string }> = {
  allowed: { tone: "good", label: "Self-promo OK" },
  limited: { tone: "brand", label: "Self-promo limited" },
  banned: { tone: "bad", label: "No self-promo" },
};

/** Karma first, then where the buyers are and what each sub allows. */
export function RedditGuide({ plan }: { plan: RedditPlan }) {
  return (
    <section className="card">
      {plan.karma && (
        <div className="flex gap-3 border-b border-border p-5">
          <Sprout size={18} className="mt-0.5 shrink-0 text-good" />
          <div>
            <h2 className="text-sm font-semibold">Reddit: build karma before you post</h2>
            <p className="mt-1 text-sm leading-relaxed text-text-2">{plan.karma}</p>
          </div>
        </div>
      )}
      {plan.subreddits.length > 0 && (
        <details>
          <summary className="cursor-pointer px-5 py-3 text-sm font-semibold">
            {plan.subreddits.length} subreddits where your buyers talk, and their rules
          </summary>
          <ul className="divide-y divide-border border-t border-border">
            {plan.subreddits.map((s) => (
              <li key={s.name} className="flex flex-col gap-1 px-5 py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={`https://www.reddit.com/${s.name}/`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-medium hover:underline"
                  >
                    {s.name} <ExternalLink size={11} className="text-text-2" />
                  </a>
                  {s.size && <span className="text-xs text-text-2">{s.size}</span>}
                  <Chip tone={PROMO[s.selfPromo].tone}>{PROMO[s.selfPromo].label}</Chip>
                  {s.minKarma && <Chip tone="warn">Needs karma: {s.minKarma}</Chip>}
                </div>
                <p className="text-sm text-text-2">{s.why}</p>
                {s.rules && (
                  <p className="text-xs text-text-2">
                    <span className="font-medium text-text">Rules:</span> {s.rules}
                  </p>
                )}
              </li>
            ))}
          </ul>
          <p className="border-t border-border px-5 py-2.5 text-xs text-text-2">
            Rules come from a web search and change often. Check each sidebar before posting. Times
            are in {plan.timezone}.
          </p>
        </details>
      )}
    </section>
  );
}

export const REACH_GROUP: Record<ReachItem["group"], string> = {
  launch: "Launch sites",
  list: "Lists & directories",
  community: "Communities",
  people: "People",
};

export function ReachCard({ x, projectId }: { x: ReachItem; projectId: string }) {
  const k = keyOf("reach", x.url || x.name);
  const where = platformOf(x.name, x.url);
  return (
    <li className="card flex flex-col gap-2.5 p-4">
      <div className="flex items-start gap-2">
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <PlatformBadge
              p={{ ...where, label: REACH_GROUP[x.group] }}
              domain={where.domain}
              detail={x.kind}
            />
            <EffortChip e={x.effort} />
          </div>
          <Title projectId={projectId} k={k} todo={reachTodo(x)}>
            {x.name}
          </Title>
          <a
            href={x.url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex max-w-full items-center gap-1 truncate text-xs text-brand hover:underline"
          >
            {x.url.replace(/^https?:\/\//, "").slice(0, 80)} <ExternalLink size={10} />
          </a>
        </div>
        <DoneToggle projectId={projectId} k={k} />
      </div>
      <p className="text-sm text-text-2">{x.why}</p>
      <When when={x.when} />
      <a
        href={`/report?url=${encodeURIComponent(x.url)}`}
        target="_blank"
        rel="noreferrer"
        className="inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline"
      >
        Generate a free competitor report for this product <ExternalLink size={10} />
      </a>
      <details className="rounded-lg border border-border bg-muted px-3 py-2">
        <summary className="cursor-pointer text-xs font-medium text-text-2">
          Draft (make it yours before sending)
        </summary>
        <p className="mt-2 text-sm leading-relaxed whitespace-pre-line">{x.draft}</p>
        <div className="mt-2">
          <CopyText text={x.draft} label="Copy draft" />
        </div>
      </details>
    </li>
  );
}
