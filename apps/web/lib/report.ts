import "server-only";
import { randomBytes } from "node:crypto";
import { scanSite } from "@signalyst/connectors";
import { ensureWorkspace, getSetting, setSetting } from "@signalyst/db";
import { aiStatus, askAi, parseJson } from "@/lib/ai/engine";
import { db } from "@/lib/server";

/**
 * Free competitor report from a URL: the public /report page. One site scan (no
 * AI) plus one AI web search per report, cached per domain for a week and
 * rate-limited per visitor and per day, so a report costs at most one AI call.
 * Reports live under a "public" settings namespace, apart from any workspace.
 */

export interface ReportCompetitor {
  name: string;
  domain: string;
  offers: string;
  pricing: string | null;
  recent: { title: string; date: string | null; url: string | null }[];
}

export interface Report {
  id: string;
  url: string;
  domain: string;
  status: "running" | "done" | "error";
  createdAt: string;
  finishedAt?: string;
  error?: string;
  product?: { name: string; summary: string; category: string };
  competitors?: ReportCompetitor[];
  visibility?: {
    score: number;
    llmsTxt: boolean;
    aiBotsBlocked: string[];
    issues: string[];
    aiAnswers: { question: string; named: string[]; mentionsYou: boolean }[];
  };
  opportunities?: { title: string; why: string }[];
}

const NS = "public";
const CACHE_DAYS = 7;
export const PER_IP_PER_DAY = Number(process.env.SIGNALYST_REPORTS_PER_IP ?? 3);
export const PER_DAY = Number(process.env.SIGNALYST_REPORTS_PER_DAY ?? 25);

export const reportCta = () => ({
  text:
    process.env.SIGNALYST_REPORT_CTA_TEXT || "Track these competitors every week with Signalyst",
  url: process.env.SIGNALYST_REPORT_CTA_URL || "https://github.com/signalyst-hq/signalyst",
});

export function domainOf(input: string): string | null {
  try {
    const u = new URL(
      /^https?:\/\//i.test(input.trim()) ? input.trim() : `https://${input.trim()}`,
    );
    if (
      !u.hostname.includes(".") ||
      /^(localhost|127\.|10\.|192\.168\.|169\.254\.)/.test(u.hostname)
    )
      return null;
    return u.hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return null;
  }
}

export async function getReport(id: string): Promise<Report | null> {
  if (!/^[A-Za-z0-9_-]{6,24}$/.test(id)) return null;
  const r = await getSetting<Report | null>(db(), NS, `report:${id}`);
  // A report "running" for over 10 minutes died with the server.
  if (r?.status === "running" && Date.now() - Date.parse(r.createdAt) > 10 * 60_000)
    return { ...r, status: "error", error: "This report stopped before finishing. Try again." };
  return r;
}

type Start = { ok: true; id: string } | { ok: false; error: string };

/** Start (or reuse) a report. `who` is a visitor key (IP) for the daily limit. */
export async function startReport(input: string, who: string, email?: string): Promise<Start> {
  const domain = domainOf(input);
  if (!domain) return { ok: false, error: "That doesn't look like a public website address." };

  // Same domain in the last week: hand back that report, no new AI call.
  const cached = await getSetting<{ id: string; at: string } | null>(
    db(),
    NS,
    `report_domain:${domain}`,
  );
  if (cached && Date.now() - Date.parse(cached.at) < CACHE_DAYS * 86400_000) {
    const r = await getReport(cached.id);
    if (r && r.status !== "error") return { ok: true, id: r.id };
  }

  const day = new Date().toISOString().slice(0, 10);
  const ipKey = `report_rate:${day}:${who}`;
  const dayKey = `report_rate:${day}`;
  const [mine, all] = await Promise.all([
    getSetting<number | null>(db(), NS, ipKey),
    getSetting<number | null>(db(), NS, dayKey),
  ]);
  if ((mine ?? 0) >= PER_IP_PER_DAY)
    return { ok: false, error: `That's ${PER_IP_PER_DAY} reports today. Come back tomorrow.` };
  if ((all ?? 0) >= PER_DAY)
    return { ok: false, error: "Today's free reports are used up. Try again tomorrow." };
  const ws = await ensureWorkspace(db());
  const ai = await aiStatus(ws);
  if (!ai.ready || !ai.web) return { ok: false, error: "Reports are switched off on this server." };

  await setSetting(db(), NS, ipKey, (mine ?? 0) + 1);
  await setSetting(db(), NS, dayKey, (all ?? 0) + 1);
  const id = randomBytes(9).toString("base64url");
  const report: Report = {
    id,
    url: `https://${domain}`,
    domain,
    status: "running",
    createdAt: new Date().toISOString(),
  };
  await setSetting(db(), NS, `report:${id}`, report);
  await setSetting(db(), NS, `report_domain:${domain}`, { id, at: report.createdAt });
  if (email) await setSetting(db(), NS, `report_email:${id}`, { email: email.slice(0, 200) });
  void build(ws, report);
  return { ok: true, id };
}

