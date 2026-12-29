import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { type Db, getSetting, schema, setSetting } from "@signalyst/db";
import { eq } from "drizzle-orm";

/**
 * Personal API tokens for the MCP server. Only a SHA-256 hash is stored; the token
 * itself is shown once, when it is made. A token acts as the user who made it,
 * inside that user's workspace.
 */
export interface StoredToken {
  id: string;
  userId: string;
  name: string;
  hash: string;
  /** First characters, so people can tell tokens apart. */
  hint: string;
  createdAt: string;
  lastUsedAt?: string;
}

const KEY = "mcp_tokens";
const PREFIX = "sgl_";

const hash = (token: string) => createHash("sha256").update(token).digest("hex");

export async function listTokens(db: Db, workspaceId: string): Promise<StoredToken[]> {
  return (await getSetting<StoredToken[] | null>(db, workspaceId, KEY)) ?? [];
}

export async function createToken(
  db: Db,
  workspaceId: string,
  userId: string,
  name: string,
): Promise<{ id: string; token: string }> {
  const token = `${PREFIX}${randomBytes(32).toString("base64url")}`;
  const id = randomBytes(8).toString("hex");
  const all = await listTokens(db, workspaceId);
  all.push({
    id,
    userId,
    name: name.trim().slice(0, 60) || "MCP token",
    hash: hash(token),
    hint: token.slice(0, PREFIX.length + 4),
    createdAt: new Date().toISOString(),
  });
  await setSetting(db, workspaceId, KEY, all.slice(-50));
  return { id, token };
}

/** Rename a token (only its owner, unless userId is left out for admins). */
export async function renameToken(
  db: Db,
  workspaceId: string,
  id: string,
  name: string,
  userId?: string,
) {
  const all = await listTokens(db, workspaceId);
  const t = all.find((x) => x.id === id && (!userId || x.userId === userId));
  if (!t) return false;
  t.name = name.trim().slice(0, 60) || t.name;
  await setSetting(db, workspaceId, KEY, all);
  return true;
}

export async function revokeToken(db: Db, workspaceId: string, id: string, userId?: string) {
  const all = await listTokens(db, workspaceId);
  await setSetting(
    db,
    workspaceId,
    KEY,
    all.filter((t) => !(t.id === id && (!userId || t.userId === userId))),
  );
}

/** The workspace and user a token belongs to, or null. */
export async function verifyToken(
  db: Db,
  token: string,
): Promise<{ workspaceId: string; userId: string; tokenId: string } | null> {
  if (!token.startsWith(PREFIX) || token.length < 20) return null;
  const want = Buffer.from(hash(token), "hex");
  const rows = await db
    .select({ workspaceId: schema.settings.workspaceId, value: schema.settings.value })
    .from(schema.settings)
    .where(eq(schema.settings.key, KEY));
  for (const r of rows) {
    const list = (r.value as StoredToken[] | null) ?? [];
    const hit = list.find((t) => {
      const got = Buffer.from(t.hash, "hex");
      return got.length === want.length && timingSafeEqual(got, want);
    });
    if (hit) {
      const day = new Date().toISOString().slice(0, 10);
      if (hit.lastUsedAt?.slice(0, 10) !== day) {
        hit.lastUsedAt = new Date().toISOString();
        await setSetting(db, r.workspaceId, KEY, list);
      }
      return { workspaceId: r.workspaceId, userId: hit.userId, tokenId: hit.id };
    }
  }
  return null;
}
