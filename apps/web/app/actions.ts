"use server";

import { getConnector } from "@signalyst/connectors";
import {
  addCompetitor,
  createConnection,
  createInvite,
  createProject,
  deleteConnection,
  deleteProject,
  getConnection,
  getSetting,
  listCompetitors,
  removeCompetitor,
  removeMember,
  renameWorkspace,
  revokeInvite,
  seedDemoProject,
  setInsightFeedback,
  setMemberRole,
  setSetting,
  updateConnection,
  updateProject,
} from "@signalyst/db";
import { backfillConnection, syncConnection } from "@signalyst/jobs";
import {
  ACCENT_IDS,
  addDays,
  decryptJson,
  encryptJson,
  STYLE_IDS,
  todayIso,
} from "@signalyst/shared";
import { revalidatePath } from "next/cache";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { askAi, findClaudeCode, findGeminiCli, localMode, pickGeminiModel } from "@/lib/ai/engine";
import {
  dismissCompetitor,
  setActionStatus,
  setListing,
  startCompetitorDiscovery,
  startCompetitorWatch,
  startGtmPlan,
  startInsights,
  startProductProfile,
  startVisibility,
  toggleDone,
} from "@/lib/ai/jobs";
import { hoursFromNow, newToken, requireAdmin, requireUser, requireWriter } from "@/lib/auth";
import { googleGrant, parseClientJson, saveGoogleClient, saveGoogleGrant } from "@/lib/google";
import { db, deps, key, PROJECT_COOKIE, projectsList } from "@/lib/server";
import { startSiteScan } from "@/lib/site-scan";

export type FormState =
  { error?: string; ok?: string; link?: string; values?: Record<string, string> } | undefined;

async function ownProject(projectId: string) {
  await requireUser();
  const project = (await projectsList()).find((p) => p.id === projectId);
  if (!project) throw new Error("Project not found");
  return project;
}

async function ownConnection(connectionId: string) {
  const user = await requireUser();
  const conn = await getConnection(db(), connectionId);
  if (!conn || conn.workspaceId !== user.workspaceId) throw new Error("Not found");
  return conn;
}

const projectInput = z.object({
  name: z.string().trim().min(1, "Give your project a name").max(80),
  url: z
    .string()
    .trim()
    .max(200)
    .optional()
    .transform((v) => (v ? (v.startsWith("http") ? v : `https://${v}`) : undefined)),
  timezone: z.string().trim().min(1),
  currency: z
    .string()
    .trim()
    .regex(/^[A-Za-z]{3}$/, "Use a 3-letter currency code")
    .transform((v) => v.toUpperCase()),
});

export async function createProjectAction(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireAdmin("createProject", form);
  const parsed = projectInput.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the form" };
  const project = await createProject(db(), { workspaceId: user.workspaceId, ...parsed.data });
  await (await import("@/lib/plugins")).runHook("onProjectCreate", project);
  // The stage template: Overview numbers, setup steps and the founder answers to start from.
  const { templateOf } = await import("@/lib/stage-templates");
  const tpl = templateOf(String(form.get("stage") ?? ""));
  await setSetting(db(), user.workspaceId, `stage_template:${project.id}`, tpl.id);
  if (Object.keys(tpl.inputs).length)
    await (await import("@/lib/project-inputs")).saveProjectInputs(project, tpl.inputs);
  // Read the site right away, so Discovery has something real before any tool is connected.
  await startSiteScan(project);
  // And suggest competitors from it (one AI call), so the Gap view has someone to compare.
  void (await import("@/lib/ai/jobs")).startCompetitorDiscovery(project).catch(() => undefined);
  revalidatePath("/", "layout");
  redirect(`/p/${project.id}/sources/add?welcome=1`);
}

/** Skip setup: make a default project and go straight to it. */
export async function skipSetupAction(form: FormData): Promise<void> {
  const user = await requireAdmin("skipSetup", form);
  const name = String(form.get("name") ?? "").trim() || "My startup";
  const timezone = String(form.get("timezone") ?? "").trim() || "UTC";
  const currency = String(form.get("currency") ?? "USD").toUpperCase();
  const project = await createProject(db(), {
    workspaceId: user.workspaceId,
    name: name.slice(0, 80),
    timezone,
    currency: /^[A-Z]{3}$/.test(currency) ? currency : "USD",
  });
  await (await import("@/lib/plugins")).runHook("onProjectCreate", project);
  revalidatePath("/", "layout");
  redirect(`/p/${project.id}`);
}

export async function openSampleAction(): Promise<void> {
  const user = await requireUser();
  const project = await seedDemoProject(db(), user.workspaceId);
  revalidatePath("/", "layout");
  redirect(`/p/${project.id}`);
}

export async function updateProjectAction(_: FormState, form: FormData): Promise<FormState> {
  await requireAdmin("updateProject", form);
  const project = await ownProject(String(form.get("projectId") ?? ""));
  const parsed = projectInput.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the form" };
  await updateProject(db(), project.id, { ...parsed.data, url: parsed.data.url ?? null });
  if (parsed.data.url && parsed.data.url !== project.url)
    await startSiteScan({ ...project, url: parsed.data.url });
  revalidatePath("/", "layout");
  return { ok: "Saved." };
}