const SYSTEM = `You write a short, factual competitor report for a founder. Use live web search and never report anything you did not see.

1. product: {name, summary (what it does, max 140), category (max 60)} for the site given.
2. competitors: the 3-5 closest competitors (same buyer, same job). Each: {name, domain, offers (what they sell and to whom, max 160), pricing (public starting price and model, e.g. "$10/user/mo, free plan", or null if not public), recent (0-3 launches, price changes, big releases or funding from the last 6 months: {title (max 100), date (YYYY-MM-DD or null), url (the source page or null)})}.
3. aiAnswers: ask yourself 3 questions a buyer would ask an AI assistant in this category ("best X for Y"), answer from the web, and report {question, named (the products such answers name, max 6), mentionsYou (true if the site's product is named)}.
4. opportunities: exactly 3 quick, concrete things this founder can do this month to win against these competitors, based on what you found (gaps in their pricing, features, content or listings). Each {title (max 90), why (max 160)}.
Plain words. Reply with JSON only: {product, competitors, aiAnswers, opportunities}.`;

async function build(ws: string, base: Report) {
  const save = (r: Report) => setSetting(db(), NS, `report:${r.id}`, r);
  try {
    const [scan, text] = await Promise.all([
      scanSite(base.url, { pageSpeed: false, maxPages: 8 }).catch(() => null),
      askAi(ws, {
        system: SYSTEM,
        web: true,
        timeoutMs: 300_000,
        prompt: `Site: ${base.url}\n\nSearch the web now and reply with JSON only.`,
      }),
    ]);
    const out = parseJson<{
      product?: Report["product"];
      competitors?: ReportCompetitor[];
      aiAnswers?: { question: string; named?: string[]; mentionsYou?: boolean }[];
      opportunities?: Report["opportunities"];
    }>(text);
    const issues = (scan?.checks ?? [])
      .filter((c) => c.status === "fail" && c.group !== "speed")
      .map((c) => c.label)
      .slice(0, 5);
    await save({
      ...base,
      status: "done",
      finishedAt: new Date().toISOString(),
      product: out.product,
      competitors: (out.competitors ?? []).filter((c) => c?.name && c.domain).slice(0, 5),
      visibility: {
        score: scan?.score ?? 0,
        llmsTxt: !!scan?.checks.find((c) => c.id.includes("llms") && c.status === "pass"),
        aiBotsBlocked: (scan?.aiBots ?? []).filter((b) => !b.allowed).map((b) => b.name),
        issues,
        aiAnswers: (out.aiAnswers ?? []).slice(0, 3).map((a) => ({
          question: a.question,
          named: (a.named ?? []).slice(0, 6),
          mentionsYou: !!a.mentionsYou,
        })),
      },
      opportunities: (out.opportunities ?? []).slice(0, 3),
    });
  } catch (err) {
    console.error("[signalyst] report", err);
    await save({
      ...base,
      status: "error",
      finishedAt: new Date().toISOString(),
      error: "Couldn't finish this report. Try again later.",
    });
    await setSetting(db(), NS, `report_domain:${base.domain}`, { id: base.id, at: "1970-01-01" });
  }
}
