import "server-only";
import { competitorFeed, getProject, listCompetitors } from "@signalyst/db";
import { addDays, todayIso } from "@signalyst/shared";
import { cache } from "react";
import { keyOf } from "@/components/bits";
import { gapTodo, listingTodo } from "@/components/opportunities";
import {
  channelTodo,
  communityState,
  linkTodo,
  mediaTodo,
  postTodo,
  reachTodo,
  redditTodo,
  threadTodo,
} from "@/lib/ai/community";
import { featuresState } from "@/lib/ai/features";
import {
  type ActionStatus,
  actionStatuses,
  type GtmPlan,
  type Insight,
  jobState,
  type ProductProfile,
  visibility,
} from "@/lib/ai/jobs";
import { mentionsState } from "@/lib/ai/mentions";
import { rivalState } from "@/lib/ai/rivals";
import { db } from "@/lib/server";
import { siteScan } from "@/lib/site-scan";
import { syncTodos, todoList } from "@/lib/todos";
import { type Proof, proofs, type ScanPart, scanParts } from "@/lib/verify";

/**
 * Every to-do Signalyst has for a project, from every page, in one list. Keys are
 * the same ones each page uses, and copies of the same job (grouped in
 * lib/todos.ts) are shown once, so ticking it in one place ticks it everywhere.
 */
export type ActionSource =
  | "insights"
  | "gtm"
  | "product"
  | "features"
  | "mentions"
  | "opportunities"
  | "website"
  | "competitors";

export interface ActionItem {
  k: string;
  title: string;
  hint: string;
  source: ActionSource;
  /** Where it came from, shown as a chip. */
  from: string;
  href: string;
  priority: "high" | "medium" | "low";
  domain?: string;
  status: ActionStatus;
  /** Other pages that suggest the same job. */
  also: { from: string; href: string; source: ActionSource }[];
  /** What a fresh check said: confirmed done, or still seen after you ticked it. */
  proof?: Proof;
  /** Site scan checks this to-do mentions, with their latest result. */
  parts?: ScanPart[];
}

type P = { id: string; workspaceId: string; name: string; url: string | null; currency: string };