export async function deleteProjectAction(form: FormData): Promise<void> {
  await requireAdmin("deleteProject", form);
  const project = await ownProject(String(form.get("projectId") ?? ""));
  if (String(form.get("confirm") ?? "").trim() !== project.name) return;
  await deleteProject(db(), project.id);
  const { shotFile } = await import("@/lib/web-checks");
  await import("node:fs/promises").then((fs) => fs.rm(shotFile(project.id), { force: true }));
  const jar = await cookies();
  if (jar.get(PROJECT_COOKIE)?.value === project.id) jar.delete(PROJECT_COOKIE);
  if (jar.get("signalyst_open_project")?.value === project.id) jar.delete("signalyst_open_project");
  revalidatePath("/", "layout");
  redirect("/app");
}

/** Test the keys, save them encrypted, then pull history in the background. */
export async function connectAction(_: FormState, form: FormData): Promise<FormState> {
  await requireAdmin("connect", form);
  const source = String(form.get("source") ?? "");
  const connector = getConnector(source);
  const project = await ownProject(String(form.get("projectId") ?? ""));
  if (!connector) return { error: "Unknown source." };
  if (project.demo)
    return { error: "The sample project can't connect real tools. Create a project first." };

  const raw: Record<string, string> = {};
  for (const f of connector.fields) raw[f.key] = String(form.get(f.key) ?? "");
  // Non-secret values go back to the form so a failed try doesn't clear them.
  const values = Object.fromEntries(
    connector.fields
      .filter((f) => f.type === "text" || f.type === "select")
      .map((f) => [f.key, raw[f.key] ?? ""]),
  );
  const parsed = connector.configSchema.safeParse(raw);
  if (!parsed.success)
    return { error: parsed.error.issues[0]?.message ?? "Check the fields", values };

  const test = await connector.test(parsed.data);
  if (!test.ok) return { error: `Connection failed: ${test.error ?? "unknown error"}`, values };

  if (test.currency && test.currency !== project.currency) {
    await updateProject(db(), project.id, { currency: test.currency });
  }

  const conn = await createConnection(db(), {
    workspaceId: project.workspaceId,
    projectId: project.id,
    source,
    accountRef: test.account,
    credentials: await encryptJson(await key(), parsed.data),
  });

  void deps().then((d) =>
    backfillConnection(d, conn.id).catch((err) => console.error("[signalyst] backfill", err)),
  );

  revalidatePath("/", "layout");
  redirect(`/p/${project.id}/sources/add?connected=${source}`);
}

export async function updateConnectionAction(_: FormState, form: FormData): Promise<FormState> {
  await requireAdmin("updateConnection", form);
  const conn = await ownConnection(String(form.get("connectionId") ?? ""));
  const connector = getConnector(conn.source);
  if (!connector) return { error: "Unknown source." };
  const saved = await decryptJson<Record<string, unknown>>(await key(), conn.credentials);

  const raw: Record<string, unknown> = { ...saved };
  for (const f of connector.fields) {
    const value = String(form.get(f.key) ?? "");
    const secret = f.type === "password" || f.type === "textarea";
    if (secret && !value.trim()) continue; // keep the saved secret
    raw[f.key] = value;
  }
  const parsed = connector.configSchema.safeParse(raw);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the fields" };

  const test = await connector.test(parsed.data);
  if (!test.ok) return { error: `Connection failed: ${test.error ?? "unknown error"}` };

  await updateConnection(db(), conn.id, {
    credentials: await encryptJson(await key(), parsed.data),
    accountRef: test.account ?? conn.accountRef,
    status: "active",
    lastError: null,
  });
  try {
    // Settings can change what every past day means, so sync the whole history again.
    await backfillConnection(await deps(), conn.id);
  } catch {
    // the error is stored on the connection and shown on the Sources page
  }
  revalidatePath("/", "layout");
  redirect(`/p/${conn.projectId}/sources?saved=${conn.source}`);
}

export async function syncNowAction(form: FormData): Promise<void> {
  const conn = await ownConnection(String(form.get("connectionId") ?? ""));
  const project = await ownProject(conn.projectId);
  if (project.demo) return;
  const to = todayIso();
  const from = conn.lastSyncAt ? addDays(conn.lastSyncAt.slice(0, 10), -3) : addDays(to, -89);
  try {
    await syncConnection(await deps(), conn.id, { from, to });
  } catch {
    // error is stored on the connection and shown on the Sources page
  }
  revalidatePath("/", "layout");
}

export async function removeConnectionAction(form: FormData): Promise<void> {
  await requireAdmin("removeConnection", form);
  const conn = await ownConnection(String(form.get("connectionId") ?? ""));
  await deleteConnection(db(), conn.id);
  revalidatePath("/", "layout");
}

