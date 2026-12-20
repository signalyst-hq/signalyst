import "server-only";
import type { SiteScan } from "@signalyst/connectors";
import { getSetting, setSetting } from "@signalyst/db";
import { keyOf } from "@/components/bits";
import { actionStatuses, setActionStatus, todoGroups, type Visibility } from "@/lib/ai/jobs";
import { db } from "@/lib/server";

/**
 * Checks to-dos against fresh data, where a check can tell: the site scan for
 * website fixes, the visibility check for directory listings. A fix the check
 * now confirms is ticked done and marked verified. One you ticked that the check
 * still disagrees with is flagged, not reopened: the check can be wrong too.
 * To-dos no check can see (replies, posts, outreach) stay yours to tick.
 */

export interface Proof {
  state: "verified" | "still-open";
  /** Which check said so. */
  by: string;
  at: string;
  note?: string;
}

type P = { id: string; workspaceId: string };
const key = (pid: string) => `verified:${pid}`;

export async function proofs(p: P) {
  return (await getSetting<Record<string, Proof> | null>(db(), p.workspaceId, key(p.id))) ?? {};
}

async function apply(
  p: P,
  results: { k: string; ok: boolean; wasOpenIssue: boolean; by: string; note?: string }[],
) {
  const [status, all, groups] = await Promise.all([actionStatuses(p), proofs(p), todoGroups(p)]);
  const at = new Date().toISOString();
  const failing = new Set(results.filter((r) => !r.ok).map((r) => r.k));
  for (const r of results) {
    const st = status.get(r.k) ?? "open";
    if (r.ok) {
      // Fixed since the last check, or ticked and now confirmed.
      if (r.wasOpenIssue || st === "done" || all[r.k]) {
        // A to-do that also covers a check still failing isn't finished yet.
        const group = groups.find((g) => g.keys.includes(r.k));
        const blocked = group?.keys.some((k) => failing.has(k));
        if (st !== "done" && !blocked) await setActionStatus(p, r.k, "done");
        all[r.k] = { state: "verified", by: r.by, at };
      }
    } else if (st === "done") {
      all[r.k] = { state: "still-open", by: r.by, at, note: r.note };
    } else {
      delete all[r.k];
    }
  }
  await setSetting(db(), p.workspaceId, key(p.id), all);
}

/** After a site scan: each check that failed before and passes now is a fix done. */
export async function verifyScan(p: P, prev: SiteScan | undefined, scan: SiteScan) {
  const bad = (s?: string) => s === "fail" || s === "warn";
  const before = new Map((prev?.checks ?? []).map((c) => [c.id, c.status]));
  await apply(
    p,
    scan.checks
      .filter((c) => c.status !== "info")
      .map((c) => ({
        k: keyOf("fix", c.id),
        ok: !bad(c.status),
        wasOpenIssue: bad(before.get(c.id)),
        by: "Site scan",
        note: c.detail,
      })),
  );
}

/** After a visibility check: a listing it found (and opened) is a listing done. */
export async function verifyListings(p: P, prev: Visibility | undefined, v: Visibility) {
  const before = new Map((prev?.listings ?? []).map((l) => [l.site, l.listed]));
  await apply(
    p,
    v.listings
      .filter((l) => l.proof !== "you")
      .map((l) => ({
        k: keyOf("win", l.site),
        ok: l.listed,
        wasOpenIssue: before.get(l.site) === false,
        by: "Visibility check",
        note: l.listed ? undefined : `The last check didn't find a listing on ${l.site}.`,
      })),
  );
}

/** Words in a to-do that point at a site scan check. */
const CHECK_WORDS: Record<string, RegExp> = {
  google: /robots\.txt|\bcrawl/i,
  sitemap: /sitemap/i,
  broken: /broken (pages?|links?)|\b404\b/i,
  titles: /\b(page )?titles?\b/i,
  descriptions: /meta descriptions?|\bdescriptions?\b/i,
  h1: /\bh1\b|main heading/i,
  canonical: /canonical/i,
  thin: /thin (pages?|content)|word count/i,
  alt: /alt text|image descriptions?/i,
  "ai-crawlers": /ai crawlers?|gptbot|claudebot|perplexitybot/i,
  llms: /llms\.txt/i,
  schema: /schema|structured data|json-ld/i,
  faq: /\bfaq/i,
  readable: /without javascript|server[- ]render/i,
  response: /response time|\bttfb\b/i,
  https: /\bhttps\b(?!:)/i,
  og: /open graph|link previews?|og:image/i,
  legal: /privacy policy|terms of (service|use)/i,
  favicon: /favicon/i,
  lang: /page language|lang attribute/i,
};

export interface ScanPart {
  id: string;
  label: string;
  ok: boolean;
  detail: string;
}

/** The site scan checks a to-do talks about, with what the last scan found for each. */
export function scanParts(text: string, scan: SiteScan | undefined): ScanPart[] {
  if (!scan) return [];
  return scan.checks
    .filter((c) => c.status !== "info" && CHECK_WORDS[c.id]?.test(text))
    .map((c) => ({ id: c.id, label: c.label, ok: c.status === "pass", detail: c.detail }));
}