export async function collectActions(p: P): Promise<ActionItem[]> {
  const base = `/p/${p.id}`;
  const [ins, gtm, prof, vis, scan, status, rivals, feed, feats, ments, groups, comm] =
    await Promise.all([
      jobState<Insight>(p, "ai_insights"),
      jobState<GtmPlan>(p, "gtm_plan"),
      jobState<ProductProfile>(p, "product_profile"),
      visibility(p),
      siteScan(p.workspaceId, p.id),
      actionStatuses(p),
      listCompetitors(db(), p.id),
      competitorFeed(db(), p.id, addDays(todayIso(), -30), 40),
      featuresState(p),
      mentionsState(p),
      todoList(p),
      communityState(p),
    ]);
  const checked = await proofs(p);
  const out: Omit<ActionItem, "status" | "also" | "proof" | "parts">[] = [];

  for (const i of ins?.items ?? [])
    out.push({
      k: keyOf("ins", i.title),
      title: i.action || i.title,
      hint: `${i.title}. ${i.what} ${i.why} Evidence: ${i.evidence.join("; ")}`,
      source: "insights",
      from: "Insights",
      href: `${base}?tab=insights`,
      priority: i.priority,
    });

  const plan = gtm?.items?.[0];
  plan?.plan.forEach((ph, n) => {
    for (const t of ph.tasks)
      out.push({
        k: keyOf("task", t),
        title: t,
        hint: `Go-to-market plan, ${ph.when}: ${ph.focus}`,
        source: "gtm",
        from: `GTM · ${ph.when}`,
        href: `${base}/strategy?tab=gtm`,
        priority: n === 0 ? "high" : n === 1 ? "medium" : "low",
      });
  });

  for (const g of prof?.items?.[0]?.gaps ?? [])
    out.push({
      k: keyOf("gap", g),
      title: `Fix: ${g}`,
      hint: "A gap in how the product or website explains itself, found by reading the site.",
      source: "product",
      from: "My product",
      href: `${base}/strategy?tab=product`,
      priority: "medium",
    });

  const opp = `${base}/opportunities`;
  const v = vis.v;
  if (v) {
    for (const l of v.listings.filter((x) => !x.listed))
      out.push({
        ...listingTodo(l),
        source: "opportunities",
        from: "Get listed",
        href: `${opp}?tab=links`,
        priority: l.priority === "high" ? "high" : l.priority === "medium" ? "medium" : "low",
        domain: l.domain,
      });
    for (const g of v.gaps)
      out.push({
        ...gapTodo(g),
        source: "opportunities",
        from: "Get on lists",
        href: `${opp}?tab=links`,
        priority: "medium",
      });
  }

  // Open problems, plus fixed ones the scan has confirmed (they show under Done).
  for (const c of scan?.scan?.checks ?? [])
    if (c.status === "fail" || c.status === "warn" || checked[keyOf("fix", c.id)])
      out.push({
        k: keyOf("fix", c.id),
        title: c.fix || c.label,
        hint: `Site scan check "${c.label}" (${c.group}): ${c.detail}${c.pages?.length ? ` Pages: ${c.pages.join(", ")}` : ""}`,
        source: "website",
        from: "Site scan",
        href: `${base}/discovery?tab=scan`,
        priority: c.status === "fail" ? "high" : "low",
      });

  const states = await Promise.all(rivals.map((r) => rivalState(p.workspaceId, r.id)));
  rivals.forEach((r, n) => {
    for (const s of states[n]?.profile?.suggestions ?? [])
      out.push({
        k: keyOf("rival", s.text),
        title: s.text,
        hint: `Because of competitor ${r.name} (${r.domain}). ${states[n]?.profile?.summary ?? ""} ${s.url ? `Source: ${s.url}` : ""}`,
        source: "competitors",
        from: r.name,
        href: `${base}/competitors/${r.id}`,
        priority: states[n]?.profile?.threat === "high" ? "high" : "medium",
        domain: r.domain,
      });
  });
  for (const m of feed.filter((e) => e.importance === "high"))
    out.push({
      k: keyOf("move", m.id),
      title: `Respond to ${m.competitor}: ${m.title}`,
      hint: `Competitor move spotted ${m.occurredAt}. ${m.note ?? ""} ${m.url ? `Source: ${m.url}` : ""}`,
      source: "competitors",
      from: m.competitor,
      href: `${base}/competitors?tab=changes`,
      priority: "high",
      domain: rivals.find((r) => r.id === m.competitorId)?.domain,
    });

  for (const f of feats?.items ?? [])
    for (const [i, t] of [...f.looseEnds, ...(f.action ? [f.action] : [])].entries())
      out.push({
        k: keyOf("feat", `${f.name}: ${t}`),
        title: `${f.name}: ${t}`,
        hint: `${f.summary} Loose ends: ${f.looseEnds.join("; ")}`,
        source: "features",
        from: f.name,
        href: `${base}/features`,
        priority:
          f.status === "broken"
            ? "high"
            : f.status === "watch" || i === f.looseEnds.length
              ? "medium"
              : "low",
      });
  for (const a of ments?.items?.[0]?.actions ?? [])
    out.push({
      k: keyOf("sig", a.text),
      title: a.text,
      hint: a.why,
      source: "mentions",
      from: "Mentions",
      href: `${base}/discovery?tab=mentions`,
      priority: "medium",
    });

  const c = comm?.items?.[0];
  for (const t of c?.threads ?? [])
    out.push({
      k: keyOf("help", t.url),
      ...threadTodo(t),
      source: "opportunities",
      from: `Help people · ${t.site}`,
      href: opp,
      priority: t.date && Date.now() - Date.parse(t.date) < 30 * 86400_000 ? "high" : "medium",
      domain: (() => {
        try {
          return new URL(t.url).hostname.replace(/^www\./, "");
        } catch {
          return undefined;
        }
      })(),
    });
  for (const x of c?.reddit?.posts ?? [])
    out.push({
      k: keyOf("reddit", x.title),
      ...redditTodo(x),
      source: "opportunities",
      from: `Reddit · ${x.subreddit}`,
      href: `${opp}?tab=posts`,
      priority: "medium",
      domain: "reddit.com",
    });
  for (const x of c?.posts ?? [])
    out.push({
      k: keyOf("post", x.title),
      ...postTodo(x),
      source: "opportunities",
      from: x.update ? "SEO · page to improve" : "Posts to write · blog",
      href: `${opp}?tab=${x.update ? "seo" : "posts"}`,
      priority: "medium",
    });
  for (const x of c?.channels ?? [])
    out.push({
      k: keyOf("chan", `${x.platform} ${x.title}`),
      ...channelTodo(x),
      source: "opportunities",
      from: `Posts to write · ${x.platform}`,
      href: `${opp}?tab=posts`,
      priority: x.effort === "quick" ? "high" : "medium",
    });
  for (const x of c?.media ?? [])
    out.push({
      k: keyOf("media", `${x.platform} ${x.title}`),
      ...mediaTodo(x),
      source: "opportunities",
      from: `Video & social · ${x.platform}`,
      href: `${opp}?tab=media`,
      priority: "low",
    });
  for (const x of c?.reach ?? [])
    out.push({
      k: keyOf("reach", x.url || x.name),
      ...reachTodo(x),
      source: "opportunities",
      from: `Reach out · ${x.kind || x.group}`,
      href: `${opp}?tab=reach`,
      priority: x.group === "launch" || x.effort === "quick" ? "medium" : "low",
    });
  for (const x of c?.links ?? [])
    out.push({
      k: keyOf("link", x.url),
      ...linkTodo(x),
      source: "opportunities",
      from: "Backlinks",
      href: `${opp}?tab=links`,
      priority: x.effort === "low" ? "medium" : "low",
    });

  const seen = new Set<string>();
  const items = out.filter((a) => !seen.has(a.k) && seen.add(a.k));
  void syncTodos(p, items);

  // One row per job: the highest-priority copy leads, the rest show as "also in".
  const rank = { high: 0, medium: 1, low: 2 } as const;
  const groupOf = new Map(groups.flatMap((g) => g.keys.map((k) => [k, g] as const)));
  const rows = new Map<string, ActionItem>();
  for (const a of [...items].sort((x, y) => rank[x.priority] - rank[y.priority])) {
    const g = groupOf.get(a.k);
    const lead = rows.get(g?.id ?? a.k);
    if (lead) {
      if (!lead.also.some((x) => x.href === a.href && x.from === a.from))
        lead.also.push({ from: a.from, href: a.href, source: a.source });
      lead.domain ??= a.domain;
      continue;
    }
    const merged = g && g.keys.filter((k) => seen.has(k)).length > 1;
    rows.set(g?.id ?? a.k, {
      ...a,
      title: merged ? g.title : a.title,
      hint: merged
        ? `${a.hint} Also suggested as: ${items
            .filter((x) => x.k !== a.k && g.keys.includes(x.k))
            .map((x) => `"${x.title}" (${x.from})`)
            .join("; ")}`
        : a.hint,
      status: status.get(a.k) ?? "open",
      also: [],
      proof: g ? g.keys.map((k) => checked[k]).find(Boolean) : checked[a.k],
      parts: scanParts(
        [
          merged ? g.title : a.title,
          ...items.filter((x) => g?.keys.includes(x.k)).map((x) => x.title),
        ].join(" "),
        scan?.scan,
      ),
    });
  }
  return [...rows.values()];
}

/** All of a project's actions, read once per request however many places show them. */
export const projectActions = cache(async (projectId: string) => {
  const p = await getProject(db(), projectId);
  return p ? collectActions(p) : [];
});

/** True when an action belongs to one of these sources (its own or a copy's). */
export const inSources = (a: ActionItem, sources?: readonly ActionSource[]) =>
  !sources?.length || sources.includes(a.source) || a.also.some((x) => sources.includes(x.source));
