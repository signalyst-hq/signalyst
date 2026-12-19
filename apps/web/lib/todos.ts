import "server-only";
import { aiStatus, askAi, parseJson } from "@/lib/ai/engine";
import { jobState, runJob, type TodoGroup } from "@/lib/ai/jobs";
import { demoMode } from "@/lib/demo";

/**
 * The project's to-do list: every suggestion from every page, with copies of the
 * same piece of work grouped together. The GTM plan, Visibility, Insights and
 * Mentions are written separately, so "List on AlternativeTo" can turn up four
 * times in four wordings. Each new suggestion is matched once against the list
 * (exact wording first, then one short AI call) and stays in its group after.
 */

type P = { id: string; workspaceId: string; name: string; url: string | null; currency: string };
export type TodoInput = { k: string; title: string; from: string };

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const SYSTEM = `You keep a founder's to-do list tidy. Suggestions come from different parts of an analytics app (go-to-market plan, visibility checks, insights, mentions, competitor notes, product feature notes, site scan), so the same piece of work often shows up more than once in different words.

You get the current to-do list (id, title, and the suggestions already in it) and new suggestions (k, where it came from, text).
Put every new suggestion in exactly one to-do:
- an existing to-do when doing that to-do would also get this suggestion done (same site to list on, same page to fix, same event to track, same post to write),
- or a new to-do. New suggestions that are the same work go in the same new to-do.
Do not merge things that only share a topic: "fix GA4 tag" and "add UTM links" are two jobs; "list on AlternativeTo" and "list on SaaSHub" are two jobs.
A new to-do's title: the plainest wording of the job, max 80 characters, starting with a verb.

Reply with JSON only: {"todos":[{"id":"<existing id, or omit for a new one>","title":"<only for new>","keys":["<k>",...]}]}`;

export async function todoList(p: { id: string; workspaceId: string }) {
  return (await jobState<TodoGroup>(p, "todos"))?.items ?? [];
}

/** Put suggestions that aren't on the list yet into groups. Runs in the background. */
export async function syncTodos(p: P, items: TodoInput[]) {
  if (demoMode()) return; // the demo ships its groups in demo/fixtures.json
  const state = await jobState<TodoGroup>(p, "todos");
  if (state?.status === "running") return;
  const have = new Set((state?.items ?? []).flatMap((g) => g.keys));
  const fresh = items.filter((i) => !have.has(i.k));
  if (!fresh.length) return;
  const ai = (await aiStatus(p.workspaceId)).ready;

  await runJob<TodoGroup>(p, "todos", async () => {
    const groups = (state?.items ?? []).map((g) => ({ ...g, keys: [...g.keys] }));
    const byText = new Map<string, TodoGroup>();
    const title = new Map(items.map((i) => [i.k, i.title]));
    for (const g of groups) for (const k of g.keys) byText.set(norm(title.get(k) ?? g.title), g);

    // Same words, same job: no AI needed.
    const left: TodoInput[] = [];
    for (const i of fresh) {
      const g = byText.get(norm(i.title));
      if (g) g.keys.push(i.k);
      else left.push(i);
    }

    let n = groups.length;
    const add = (t: string, keys: string[]) => {
      const g = {
        id: `t${(++n).toString(36)}${Date.now().toString(36).slice(-3)}`,
        title: t,
        keys,
      };
      groups.push(g);
      for (const k of keys) byText.set(norm(title.get(k) ?? t), g);
    };

    for (let at = 0; at < left.length; at += 60) {
      const batch = left.slice(at, at + 60);
      let placed = new Set<string>();
      if (ai)
        try {
          const list = groups
            .slice(-120)
            .map(
              (g) =>
                `${g.id}: ${g.title}${
                  g.keys.length > 1
                    ? ` (also: ${g.keys
                        .slice(1, 4)
                        .map((k) => title.get(k))
                        .filter(Boolean)
                        .join(" | ")})`
                    : ""
                }`,
            )
            .join("\n");
          const out = parseJson<{ todos?: { id?: string; title?: string; keys?: string[] }[] }>(
            await askAi(p.workspaceId, {
              system: SYSTEM,
              prompt: `Current to-do list:\n${list || "(empty)"}\n\nNew suggestions:\n${batch
                .map((i) => `${i.k} [${i.from}]: ${i.title}`)
                .join("\n")}\n\nJSON only.`,
              timeoutMs: 180_000,
            }),
          );
          const ok = new Set(batch.map((i) => i.k));
          for (const t of out.todos ?? []) {
            const keys = (t.keys ?? []).filter((k) => ok.has(k) && !placed.has(k));
            if (!keys.length) continue;
            const g = t.id ? groups.find((x) => x.id === t.id) : undefined;
            if (g) g.keys.push(...keys);
            else add((t.title || title.get(keys[0] as string) || "To-do").slice(0, 100), keys);
            placed = new Set([...placed, ...keys]);
          }
        } catch {
          // Fall through: anything not placed becomes its own to-do.
        }
      for (const i of batch) if (!placed.has(i.k)) add(i.title, [i.k]);
    }
    return groups.slice(-600);
  });
}
