import { and, asc, desc, eq, gt, isNull, sql } from "drizzle-orm";
import type { Db } from "./index";
import { invites, members, passwordResets, sessions, users, workspaces } from "./schema";

export type Role = "owner" | "admin" | "member";

export async function countUsers(db: Db): Promise<number> {
  const [row] = await db.select({ n: sql<number>`count(*)` }).from(users);
  return Number(row?.n ?? 0);
}

export async function getUserByEmail(db: Db, email: string) {
  const rows = await db.select().from(users).where(eq(users.email, email.toLowerCase())).limit(1);
  return rows[0] ?? null;
}

export async function createUser(
  db: Db,
  input: { email: string; name: string; passwordHash: string },
) {
  const [row] = await db
    .insert(users)
    .values({ ...input, email: input.email.toLowerCase() })
    .returning();
  if (!row) throw new Error("Could not create user");
  return row;
}

export async function setPassword(db: Db, userId: string, passwordHash: string) {
  await db.update(users).set({ passwordHash }).where(eq(users.id, userId));
}

export async function updateUserName(db: Db, userId: string, name: string) {
  await db.update(users).set({ name }).where(eq(users.id, userId));
}

export async function addMember(db: Db, workspaceId: string, userId: string, role: Role) {
  await db.insert(members).values({ workspaceId, userId, role }).onConflictDoNothing();
}

export async function membership(db: Db, userId: string) {
  const rows = await db
    .select({ workspaceId: members.workspaceId, role: members.role, name: workspaces.name })
    .from(members)
    .innerJoin(workspaces, eq(workspaces.id, members.workspaceId))
    .where(eq(members.userId, userId))
    .orderBy(asc(members.createdAt))
    .limit(1);
  return rows[0] ?? null;
}

/** Every team (workspace) a person belongs to, oldest first. */
export async function memberships(db: Db, userId: string) {
  return db
    .select({ workspaceId: members.workspaceId, role: members.role, name: workspaces.name })
    .from(members)
    .innerJoin(workspaces, eq(workspaces.id, members.workspaceId))
    .where(eq(members.userId, userId))
    .orderBy(asc(members.createdAt));
}

/** A new, empty team with this person as its owner. */
export async function createTeam(db: Db, name: string, ownerId: string): Promise<string> {
  const [row] = await db.insert(workspaces).values({ name }).returning({ id: workspaces.id });
  if (!row) throw new Error("Could not create team");
  await addMember(db, row.id, ownerId, "owner");
  return row.id;
}

/** Open invites sent to this email, in any team. */
export async function invitesFor(db: Db, email: string) {
  return db
    .select()
    .from(invites)
    .where(
      and(
        eq(invites.email, email.toLowerCase()),
        isNull(invites.acceptedAt),
        gt(invites.expiresAt, new Date().toISOString()),
      ),
    );
}

export async function listMembers(db: Db, workspaceId: string) {
  return db
    .select({
      userId: users.id,
      name: users.name,
      email: users.email,
      role: members.role,
      joinedAt: members.createdAt,
    })
    .from(members)
    .innerJoin(users, eq(users.id, members.userId))
    .where(eq(members.workspaceId, workspaceId))
    .orderBy(asc(members.createdAt));
}

export async function setMemberRole(db: Db, workspaceId: string, userId: string, role: Role) {
  await db
    .update(members)
    .set({ role })
    .where(and(eq(members.workspaceId, workspaceId), eq(members.userId, userId)));
}

export async function removeMember(db: Db, workspaceId: string, userId: string) {
  await db
    .delete(members)
    .where(and(eq(members.workspaceId, workspaceId), eq(members.userId, userId)));
}

export async function renameWorkspace(db: Db, workspaceId: string, name: string) {
  await db.update(workspaces).set({ name }).where(eq(workspaces.id, workspaceId));
}

// ---------- sessions (ids are token hashes) ----------

export async function createSession(db: Db, id: string, userId: string, expiresAt: string) {
  await db.insert(sessions).values({ id, userId, expiresAt });
}

export async function sessionUser(db: Db, id: string) {
  const rows = await db
    .select({ id: users.id, email: users.email, name: users.name, expiresAt: sessions.expiresAt })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.id, id), gt(sessions.expiresAt, new Date().toISOString())))
    .limit(1);
  return rows[0] ?? null;
}

export async function deleteSession(db: Db, id: string) {
  await db.delete(sessions).where(eq(sessions.id, id));
}

export async function deleteUserSessions(db: Db, userId: string) {
  await db.delete(sessions).where(eq(sessions.userId, userId));
}

// ---------- invites (ids are token hashes) ----------

export async function createInvite(db: Db, input: typeof invites.$inferInsert) {
  await db.insert(invites).values({ ...input, email: input.email.toLowerCase() });
}

export async function getInvite(db: Db, id: string) {
  const rows = await db
    .select({
      id: invites.id,
      email: invites.email,
      role: invites.role,
      workspaceId: invites.workspaceId,
      workspaceName: workspaces.name,
      expiresAt: invites.expiresAt,
      acceptedAt: invites.acceptedAt,
    })
    .from(invites)
    .innerJoin(workspaces, eq(workspaces.id, invites.workspaceId))
    .where(eq(invites.id, id))
    .limit(1);
  return rows[0] ?? null;
}

export async function pendingInvites(db: Db, workspaceId: string) {
  return db
    .select()
    .from(invites)
    .where(
      and(
        eq(invites.workspaceId, workspaceId),
        isNull(invites.acceptedAt),
        gt(invites.expiresAt, new Date().toISOString()),
      ),
    )
    .orderBy(desc(invites.createdAt));
}

export async function acceptInvite(db: Db, id: string) {
  await db.update(invites).set({ acceptedAt: new Date().toISOString() }).where(eq(invites.id, id));
}

export async function revokeInvite(db: Db, workspaceId: string, id: string) {
  await db.delete(invites).where(and(eq(invites.id, id), eq(invites.workspaceId, workspaceId)));
}

// ---------- password resets (ids are token hashes) ----------

export async function createPasswordReset(db: Db, id: string, userId: string, expiresAt: string) {
  await db.insert(passwordResets).values({ id, userId, expiresAt });
}

export async function usablePasswordReset(db: Db, id: string) {
  const rows = await db
    .select()
    .from(passwordResets)
    .where(
      and(
        eq(passwordResets.id, id),
        isNull(passwordResets.usedAt),
        gt(passwordResets.expiresAt, new Date().toISOString()),
      ),
    )
    .limit(1);
  return rows[0] ?? null;
}

export async function usePasswordReset(db: Db, id: string) {
  await db
    .update(passwordResets)
    .set({ usedAt: new Date().toISOString() })
    .where(eq(passwordResets.id, id));
}
