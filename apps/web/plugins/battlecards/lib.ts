import "server-only";
import { randomBytes } from "node:crypto";
import { competitorFeed, getSetting, listCompetitors, setSetting } from "@signalyst/db";
import { addDays, todayIso } from "@signalyst/shared";
import { aiStatus, askAi, parseJson } from "@/lib/ai/engine";
import { jobState, type ProductProfile } from "@/lib/ai/jobs";
import { rivalState } from "@/lib/ai/rivals";
import { eventLabels } from "@/lib/decisions";
import { db } from "@/lib/server";

/**
 * One-page battlecard per competitor. Built from what Signalyst already knows
 * (the competitor's profile, recent changes and their labels, your product
 * profile) with one AI call and no web search, then editable as Markdown.
 */
export interface Battlecard {
  competitorId: string;
  competitor: string;
  domain: string;
  markdown: string;
  generatedAt: string;
  editedAt?: string;
  shareId?: string;
}

type P = { id: string; workspaceId: string; name: string; url: string | null; currency: string };

const key = (pid: string, cid: string) => `battlecard:${pid}:${cid}`;
const shareKey = (sid: string) => `battlecard_share:${sid}`;

export async function battlecard(p: { id: string; workspaceId: string }, cid: string) {
  return getSetting<Battlecard | null>(db(), p.workspaceId, key(p.id, cid));
}

export async function saveBattlecard(p: { id: string; workspaceId: string }, b: Battlecard) {
  await setSetting(db(), p.workspaceId, key(p.id, b.competitorId), b);
  if (b.shareId)
    await setSetting(db(), "public", shareKey(b.shareId), {
      ws: p.workspaceId,
      pid: p.id,
      cid: b.competitorId,
    });
}

/** The card behind a public share link, or null. */
export async function sharedBattlecard(sid: string): Promise<Battlecard | null> {
  if (!/^[A-Za-z0-9_-]{8,32}$/.test(sid)) return null;
  const ref = await getSetting<{ ws: string; pid: string; cid: string } | null>(
    db(),
    "public",
    shareKey(sid),
  );
  if (!ref) return null;
  const b = await getSetting<Battlecard | null>(db(), ref.ws, key(ref.pid, ref.cid));
  return b?.shareId === sid ? b : null;
}

export async function toggleShare(p: { id: string; workspaceId: string }, cid: string) {
  const b = await battlecard(p, cid);
  if (!b) return null;
  if (b.shareId) {
    await setSetting(db(), "public", shareKey(b.shareId), { revoked: true });
    b.shareId = undefined;
  } else b.shareId = randomBytes(12).toString("base64url");
  await saveBattlecard(p, b);
  return b;
}

const SYSTEM = `You write a sales battlecard: one page a founder reads before a call where the buyer is also looking at a competitor. Use only the facts given; where a fact is missing, leave the item out rather than guess.
Reply with JSON only: {
  targets (who the competitor sells to, max 140),
  strengths (3-5 short lines: where they are genuinely strong),
  weaknesses (3-5 short lines: real gaps, from reviews, pricing, missing features),
  win (3-5 short lines: where we win, specific to our product),
  landmines (3-5 questions to ask the buyer that expose their weaknesses),
  objections (3-5: {objection ("They're cheaper", "We already use X"…), reply (2 sentences, honest)})
}`;

function list(title: string, xs: string[] | undefined) {
  return xs?.length ? [`## ${title}`, "", ...xs.map((x) => `- ${x}`), ""] : [];
}

