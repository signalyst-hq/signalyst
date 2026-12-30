import "server-only";
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { createSession, deleteSession, membership, memberships, sessionUser } from "@signalyst/db";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "./server";

export const SESSION_COOKIE = "signalyst_session";
/** Which of a person's teams they're looking at (they can belong to several). */
export const TEAM_COOKIE = "signalyst_team";
const SESSION_DAYS = 30;
const N = 16384;
const R = 8;
const P = 1;
const KEYLEN = 64;

function scryptAsync(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    scrypt(password, salt, KEYLEN, { N, r: R, p: P, maxmem: 64 * 1024 * 1024 }, (err, key) =>
      err ? reject(err) : resolve(key),
    ),
  );
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await scryptAsync(password, salt);
  return ["scrypt", N, R, P, salt.toString("base64"), hash.toString("base64")].join("$");
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [algo, , , , saltB64, hashB64] = stored.split("$");
  if (algo !== "scrypt" || !saltB64 || !hashB64) return false;
  const expected = Buffer.from(hashB64, "base64");
  const actual = await scryptAsync(password, Buffer.from(saltB64, "base64"));
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

/** Random token for links and cookies; only its hash is stored. */
export function newToken(): { token: string; id: string } {
  const token = randomBytes(32).toString("base64url");
  return { token, id: tokenId(token) };
}

export function tokenId(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function hoursFromNow(hours: number): string {
  return new Date(Date.now() + hours * 3600_000).toISOString();
}

export async function startSession(userId: string): Promise<void> {
  const { token, id } = newToken();
  await createSession(db(), id, userId, hoursFromNow(SESSION_DAYS * 24));
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.SIGNALYST_PUBLIC_URL?.startsWith("https://") ?? false,
    path: "/",
    maxAge: SESSION_DAYS * 24 * 3600,
  });
}

export async function endSession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await deleteSession(db(), tokenId(token));
  jar.delete(SESSION_COOKIE);
}

export interface Viewer {
  id: string;
  email: string;
  name: string;
  workspaceId: string;
  workspaceName: string;
  role: "owner" | "admin" | "member";
}

/** The signed-in user and their workspace, or null. Cached per request. */
export const currentUser = cache(async (): Promise<Viewer | null> => {
  const { demoMode, ensureDemo } = await import("./demo");
  if (demoMode()) {
    const { userId } = await ensureDemo();
    const m = await membership(db(), userId);
    if (!m) return null;
    return {
      id: userId,
      email: "demo@signalyst.example",
      name: "Demo user",
      workspaceId: m.workspaceId,
      workspaceName: m.name,
      role: m.role,
    };
  }
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const user = await sessionUser(db(), tokenId(token));
  if (!user) return null;
  // The team chosen with the team switcher, if they still belong to it; else their first.
  const all = await memberships(db(), user.id);
  const chosen = (await cookies()).get(TEAM_COOKIE)?.value;
  const m = all.find((x) => x.workspaceId === chosen) ?? all[0];
  if (!m) return null;
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    workspaceId: m.workspaceId,
    workspaceName: m.name,
    role: m.role,
  };
});

/** Switch to another of your teams. Projects, settings and members follow it. */
export async function switchTeam(workspaceId: string): Promise<boolean> {
  const user = await requireUser();
  if (!(await memberships(db(), user.id)).some((m) => m.workspaceId === workspaceId)) return false;
  const jar = await cookies();
  jar.set(TEAM_COOKIE, workspaceId, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
  jar.delete("signalyst_project");
  return true;
}

export async function requireUser(): Promise<Viewer> {
  const user = await currentUser();
  if (!user) redirect("/login");
  return user;
}

export async function requireAdmin(action?: string, form?: FormData): Promise<Viewer> {
  const user = await requireUser();
  const { can } = await import("@/lib/plugins");
  if (!can(user, "manage")) throw new Error("Only owners and admins can do this.");
  if (action) await (await import("@/lib/audit")).audit(user, action, form);
  return user;
}

/**
 * For actions that change something. Members can (default rules); a plugin's
 * role rules can say no (Enterprise Viewer role). Logged for the audit log.
 */
export async function requireWriter(action: string, form?: FormData): Promise<Viewer> {
  const user = await requireUser();
  const { can } = await import("@/lib/plugins");
  if (!can(user, "write")) throw new Error("You have view-only access.");
  await (await import("@/lib/audit")).audit(user, action, form);
  return user;
}

export function signupOpen(): boolean {
  return process.env.SIGNALYST_SIGNUP === "open";
}

export function landingEnabled(): boolean {
  return process.env.SIGNALYST_LANDING !== "0";
}

/** "Skip sign-up" works only while the server is reachable from this machine alone. */
export function localBypassAllowed(): boolean {
  return process.env.SIGNALYST_ALLOW_REMOTE !== "1" && process.env.SIGNALYST_LOCAL_SKIP !== "0";
}
