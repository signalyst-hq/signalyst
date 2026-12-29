import { type Db, getSetting, setSetting } from "@signalyst/db";

/**
 * Opportunities as one flat list, read from what the Signalyst app saved. The keys
 * match the app's, so "done" here is "done" on the page and in Actions.
 */

export type Tab = "help" | "posts" | "seo" | "media" | "links" | "reach";
export type Status = "todo" | "done" | "skipped";

export interface Opportunity {
  key: string;
  tab: Tab;
  platform: string;
  title: string;
  url?: string;
  effort?: string;
  status: Status;
  note?: string;
  /** Everything Signalyst knows about it: reply drafts, outlines, rules, times. */
  details: Record<string, unknown>;
}

/** Same hash as the app's keyOf(): stable short keys from text. */
export function keyOf(prefix: string, text: string) {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0;
  return `${prefix}:${(h >>> 0).toString(36)}`;
}

// biome-ignore lint/suspicious/noExplicitAny: saved job output, read loosely on purpose
type Any = Record<string, any>;
const first = <T>(s: { items?: T[] } | null) => s?.items?.[0];

async function statuses(db: Db, ws: string, pid: string) {
  const [done, ignored, todos] = await Promise.all([
    getSetting<string[]>(db, ws, `done:${pid}`),
    getSetting<string[]>(db, ws, `ignored:${pid}`),
    getSetting<{ items?: { keys: string[] }[] }>(db, ws, `todos:${pid}`),
  ]);
  const map = new Map<string, Status>();
  for (const k of ignored ?? []) map.set(k, "skipped");
  for (const k of done ?? []) map.set(k, "done");
  // A to-do copied in several places shares one status.
  for (const g of todos?.items ?? []) {
    const s = g.keys.map((k) => map.get(k)).find(Boolean);
    if (s) for (const k of g.keys) map.set(k, s);
  }
  return { map, groups: todos?.items ?? [] };
}

export async function listOpportunities(db: Db, ws: string, pid: string): Promise<Opportunity[]> {
  const [comm, vis, scan, notes, st] = await Promise.all([
    getSetting<{ items?: Any[] }>(db, ws, `community:${pid}`),
    getSetting<{ items?: Any[] }>(db, ws, `visibility:${pid}`),
    getSetting<Any>(db, ws, `site_scan:${pid}`),
    getSetting<Record<string, { note: string }>>(db, ws, `action_notes:${pid}`),
    statuses(db, ws, pid),
  ]);
  const c = first(comm) ?? {};
  const v = first(vis) ?? {};
  const out: Opportunity[] = [];
  const add = (
    tab: Tab,
    key: string,
    platform: string,
    title: string,
    details: Any,
    url?: string,
    effort?: string,
  ) =>
    out.push({
      key,
      tab,
      platform,
      title,
      url,
      effort,
      status: st.map.get(key) ?? "todo",
      note: notes?.[key]?.note,
      details,
    });

  for (const t of c.threads ?? [])
    add("help", keyOf("help", t.url), t.site, t.title, t, t.url, "quick");
  for (const x of c.channels ?? [])
    add(
      "posts",
      keyOf("chan", `${x.platform} ${x.title}`),
      x.platform,
      x.title,
      x,
      undefined,
      x.effort,
    );
  for (const x of c.reddit?.posts ?? [])
    add(
      "posts",
      keyOf("reddit", x.title),
      `Reddit ${x.subreddit}`,
      x.title,
      x,
      undefined,
      "medium",
    );
  for (const x of c.posts ?? [])
    add(
      x.update ? "seo" : "posts",
      keyOf("post", x.title),
      x.update ? "Page to improve" : "Blog",
      x.title,
      x,
      x.update,
      x.update ? "medium" : "big",
    );
  for (const x of scan?.scan?.checks ?? [])
    if ((x.status === "fail" || x.status === "warn") && x.group !== "speed")
      add("seo", keyOf("fix", x.id), "On-page fix", x.fix || x.label, x, undefined, "quick");
  for (const x of c.media ?? [])
    add(
      "media",
      keyOf("media", `${x.platform} ${x.title}`),
      x.platform,
      x.title,
      x,
      undefined,
      x.effort,
    );
  for (const l of v.listings ?? [])
    if (!l.listed)
      add(
        "links",
        keyOf("win", l.site),
        "Directory",
        `Get listed on ${l.site}`,
        l,
        l.submitUrl ?? l.url,
        "quick",
      );
  for (const g of v.gaps ?? [])
    add(
      "links",
      keyOf("win", g.url),
      "List without you",
      `Ask to be added: ${g.source}`,
      g,
      g.url,
      "medium",
    );
  for (const x of c.links ?? [])
    add("links", keyOf("link", x.url), x.type, x.name, x, x.url, x.effort);
  for (const x of c.reach ?? [])
    add(
      "reach",
      keyOf("reach", x.url || x.name),
      `${x.group}: ${x.kind}`,
      x.name,
      x,
      x.url,
      x.effort,
    );
  return out;
}

/** Mark one opportunity (and its copies elsewhere) done, skipped or open again. */
export async function setOpportunityStatus(
  db: Db,
  ws: string,
  pid: string,
  key: string,
  status: Status,
  note?: string,
) {
  const { groups } = await statuses(db, ws, pid);
  const keys = groups.find((g) => g.keys.includes(key))?.keys ?? [key];
  const list = status === "done" ? "done" : status === "skipped" ? "ignored" : null;
  for (const name of ["done", "ignored"] as const) {
    const sk = `${name}:${pid}`;
    const cur = new Set((await getSetting<string[]>(db, ws, sk)) ?? []);
    for (const k of keys) {
      if (name === list) cur.add(k);
      else cur.delete(k);
    }
    await setSetting(db, ws, sk, [...cur].slice(-800));
  }
  if (note !== undefined) {
    const sk = `action_notes:${pid}`;
    const all = (await getSetting<Record<string, unknown>>(db, ws, sk)) ?? {};
    all[key] = { note: note.slice(0, 500), at: new Date().toISOString(), by: "mcp" };
    await setSetting(db, ws, sk, all);
  }
  return keys;
}
