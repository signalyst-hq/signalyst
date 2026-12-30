"use server";

import {
  acceptInvite,
  addMember,
  countUsers,
  createPasswordReset,
  createUser,
  deleteUserSessions,
  ensureWorkspace,
  getInvite,
  getUserByEmail,
  renameWorkspace,
  setPassword,
  usablePasswordReset,
  usePasswordReset,
} from "@signalyst/db";
import { redirect } from "next/navigation";
import { z } from "zod";
import {
  endSession,
  hashPassword,
  hoursFromNow,
  localBypassAllowed,
  newToken,
  signupOpen,
  startSession,
  tokenId,
  verifyPassword,
} from "@/lib/auth";
import { db } from "@/lib/server";

export type AuthState = { error?: string; sent?: boolean; email?: string } | undefined;

const email = z.string().trim().toLowerCase().email("Enter a valid email address");
const password = z.string().min(8, "Use at least 8 characters").max(200);
const name = z.string().trim().min(1, "Enter your name").max(80);

function safeNext(next: FormDataEntryValue | null): string {
  const v = typeof next === "string" ? next : "";
  return v.startsWith("/") && !v.startsWith("//") ? v : "/app";
}

export async function loginAction(_: AuthState, form: FormData): Promise<AuthState> {
  const parsed = z.object({ email, password: z.string().min(1, "Enter your password") }).safeParse({
    email: form.get("email"),
    password: form.get("password"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const user = await getUserByEmail(db(), parsed.data.email);
  const ok = user ? await verifyPassword(parsed.data.password, user.passwordHash) : false;
  if (!user || !ok) return { error: "Email or password is wrong.", email: parsed.data.email };
  await startSession(user.id);
  redirect(safeNext(form.get("next")));
}

export async function signupAction(_: AuthState, form: FormData): Promise<AuthState> {
  const first = (await countUsers(db())) === 0;
  if (!first && !signupOpen())
    return { error: "Sign-up is invite only on this server. Ask an admin for an invite link." };
  const parsed = z
    .object({ name, email, password, workspace: z.string().trim().max(80).optional() })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  if (await getUserByEmail(db(), parsed.data.email))
    return { error: "An account with this email already exists. Log in instead." };

  const user = await createUser(db(), {
    email: parsed.data.email,
    name: parsed.data.name,
    passwordHash: await hashPassword(parsed.data.password),
  });
  // The first account owns the existing (default) workspace and its projects.
  const workspaceId = await ensureWorkspace(db());
  const workspaceName = parsed.data.workspace || `${parsed.data.name.split(" ")[0]}'s workspace`;
  if (first) await renameWorkspace(db(), workspaceId, workspaceName);
  await addMember(db(), workspaceId, user.id, first ? "owner" : "member");
  await startSession(user.id);
  redirect("/app");
}

export async function logoutAction(): Promise<void> {
  await endSession();
  redirect("/login");
}

export async function forgotPasswordAction(_: AuthState, form: FormData): Promise<AuthState> {
  const parsed = email.safeParse(form.get("email"));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const user = await getUserByEmail(db(), parsed.data);
  if (user) {
    const { token, id } = newToken();
    await createPasswordReset(db(), id, user.id, hoursFromNow(1));
    const base = process.env.SIGNALYST_PUBLIC_URL ?? "http://localhost:4500";
    // No email delivery yet: the link goes to the server log for the admin.
    console.info(
      `[signalyst] Password reset link for ${user.email}: ${base}/reset-password?token=${token}`,
    );
  }
  // Same answer whether or not the account exists.
  return { sent: true, email: parsed.data };
}

export async function resetPasswordAction(_: AuthState, form: FormData): Promise<AuthState> {
  const token = String(form.get("token") ?? "");
  const parsed = z
    .object({ password, confirm: z.string() })
    .refine((v) => v.password === v.confirm, { message: "The two passwords don't match" })
    .safeParse({ password: form.get("password"), confirm: form.get("confirm") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const reset = await usablePasswordReset(db(), tokenId(token));
  if (!reset) return { error: "This link has expired or was already used. Ask for a new one." };
  await setPassword(db(), reset.userId, await hashPassword(parsed.data.password));
  await usePasswordReset(db(), reset.id);
  await deleteUserSessions(db(), reset.userId);
  await startSession(reset.userId);
  redirect("/app");
}

export async function acceptInviteAction(_: AuthState, form: FormData): Promise<AuthState> {
  const token = String(form.get("token") ?? "");
  const invite = await getInvite(db(), tokenId(token));
  if (!invite || invite.acceptedAt || invite.expiresAt < new Date().toISOString())
    return { error: "This invite has expired or was already used." };
  const parsed = z.object({ name, password }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };

  let user = await getUserByEmail(db(), invite.email);
  if (user) {
    if (!(await verifyPassword(parsed.data.password, user.passwordHash)))
      return { error: "You already have an account. Enter its password to join." };
  } else {
    user = await createUser(db(), {
      email: invite.email,
      name: parsed.data.name,
      passwordHash: await hashPassword(parsed.data.password),
    });
  }
  await addMember(db(), invite.workspaceId, user.id, invite.role);
  await acceptInvite(db(), invite.id);
  await startSession(user.id);
  redirect("/app");
}

/** Signed in as the invited person: join the team and switch to it. */
export async function joinInviteAction(form: FormData): Promise<void> {
  const { currentUser, switchTeam } = await import("@/lib/auth");
  const me = await currentUser();
  const invite = await getInvite(db(), tokenId(String(form.get("token") ?? "")));
  if (!me || !invite || invite.acceptedAt || invite.expiresAt < new Date().toISOString())
    redirect("/login");
  if (invite.email !== me.email) redirect("/login");
  await addMember(db(), invite.workspaceId, me.id, invite.role);
  await acceptInvite(db(), invite.id);
  await switchTeam(invite.workspaceId);
  redirect("/app");
}

/**
 * Local shortcut: no sign-up form. Only while the server answers on this
 * machine alone (the default); refused once remote access is turned on.
 * Signs in as the workspace owner, creating a local owner on a fresh install,
 * and opens the sample project if there are no real projects yet.
 */
export async function skipLoginAction(): Promise<void> {
  if (!localBypassAllowed()) redirect("/login");
  const { listMembers, listProjects, seedDemoProject } = await import("@signalyst/db");
  const workspaceId = await ensureWorkspace(db());
  const owner = (await listMembers(db(), workspaceId)).find((m) => m.role === "owner");
  let userId = owner?.userId;
  if (!userId) {
    const user = await createUser(db(), {
      email: "local@signalyst.local",
      name: "Local user",
      passwordHash: await hashPassword(newToken().token),
    });
    await addMember(db(), workspaceId, user.id, "owner");
    userId = user.id;
  }
  await startSession(userId);
  const projects = await listProjects(db(), workspaceId);
  const sample = projects.find((p) => p.demo) ?? (await seedDemoProject(db(), workspaceId));
  redirect(`/p/${sample.id}`);
}
