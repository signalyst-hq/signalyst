import "server-only";
import { join } from "node:path";
import { getSetting, listProjects } from "@signalyst/db";
import { getDb } from "@signalyst/db/node";
import {
  ACCENT_IDS,
  type AccentId,
  DEFAULT_ACCENT,
  DEFAULT_STYLE,
  importKey,
  type SchemeChoice,
  STYLE_IDS,
  type StyleId,
} from "@signalyst/shared";
import { encryptionKeyBase64 } from "@signalyst/shared/node";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";

// Paths are relative to the repo root when running from apps/web.
const root = join(process.cwd(), "..", "..");
process.env.SIGNALYST_DATA_DIR ??= join(root, "data");
process.env.SIGNALYST_MIGRATIONS_DIR ??= join(root, "packages", "db", "drizzle");

export function db() {
  return getDb();
}

let keyPromise: Promise<CryptoKey> | undefined;
export function key(): Promise<CryptoKey> {
  keyPromise ??= importKey(encryptionKeyBase64());
  return keyPromise;
}

/** The signed-in user's workspace. */
export async function workspaceId(): Promise<string> {
  const { requireUser } = await import("./auth");
  return (await requireUser()).workspaceId;
}

export async function deps() {
  return { db: db(), key: await key() };
}

export async function projectsList() {
  return listProjects(db(), await workspaceId());
}

export const PROJECT_COOKIE = "signalyst_project";

/** A project in the signed-in user's workspace, or 404. */
export async function projectOr404(projectId: string) {
  const project = (await projectsList()).find((p) => p.id === projectId);
  if (!project) notFound();
  return project;
}

/** Selected project: ?project=…, then the last one picked (cookie), then the first one. */
export async function currentProject(projectId?: string) {
  const all = await projectsList();
  const jar = await cookies();
  // The page's own record of the open project wins over the proxy's.
  const remembered = jar.get("signalyst_open_project")?.value ?? jar.get(PROJECT_COOKIE)?.value;
  return (
    all.find((p) => p.id === projectId) ?? all.find((p) => p.id === remembered) ?? all[0] ?? null
  );
}

export interface Appearance {
  style: StyleId;
  accent: AccentId;
  scheme: SchemeChoice;
}

export async function appearance(): Promise<Appearance> {
  const { currentUser } = await import("./auth");
  const user = await currentUser();
  const saved = user
    ? await getSetting<Partial<Appearance>>(db(), user.workspaceId, "appearance")
    : null;
  const style = STYLE_IDS.includes(saved?.style as StyleId)
    ? (saved?.style as StyleId)
    : DEFAULT_STYLE;
  const accent = ACCENT_IDS.includes(saved?.accent as AccentId)
    ? (saved?.accent as AccentId)
    : DEFAULT_ACCENT;
  const scheme: SchemeChoice =
    saved?.scheme === "light" || saved?.scheme === "dark" ? saved.scheme : "system";
  return { style, accent, scheme };
}