export async function generateBattlecard(p: P, cid: string): Promise<Battlecard> {
  if (!(await aiStatus(p.workspaceId)).ready) throw new Error("Connect an AI first.");
  const rival = (await listCompetitors(db(), p.id)).find((c) => c.id === cid);
  if (!rival) throw new Error("Competitor not found.");
  const [state, prof, feed, labels] = await Promise.all([
    rivalState(p.workspaceId, cid),
    jobState<ProductProfile>(p, "product_profile"),
    competitorFeed(db(), p.id, addDays(todayIso(), -90), 200),
    eventLabels(p),
  ]);
  const rp = state?.profile;
  const pr = prof?.items?.[0];
  const changes = feed.filter((e) => e.competitorId === cid).slice(0, 15);
  const text = await askAi(p.workspaceId, {
    system: SYSTEM,
    prompt: `OUR PRODUCT: ${p.name} (${p.url ?? ""})
${pr ? `What it does: ${pr.whatItDoes}\nFor: ${pr.customers.map((c) => c.who).join("; ")}\nPricing: ${pr.pricing}\nStrengths: ${pr.strengths.join("; ")}\nGaps: ${pr.gaps.join("; ")}` : ""}

COMPETITOR: ${rival.name} (${rival.domain})
${rp ? `Summary: ${rp.summary}\nOne-liner: ${rp.product.oneLiner}\nAudience: ${rp.product.audience}\nPlatforms: ${rp.product.platforms.join(", ")}\nFeatures: ${rp.product.features.join(", ")}\nEdge: ${rp.product.edge}\nPricing: free=${rp.pricing.free} trial=${rp.pricing.trial} entry=${rp.pricing.entry} plans=${rp.pricing.plans.map((x) => `${x.name} ${x.price}`).join(", ")}\nReviews: ${rp.reviews.map((r) => `${r.site} ${r.rating ?? "?"}/5 (${r.count ?? "?"})`).join(", ")}` : "(no profile pulled yet)"}
Recent changes:
${changes.map((e) => `- ${e.occurredAt.slice(0, 10)} ${e.title}${labels[e.id] ? ` [${labels[e.id]?.d}: ${labels[e.id]?.why}]` : ""}`).join("\n") || "(none)"}

Reply with JSON only.`,
  });
  const out = parseJson<{
    targets?: string;
    strengths?: string[];
    weaknesses?: string[];
    win?: string[];
    landmines?: string[];
    objections?: { objection: string; reply: string }[];
  }>(text);
  const plans = rp?.pricing.plans.map((x) => `${x.name}: ${x.price}`).join(" · ");
  const sources = [
    rp?.pricing.url
      ? `- Pricing page: ${rp.pricing.url} (checked ${rp.checkedAt.slice(0, 10)})`
      : null,
    ...(rp?.reviews ?? []).slice(0, 4).map((r) => `- ${r.site}: ${r.url}`),
    ...changes
      .filter((e) => e.url)
      .slice(0, 6)
      .map((e) => `- ${e.occurredAt.slice(0, 10)} ${e.title}: ${e.url}`),
  ].filter(Boolean) as string[];
  const md = [
    `# ${rival.name} vs ${p.name}`,
    "",
    `**What they sell:** ${rp?.product.oneLiner ?? rival.domain}`,
    "",
    plans
      ? `**Pricing:** ${plans}${rp?.pricing.free ? " · free plan" : ""}${rp?.pricing.trial ? ` · trial: ${rp.pricing.trial}` : ""}`
      : "",
    "",
    out.targets ? `**Who they target:** ${out.targets}` : "",
    "",
    ...list("Their strengths", out.strengths),
    ...list("Their weaknesses", out.weaknesses),
    ...list("Where we win", out.win),
    ...list("Landmines: questions to ask", out.landmines),
    ...(out.objections?.length
      ? ["## Objections", "", ...out.objections.map((o) => `- **"${o.objection}"** ${o.reply}`), ""]
      : []),
    ...(changes.length
      ? [
          "## Recent changes",
          "",
          ...changes
            .slice(0, 6)
            .map(
              (e) =>
                `- ${e.occurredAt.slice(0, 10)}: ${e.url ? `[${e.title}](${e.url})` : e.title}`,
            ),
          "",
        ]
      : []),
    ...(sources.length ? ["## Sources", "", ...sources, ""] : []),
  ]
    .filter((l, i, a) => !(l === "" && a[i - 1] === ""))
    .join("\n")
    .trim();
  const prev = await battlecard(p, cid);
  const b: Battlecard = {
    competitorId: cid,
    competitor: rival.name,
    domain: rival.domain,
    markdown: md,
    generatedAt: new Date().toISOString(),
    shareId: prev?.shareId,
  };
  await saveBattlecard(p, b);
  return b;
}