export async function insightFeedbackAction(form: FormData): Promise<void> {
  await requireWriter("insightFeedback", form);
  const projectId = String(form.get("projectId") ?? "");
  await ownProject(projectId);
  const value = String(form.get("feedback") ?? "");
  await setInsightFeedback(
    db(),
    String(form.get("insightId") ?? ""),
    value === "useful" || value === "wrong" ? value : null,
  );
  revalidatePath(`/p/${projectId}`, "layout");
}

const appearanceInput = z.object({
  style: z.enum(STYLE_IDS),
  accent: z.enum(ACCENT_IDS),
  scheme: z.enum(["light", "dark", "system"]),
});

export async function saveAppearanceAction(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = appearanceInput.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Pick a theme, an accent and a style." };
  await setSetting(db(), user.workspaceId, "appearance", parsed.data);
  revalidatePath("/", "layout");
  return { ok: "Saved." };
}

export async function renameWorkspaceAction(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireAdmin("renameWorkspace", form);
  const name = String(form.get("name") ?? "").trim();
  if (!name) return { error: "Enter a name" };
  await renameWorkspace(db(), user.workspaceId, name.slice(0, 80));
  revalidatePath("/", "layout");
  return { ok: "Saved." };
}

export async function inviteAction(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireAdmin("invite", form);
  const parsed = z
    .object({
      email: z.string().trim().toLowerCase().email("Enter a valid email address"),
      role: z.enum(["admin", "member"]),
    })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const { token, id } = newToken();
  await createInvite(db(), {
    id,
    workspaceId: user.workspaceId,
    email: parsed.data.email,
    role: parsed.data.role,
    invitedBy: user.id,
    expiresAt: hoursFromNow(24 * 7),
  });
  // The address people use to reach this Signalyst (works with no email at all).
  const h = await headers();
  const base =
    process.env.SIGNALYST_PUBLIC_URL ??
    `${h.get("x-forwarded-proto") ?? "http"}://${h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:4500"}`;
  const link = `${base}/invite/${token}`;
  revalidatePath("/settings");
  const { emailSender, inviteEmail, sendEmail } = await import("@/lib/email");
  const sender = await emailSender(user.workspaceId);
  if (!sender)
    return { ok: `Invite created. Copy the link and send it to ${parsed.data.email}.`, link };
  const sent = await sendEmail(
    user.workspaceId,
    inviteEmail({
      to: parsed.data.email,
      org: user.workspaceName,
      inviter: user.name || user.email,
      link,
    }),
    sender,
  );
  return sent.ok
    ? { ok: `Invite emailed to ${parsed.data.email}. You can also copy the link.`, link }
    : {
        ok: `Invite created, but the email didn't go (${sent.error}). Copy the link instead.`,
        link,
      };
}

export async function revokeInviteAction(form: FormData): Promise<void> {
  const user = await requireAdmin("revokeInvite", form);
  await revokeInvite(db(), user.workspaceId, String(form.get("inviteId") ?? ""));
  revalidatePath("/settings");
}

export async function memberRoleAction(form: FormData): Promise<void> {
  const user = await requireAdmin("memberRole", form);
  const userId = String(form.get("userId") ?? "");
  const role = String(form.get("role") ?? "");
  if (userId === user.id || (role !== "admin" && role !== "member")) return;
  await setMemberRole(db(), user.workspaceId, userId, role);
  revalidatePath("/settings");
}

export async function removeMemberAction(form: FormData): Promise<void> {
  const user = await requireAdmin("removeMember", form);
  const userId = String(form.get("userId") ?? "");
  if (userId === user.id) return;
  await removeMember(db(), user.workspaceId, userId);
  revalidatePath("/settings");
}

async function saveAi(workspaceId: string, form: FormData): Promise<string | null> {
  const provider = String(form.get("provider") ?? "claude-code");
  const prev = await getSetting<{
    provider: string;
    key?: string;
    last4?: string;
    model?: string;
  } | null>(db(), workspaceId, "ai");
  if (provider === "claude-code" || provider === "gemini-cli") {
    if (!localMode()) return "This works only when Signalyst runs on your own computer.";
    if (provider === "claude-code" && !(await findClaudeCode()))
      return "Claude Code isn't installed on this computer.";
    if (provider === "gemini-cli") {
      const g = await findGeminiCli();
      if (!g) return "Gemini CLI isn't installed on this computer.";
      if (!g.signedIn)
        return "Gemini CLI isn't signed in yet. Run `gemini` in Terminal and pick Sign in with Google.";
    }
    await setSetting(db(), workspaceId, "ai", { provider });
  } else if (provider === "anthropic" || provider === "gemini") {
    const apiKey = String(form.get("apiKey") ?? "").trim();
    const kept = prev?.provider === provider && prev.key ? prev : null;
    if (!apiKey && !kept) return "Paste an API key.";
    if (apiKey && provider === "anthropic" && !apiKey.startsWith("sk-ant-"))
      return "Anthropic keys start with sk-ant-.";
    let model = kept?.model;
    if (provider === "gemini" && apiKey) {
      try {
        model = await pickGeminiModel(apiKey);
      } catch (err) {
        return err instanceof Error ? err.message : String(err);
      }
    }
    await setSetting(
      db(),
      workspaceId,
      "ai",
      apiKey
        ? {
            provider,
            key: await encryptJson(await key(), { apiKey }),
            last4: apiKey.slice(-4),
            ...(model ? { model } : {}),
          }
        : kept,
    );
  } else if (provider === "ollama") {
    await setSetting(db(), workspaceId, "ai", {
      provider,
      baseUrl: String(form.get("baseUrl") ?? "").trim() || "http://127.0.0.1:11434",
      model: String(form.get("model") ?? "").trim() || "llama3.2",
    });
  } else return "Pick an AI.";
  return null;
}

