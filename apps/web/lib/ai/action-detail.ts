import "server-only";
import { getSetting, setSetting } from "@signalyst/db";
import { type ActionDetail, parseDetail } from "@/lib/action-format";
import { projectContext } from "@/lib/ai/context";
import { db } from "@/lib/server";

export type { ActionDetail };

/**
 * The "open an action" window: what it is, why it matters for this product, the
 * steps, and a prompt the founder can paste into Claude Code, ChatGPT or Gemini.
 * Streams while it's written, then it's kept.
 */
const SYSTEM = `You turn one growth action into something a busy founder can do today. You know the product's real data (below). Be concrete: use the product's name, URL and numbers. Never invent numbers.

Reply in exactly this format, these six headings in this order, nothing before the first:

### What
What this action is, in plain words. Max 2 sentences.
### Why
Why it matters for THIS product, citing the data. Max 2 sentences.
### Time
Rough effort, like "30 min" or "2 hours".
### Run in
"coding agent" if the work is changing the product's code or website files, else "chat assistant".
### Steps
3 to 6 numbered steps, each starting with a verb, max 15 words.
### Prompt
A complete prompt the founder pastes into an AI to do the work. Self-contained: who they are, the product, URL, audience, the relevant numbers and pages, exactly what to produce, constraints (tone, length, format), and to ask before guessing anything missing. For a coding agent: inspect the repo first, make the change, explain what changed. 120-300 words. Plain text, no code fence around it.`;

const key = (pid: string) => `action_detail:${pid}`;

type P = { id: string; workspaceId: string; name: string; url: string | null; currency: string };

export async function cachedDetail(p: P, k: string) {
  const all = await getSetting<Record<string, ActionDetail> | null>(db(), p.workspaceId, key(p.id));
  return all?.[k] ?? null;
}

export async function detailPrompt(p: P, title: string, hint: string) {
  const ctx = await projectContext(p as Parameters<typeof projectContext>[0]);
  return {
    system: `${SYSTEM}\n\n${ctx}`,
    prompt: `Action: ${title}\n${hint ? `Context: ${hint}\n` : ""}Write it now in the format.`,
  };
}

export async function saveDetail(p: P, k: string, text: string) {
  const d = parseDetail(text);
  if (!d.what && !d.prompt) return null;
  const all =
    (await getSetting<Record<string, ActionDetail> | null>(db(), p.workspaceId, key(p.id))) ?? {};
  const keys = Object.keys(all).filter((x) => x !== k);
  const kept = Object.fromEntries(keys.slice(-199).map((x) => [x, all[x]]));
  await setSetting(db(), p.workspaceId, key(p.id), { ...kept, [k]: d });
  return d;
}
