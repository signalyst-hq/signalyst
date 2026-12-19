import "server-only";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  addMember,
  createUser,
  ensureWorkspace,
  getUserByEmail,
  listCompetitors,
  listMembers,
  listProjects,
  seedDemoProject,
  setSetting,
} from "@signalyst/db";
import { hashPassword, newToken } from "./auth";
import { db } from "./server";

/**
 * Read-only public demo. Turned on with SIGNALYST_DEMO=1 (DEMO_MODE=true also works).
 * Everyone is signed in as one demo user, every write is refused on the server,
 * and AI features answer from pre-written text in demo/fixtures.json.
 */
export function demoMode(): boolean {
  return process.env.SIGNALYST_DEMO === "1" || process.env.DEMO_MODE === "true";
}

export const DEMO_EMAIL = "demo@signalyst.example";

interface Fixtures {
  /** When the fixtures were written. Every date inside is shifted by (now - this). */
  writtenAt: string;
  /** Settings rows. Keys use {pid} for the project and {cid:Name} for a competitor. */
  settings: Record<string, unknown>;
  /** Canned Ask AI answers, matched on the question. */
  ask: { q: string; a: string }[];
}

let fixtures: Fixtures | null = null;
export function demoFixtures(): Fixtures {
  fixtures ??= JSON.parse(
    readFileSync(join(process.cwd(), "demo", "fixtures.json"), "utf8"),
  ) as Fixtures;
  return fixtures;
}

const ISO = /^\d{4}-\d{2}-\d{2}(T[\d:.]+Z)?$/;

/** Moves every ISO date in the fixtures forward so the demo always looks current. */
function shiftDates<T>(value: T, ms: number): T {
  if (typeof value === "string" && ISO.test(value)) {
    const d = new Date(Date.parse(value.length === 10 ? `${value}T12:00:00Z` : value) + ms);
    return (value.length === 10 ? d.toISOString().slice(0, 10) : d.toISOString()) as T;
  }
  if (Array.isArray(value)) return value.map((v) => shiftDates(v, ms)) as T;
  if (value && typeof value === "object")
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, shiftDates(v, ms)])) as T;
  return value;
}

let seeding: Promise<{ userId: string; workspaceId: string }> | null = null;

/** Creates the demo user, the Acme project and its saved AI results, once. */
export function ensureDemo() {
  seeding ??= (async () => {
    const workspaceId = await ensureWorkspace(db());
    let user = await getUserByEmail(db(), DEMO_EMAIL);
    if (!user) {
      user = await createUser(db(), {
        email: DEMO_EMAIL,
        name: "Demo user",
        passwordHash: await hashPassword(newToken().token),
      });
      const members = await listMembers(db(), workspaceId);
      if (!members.some((m) => m.userId === user?.id))
        await addMember(db(), workspaceId, user.id, "owner");
    }
    const had = (await listProjects(db(), workspaceId)).length > 0;
    const project = await seedDemoProject(db(), workspaceId, { showcase: true });
    if (!had) {
      const f = demoFixtures();
      const shift = Date.now() - Date.parse(f.writtenAt);
      const rivals = await listCompetitors(db(), project.id);
      for (const [rawKey, value] of Object.entries(f.settings)) {
        const k = rawKey
          .replace("{pid}", project.id)
          .replace(
            /\{cid:([^}]+)\}/,
            (_, name: string) => rivals.find((r) => r.name === name)?.id ?? name,
          );
        await setSetting(db(), workspaceId, k, shiftDates(value, shift));
      }
    }
    return { userId: user.id, workspaceId };
  })();
  return seeding;
}

/** A canned Ask AI answer for the demo. */
export function demoAnswer(question: string): string {
  const q = question.toLowerCase().replace(/[^a-z0-9 ]/g, "");
  const words = new Set(q.split(" ").filter((w) => w.length > 3));
  let best: { a: string; score: number } | null = null;
  for (const item of demoFixtures().ask) {
    const score = item.q
      .toLowerCase()
      .replace(/[^a-z0-9 ]/g, "")
      .split(" ")
      .filter((w) => w.length > 3 && words.has(w)).length;
    if (score > (best?.score ?? 1)) best = { a: item.a, score };
  }
  return (
    best?.a ??
    "This is the read-only demo, so Ask AI only answers the suggested questions here. Self-host Signalyst and connect Claude, Gemini or a local model to ask anything about your own numbers."
  );
}

/** Streams canned text in small pieces, the way a model would. */
export async function* demoStream(text: string) {
  const parts = text.match(/\S+\s*/g) ?? [text];
  for (let i = 0; i < parts.length; i += 3) {
    await new Promise((r) => setTimeout(r, 30));
    yield { t: "text" as const, d: parts.slice(i, i + 3).join("") };
  }
}