async function testAi(workspaceId: string): Promise<FormState> {
  const t0 = Date.now();
  try {
    const out = await askAi(workspaceId, {
      system: "You are a connection test.",
      prompt: "Reply with exactly: Signalyst is connected.",
      timeoutMs: 120_000,
    });
    return { ok: `Works (${((Date.now() - t0) / 1000).toFixed(1)} s): “${out.slice(0, 80)}”` };
  } catch (err) {
    return { error: err instanceof Error ? err.message : String(err) };
  }
}

/** Onboarding and Settings: save the choice, then ask the AI one line to prove it works. */
export async function connectAiAction(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireAdmin("connectAi", form);
  const err = await saveAi(user.workspaceId, form);
  if (err) return { error: err };
  revalidatePath("/", "layout");
  return testAi(user.workspaceId);
}

export async function askAiAction(
  projectId: string,
  history: { role: "user" | "ai"; text: string }[],
): Promise<{ text?: string; error?: string }> {
  const user = await requireUser();
  const project = await ownProject(projectId);
  const last = history.at(-1);
  if (last?.role !== "user") return { error: "Ask a question." };
  try {
    const { askPrompt } = await import("@/lib/ai/ask");
    const q = await askPrompt(project, history);
    const text = await askAi(user.workspaceId, { ...q, web: true });
    return { text };
  } catch (err) {
    return { error: err instanceof Error ? err.message : String(err) };
  }
}

export async function refreshInsightsAction(form: FormData): Promise<void> {
  await requireWriter("refreshInsights", form);
  const project = await ownProject(String(form.get("projectId") ?? ""));
  await startInsights(project);
  revalidatePath("/", "layout");
}

export async function findCompetitorsAction(form: FormData): Promise<void> {
  await requireWriter("findCompetitors", form);
  const project = await ownProject(String(form.get("projectId") ?? ""));
  await startCompetitorDiscovery(project);
  revalidatePath("/", "layout");
}

export async function addFoundCompetitorAction(form: FormData): Promise<void> {
  await requireAdmin("addFoundCompetitor", form);
  const project = await ownProject(String(form.get("projectId") ?? ""));
  const name = String(form.get("name") ?? "")
    .trim()
    .slice(0, 60);
  const domain = String(form.get("domain") ?? "")
    .trim()
    .toLowerCase();
  if (!name || !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(domain)) return;
  await addCompetitor(db(), {
    workspaceId: project.workspaceId,
    projectId: project.id,
    name,
    domain,
  });
  await dismissCompetitor(project, domain);
  revalidatePath("/", "layout");
}

export async function dismissFoundCompetitorAction(form: FormData): Promise<void> {
  await requireAdmin("dismissFoundCompetitor", form);
  const project = await ownProject(String(form.get("projectId") ?? ""));
  await dismissCompetitor(project, String(form.get("domain") ?? ""));
  revalidatePath("/", "layout");
}

export async function addCompetitorAction(_: FormState, form: FormData): Promise<FormState> {
  await requireAdmin("addCompetitor", form);
  const project = await ownProject(String(form.get("projectId") ?? ""));
  const parsed = z
    .object({
      name: z.string().trim().min(1, "Enter a name").max(60),
      domain: z
        .string()
        .trim()
        .toLowerCase()
        .transform((v) => v.replace(/^https?:\/\//, "").replace(/\/.*$/, ""))
        .pipe(z.string().regex(/^[a-z0-9.-]+\.[a-z]{2,}$/, "Enter a website like rival.com")),
    })
    .safeParse({ name: form.get("name"), domain: form.get("domain") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  await addCompetitor(db(), {
    workspaceId: project.workspaceId,
    projectId: project.id,
    ...parsed.data,
  });
  revalidatePath(`/p/${project.id}`, "layout");
  return { ok: `Added ${parsed.data.name}.` };
}

export async function removeCompetitorAction(form: FormData): Promise<void> {
  await requireAdmin("removeCompetitor", form);
  const project = await ownProject(String(form.get("projectId") ?? ""));
  await removeCompetitor(db(), project.id, String(form.get("competitorId") ?? ""));
  revalidatePath(`/p/${project.id}`, "layout");
}

// ---------- Connect with Google ----------

export async function saveGoogleClientAction(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireAdmin("saveGoogleClient", form);
  const client = parseClientJson(String(form.get("client") ?? ""));
  if (!client) return { error: "That isn't an OAuth client JSON from Google Cloud." };
  await saveGoogleClient(user.workspaceId, client);
  revalidatePath("/", "layout");
  return { ok: "Saved. Every Google source can now use Connect with Google." };
}

export async function removeGoogleClientAction(): Promise<void> {
  const user = await requireAdmin("removeGoogleClient");
  await saveGoogleClient(user.workspaceId, null);
  await saveGoogleGrant(user.workspaceId, null);
  revalidatePath("/", "layout");
}

export async function disconnectGoogleAction(form: FormData): Promise<void> {
  const user = await requireAdmin("disconnectGoogle", form);
  await saveGoogleGrant(user.workspaceId, null);
  revalidatePath("/", "layout");
  const back = String(form.get("back") ?? "");
  if (back.startsWith("/")) redirect(back);
}

/** Connect GA4 or Search Console with the Google account signed in above. */
export async function connectGoogleAction(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireAdmin("connectGoogle", form);
  const source = String(form.get("source") ?? "");
  const connector = getConnector(source);
  const project = await ownProject(String(form.get("projectId") ?? ""));
  if (!connector || (source !== "ga4" && source !== "gsc")) return { error: "Unknown source." };
  const grant = await googleGrant(user.workspaceId);
  if (!grant) return { error: "Connect your Google account first." };
  const choice = String(form.get("choice") ?? "");
  if (!choice) return { error: source === "ga4" ? "Pick a property" : "Pick a site" };

  const parsed = connector.configSchema.safeParse({
    ...(source === "ga4" ? { propertyId: choice } : { siteUrl: choice }),
    oauth: grant,
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the choice" };
  const test = await connector.test(parsed.data);
  if (!test.ok) return { error: `Connection failed: ${test.error ?? "unknown error"}` };

  const conn = await createConnection(db(), {
    workspaceId: project.workspaceId,
    projectId: project.id,
    source,
    accountRef: test.account,
    credentials: await encryptJson(await key(), parsed.data),
  });
  void deps().then((d) =>
    backfillConnection(d, conn.id).catch((err) => console.error("[signalyst] backfill", err)),
  );
  revalidatePath("/", "layout");
  redirect(`/p/${project.id}/sources/add?connected=${source}`);
}

export async function rescanSiteAction(form: FormData): Promise<void> {
  await requireWriter("rescanSite", form);
  const project = await ownProject(String(form.get("projectId") ?? ""));
  await startSiteScan(project);
  revalidatePath("/", "layout");
}

export async function refreshGrowthPlanAction(form: FormData): Promise<void> {
  await requireWriter("refreshGrowthPlan", form);
  const project = await ownProject(String(form.get("projectId") ?? ""));
  const what = String(form.get("what") ?? "");
  if (what === "profile") await startProductProfile(project);
  if (what === "gtm") await startGtmPlan(project);
  if (what === "visibility") await startVisibility(project);
  if (what === "features") await (await import("@/lib/ai/features")).startFeatures(project);
  if (what === "mentions") await (await import("@/lib/ai/mentions")).startMentions(project);
  if (what === "community") await (await import("@/lib/ai/community")).startCommunity(project);
  revalidatePath("/", "layout");
}

export async function watchCompetitorsAction(form: FormData): Promise<void> {
  await requireWriter("watchCompetitors", form);
  const project = await ownProject(String(form.get("projectId") ?? ""));
  await startCompetitorWatch(project);
  revalidatePath("/", "layout");
}

/** Done, ignored, or open again. */
export async function setActionStatusAction(form: FormData): Promise<void> {
  await requireWriter("setActionStatus", form);
  const project = await ownProject(String(form.get("projectId") ?? ""));
  const k = String(form.get("key") ?? "").slice(0, 120);
  const st = String(form.get("status") ?? "");
  if (k && (st === "done" || st === "ignored" || st === "open"))
    await setActionStatus(project, k, st);
  revalidatePath("/", "layout");
}

/** Pull everything public about one tracked competitor (or re-pull). */
export async function pullCompetitorAction(form: FormData): Promise<void> {
  await requireWriter("pullCompetitor", form);
  const project = await ownProject(String(form.get("projectId") ?? ""));
  const cid = String(form.get("competitorId") ?? "");
  const rival = (await listCompetitors(db(), project.id)).find((r) => r.id === cid);
  if (!rival) return;
  const { pullRival } = await import("@/lib/ai/rivals");
  void pullRival(project, rival);
  await new Promise((r) => setTimeout(r, 300));
  revalidatePath("/", "layout");
}

/** Track a found competitor and pull it in one click. */
export async function pullFoundCompetitorAction(form: FormData): Promise<void> {
  await requireAdmin("pullFoundCompetitor", form);
  const project = await ownProject(String(form.get("projectId") ?? ""));
  const name = String(form.get("name") ?? "")
    .trim()
    .slice(0, 60);
  const domain = String(form.get("domain") ?? "")
    .trim()
    .toLowerCase();
  if (!name || !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(domain)) return;
  const have = (await listCompetitors(db(), project.id)).find((r) => r.domain === domain);
  const rival =
    have ??
    (await addCompetitor(db(), {
      workspaceId: project.workspaceId,
      projectId: project.id,
      name,
      domain,
    }));
  const { pullRival } = await import("@/lib/ai/rivals");
  void pullRival(project, rival);
  await new Promise((r) => setTimeout(r, 300));
  revalidatePath("/", "layout");
}

/** Tick or untick a suggestion, task or win. */
export async function toggleDoneAction(form: FormData): Promise<void> {
  await requireWriter("toggleDone", form);
  const project = await ownProject(String(form.get("projectId") ?? ""));
  const k = String(form.get("key") ?? "").slice(0, 120);
  if (k) await toggleDone(project, k);
  revalidatePath("/", "layout");
}

/** "I'm listed here" / "Not listed": the founder's word beats a web search. */
export async function setListingAction(form: FormData): Promise<void> {
  await requireWriter("setListing", form);
  const project = await ownProject(String(form.get("projectId") ?? ""));
  const site = String(form.get("site") ?? "").slice(0, 80);
  const listed = form.get("listed") === "1";
  const raw = String(form.get("url") ?? "").trim();
  const url = /^https?:\/\/\S+$/.test(raw) ? raw.slice(0, 400) : undefined;
  if (site) await setListing(project, site, listed, url);
  revalidatePath("/", "layout");
}

/** Sync the whole project: tools, site scan, every AI read, then the to-do list. */
export async function syncAllAction(form: FormData): Promise<void> {
  await requireWriter("syncAll", form);
  const project = await ownProject(String(form.get("projectId") ?? ""));
  if (project.demo) return;
  const { startFullSync } = await import("@/lib/full-sync");
  await startFullSync(project);
  revalidatePath("/", "layout");
}

/** Overview → About this project: save the answers and refresh Opportunities with them. */
export async function saveProjectInputsAction(_: FormState, form: FormData): Promise<FormState> {
  await requireWriter("saveProjectInputs", form);
  const project = await ownProject(String(form.get("projectId") ?? ""));
  const { INPUT_FIELDS, projectInputs, saveProjectInputs } = await import("@/lib/project-inputs");
  const before = await projectInputs(project);
  const next: Record<string, string> = {};
  for (const f of INPUT_FIELDS) {
    const v = String(form.get(f.key) ?? "")
      .trim()
      .slice(0, 300);
    if (v) next[f.key] = v;
  }
  const changed = INPUT_FIELDS.some((f) => (before[f.key] ?? "") !== (next[f.key] ?? ""));
  if (!changed) return { ok: "Nothing changed." };
  await saveProjectInputs(project, next);
  const ai = (await import("@/lib/ai/engine")).aiStatus;
  if (project.url && (await ai(project.workspaceId)).ready) {
    await (await import("@/lib/ai/community")).startCommunity(project);
    revalidatePath("/", "layout");
    return { ok: "Saved. Opportunities are being rebuilt with your answers (3 to 8 minutes)." };
  }
  revalidatePath("/", "layout");
  return { ok: "Saved." };
}

/** Settings: how often Signalyst refreshes on its own. Workspace default (off) or a project override. */
export async function saveAutoRefreshAction(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireAdmin("saveAutoRefresh", form);
  const { REFRESH_OPTIONS, setAutoRefresh, setProjectRefresh } = await import("@/lib/auto-refresh");
  const raw = String(form.get("every") ?? "");
  const projectId = String(form.get("projectId") ?? "");
  if (projectId) {
    const project = await ownProject(projectId);
    const every =
      raw === "inherit" ? "inherit" : REFRESH_OPTIONS.find((o) => o.value === raw)?.value;
    if (!every) return { error: "Pick how often." };
    await setProjectRefresh(project, every);
    revalidatePath("/", "layout");
    return {
      ok:
        every === "inherit"
          ? "Saved. This project follows the organization default."
          : every === "off"
            ? "Saved. This project only refreshes when you click."
            : "Saved. The first automatic refresh starts within 15 minutes.",
    };
  }
  const every = REFRESH_OPTIONS.find((o) => o.value === raw)?.value;
  if (!every) return { error: "Pick how often." };
  await setAutoRefresh(user.workspaceId, every);
  revalidatePath("/", "layout");
  return {
    ok:
      every === "off"
        ? "Saved. Projects that follow the default only refresh when you click."
        : "Saved. Projects that follow the default refresh within 15 minutes.",
  };
}

/** Settings → Organization → API tokens: a personal token for the MCP server, shown once. */
export async function createMcpTokenAction(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireWriter("createMcpToken", form);
  const { createToken } = await import("@signalyst/mcp");
  const name = String(form.get("name") ?? "").trim() || "Claude";
  const { token } = await createToken(db(), user.workspaceId, user.id, name);
  revalidatePath("/settings");
  return { ok: "Copy it now: Signalyst only keeps a hash and can't show it again.", link: token };
}

export async function revokeMcpTokenAction(form: FormData): Promise<void> {
  const user = await requireWriter("revokeMcpToken", form);
  const { revokeToken } = await import("@signalyst/mcp");
  const admin = user.role !== "member";
  await revokeToken(
    db(),
    user.workspaceId,
    String(form.get("id") ?? ""),
    admin ? undefined : user.id,
  );
  revalidatePath("/settings");
}

/** Competitors → Monitoring: label recent changes Ignore / Watch / Act this week. */
export async function labelChangesAction(form: FormData): Promise<void> {
  await requireWriter("labelChanges", form);
  const project = await ownProject(String(form.get("projectId") ?? ""));
  await (await import("@/lib/decisions")).startLabelling(project);
  revalidatePath("/", "layout");
}

/** Weekly brief: build it now from the labelled changes (no AI). */
export async function generateBriefAction(form: FormData): Promise<void> {
  await requireWriter("generateBrief", form);
  const project = await ownProject(String(form.get("projectId") ?? ""));
  const b = await (await import("@/lib/decisions")).saveBrief(project);
  revalidatePath("/", "layout");
  redirect(`/p/${project.id}?tab=brief&b=${b.id}`);
}

export async function sendBriefSlackAction(_: FormState, form: FormData): Promise<FormState> {
  await requireWriter("sendBriefSlack", form);
  const project = await ownProject(String(form.get("projectId") ?? ""));
  const { slackWebhook, sendBriefToSlack } = await import("@/lib/decisions");
  const url = await slackWebhook(project);
  if (!url) return { error: "Add a Slack webhook in Settings → This project first." };
  const { listBriefs } = await import("@signalyst/db");
  const brief = (await listBriefs(db(), project.id)).find((b) => b.id === form.get("briefId"));
  if (!brief) return { error: "Brief not found." };
  try {
    await sendBriefToSlack(url, brief.content);
    return { ok: "Sent to Slack." };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Couldn't reach Slack." };
  }
}

export async function saveSlackWebhookAction(_: FormState, form: FormData): Promise<FormState> {
  await requireAdmin("saveSlackWebhook", form);
  const project = await ownProject(String(form.get("projectId") ?? ""));
  const url = String(form.get("url") ?? "").trim();
  if (url && !/^https:\/\/hooks\.slack\.com\/services\/[A-Za-z0-9/_-]+$/.test(url))
    return {
      error: "That isn't a Slack incoming webhook URL (https://hooks.slack.com/services/…).",
    };
  await (await import("@/lib/decisions")).setSlackWebhook(project, url);
  revalidatePath("/settings");
  return { ok: url ? "Saved. Briefs can be sent to Slack." : "Removed." };
}

/** Competitors → Monitoring → Page watch: check pages now (text diffs + one AI call). */
export async function checkPagesAction(form: FormData): Promise<void> {
  await requireWriter("checkPages", form);
  const project = await ownProject(String(form.get("projectId") ?? ""));
  await (await import("@/lib/page-watch")).startPageWatch(project);
  revalidatePath("/", "layout");
}

/** Which pages to watch for one competitor. */
export async function saveWatchScopesAction(form: FormData): Promise<void> {
  await requireWriter("saveWatchScopes", form);
  const project = await ownProject(String(form.get("projectId") ?? ""));
  const { SCOPES } = await import("@signalyst/shared");
  const { setWatchScopes } = await import("@/lib/page-watch");
  const scopes = Object.fromEntries(SCOPES.map((s) => [s.id, form.get(s.id) === "on"])) as Record<
    (typeof SCOPES)[number]["id"],
    boolean
  >;
  await setWatchScopes(project, String(form.get("competitorId") ?? ""), scopes);
  revalidatePath("/", "layout");
}

/** Competitors → Gap: five next steps against one competitor (one AI call). */
export async function generateGapActionsAction(_: FormState, form: FormData): Promise<FormState> {
  await requireWriter("generateGapActions", form);
  const project = await ownProject(String(form.get("projectId") ?? ""));
  try {
    await (await import("@/lib/gap")).generateGapActions(
      project,
      String(form.get("competitorId") ?? ""),
    );
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Couldn't suggest next steps." };
  }
  revalidatePath(`/p/${project.id}/competitors`);
  return { ok: "Updated." };
}

/** Discovery → AI answers: the questions to ask AI assistants (10–30). */
export async function saveGeoPromptsAction(_: FormState, form: FormData): Promise<FormState> {
  await requireWriter("saveGeoPrompts", form);
  const project = await ownProject(String(form.get("projectId") ?? ""));
  const { saveGeoPrompts } = await import("@/lib/geo");
  const list = await saveGeoPrompts(project, String(form.get("prompts") ?? "").split("\n"));
  revalidatePath(`/p/${project.id}/discovery`);
  return { ok: `Saved ${list.length} questions.` };
}

/** Ask every connected AI assistant every question now. */
export async function runGeoAction(form: FormData): Promise<void> {
  await requireWriter("runGeo", form);
  const project = await ownProject(String(form.get("projectId") ?? ""));
  await (await import("@/lib/geo")).startGeoRun(project);
  revalidatePath(`/p/${project.id}/discovery`);
}

/** Alerts → Goals: one line per goal, "metric target week|month". */
export async function saveGoalsAction(_: FormState, form: FormData): Promise<FormState> {
  await requireWriter("saveGoals", form);
  const project = await ownProject(String(form.get("projectId") ?? ""));
  const { isMetricKey } = await import("@signalyst/shared");
  const { saveGoals } = await import("@/lib/alerts");
  const list = [0, 1, 2, 3, 4]
    .map((i) => ({
      metric: String(form.get(`metric${i}`) ?? ""),
      target: Number(form.get(`target${i}`) ?? 0),
      period: form.get(`period${i}`) === "week" ? ("week" as const) : ("month" as const),
    }))
    .filter((g) => isMetricKey(g.metric) && g.target > 0) as Parameters<typeof saveGoals>[1];
  await saveGoals(project, list);
  revalidatePath(`/p/${project.id}/alerts`);
  return { ok: `Saved ${list.length} goal${list.length === 1 ? "" : "s"}.` };
}

export async function sendAlertsSlackAction(_: FormState, form: FormData): Promise<FormState> {
  await requireWriter("sendAlertsSlack", form);
  const project = await ownProject(String(form.get("projectId") ?? ""));
  try {
    const n = await (await import("@/lib/alerts")).sendNewAlertsToSlack(project);
    return {
      ok: n ? `Sent ${n} new alert${n === 1 ? "" : "s"} to Slack.` : "Nothing new to send.",
    };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Couldn't reach Slack." };
  }
}

/** Funnels: save one (steps come as step0..step5 = "metric|key", "page|ga4|/path", "event|name"). */
export async function saveFunnelAction(_: FormState, form: FormData): Promise<FormState> {
  await requireWriter("saveFunnel", form);
  const project = await ownProject(String(form.get("projectId") ?? ""));
  const { isMetricKey } = await import("@signalyst/shared");
  const { saveFunnel } = await import("@/lib/funnels");
  type Step = Parameters<typeof saveFunnel>[1]["steps"][number];
  const steps: Step[] = [];
  for (let i = 0; i < 6; i++) {
    const raw = String(form.get(`step${i}`) ?? "");
    const [type, a, ...rest] = raw.split("|");
    if (type === "metric" && a && isMetricKey(a)) steps.push({ type: "metric", metric: a });
    else if (type === "page" && (a === "ga4" || a === "cloudflare") && rest.length)
      steps.push({ type: "page", source: a, path: rest.join("|") });
    else if (type === "event" && a) steps.push({ type: "event", name: [a, ...rest].join("|") });
  }
  if (steps.length < 2) return { error: "Pick at least two steps." };
  const f = await saveFunnel(project, {
    id: String(form.get("funnelId") ?? "") || undefined,
    name: String(form.get("name") ?? "").trim() || "Funnel",
    steps,
  });
  revalidatePath(`/p/${project.id}/funnels`);
  redirect(`/p/${project.id}/funnels?f=${f.id}`);
}

export async function deleteFunnelAction(form: FormData): Promise<void> {
  await requireWriter("deleteFunnel", form);
  const project = await ownProject(String(form.get("projectId") ?? ""));
  await (await import("@/lib/funnels")).deleteFunnel(project, String(form.get("funnelId") ?? ""));
  revalidatePath(`/p/${project.id}/funnels`);
  redirect(`/p/${project.id}/funnels`);
}

export async function addFunnelTemplateAction(form: FormData): Promise<void> {
  await requireWriter("addFunnelTemplate", form);
  const project = await ownProject(String(form.get("projectId") ?? ""));
  const { TEMPLATES, saveFunnel } = await import("@/lib/funnels");
  const t = TEMPLATES[Number(form.get("template") ?? 0)];
  if (!t) return;
  const f = await saveFunnel(project, t);
  revalidatePath(`/p/${project.id}/funnels`);
  redirect(`/p/${project.id}/funnels?f=${f.id}`);
}

/** Overview: hide the optional project questions (they stay in Settings → This project). */
export async function dismissInputsAction(form: FormData): Promise<void> {
  await requireUser();
  const project = await ownProject(String(form.get("projectId") ?? ""));
  await setSetting(db(), project.workspaceId, `inputs_dismissed:${project.id}`, true);
  revalidatePath(`/p/${project.id}`);
}

export async function renameMcpTokenAction(form: FormData): Promise<void> {
  const user = await requireWriter("renameMcpToken", form);
  const { renameToken } = await import("@signalyst/mcp");
  const admin = user.role !== "member";
  await renameToken(
    db(),
    user.workspaceId,
    String(form.get("id") ?? ""),
    String(form.get("name") ?? ""),
    admin ? undefined : user.id,
  );
  revalidatePath("/settings");
}
