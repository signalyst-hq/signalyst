import "server-only";
import type { Viewer } from "@/lib/auth";

/** Actions worth an audit-log line (routine clicks like ticking a to-do aren't). */
const LABEL: Record<string, string> = {
  createProject: "created a project",
  skipSetup: "created a project",
  updateProject: "changed project settings",
  deleteProject: "deleted a project",
  connect: "connected a source",
  connectGoogle: "connected a Google source",
  updateConnection: "changed a source",
  removeConnection: "removed a source",
  renameWorkspace: "renamed the workspace",
  invite: "invited a member",
  revokeInvite: "revoked an invite",
  memberRole: "changed a member's role",
  removeMember: "removed a member",
  connectAi: "changed the AI connection",
  saveGoogleClient: "changed the Google sign-in client",
  removeGoogleClient: "removed the Google sign-in client",
  disconnectGoogle: "disconnected the Google account",
  addCompetitor: "added a competitor",
  addFoundCompetitor: "added a competitor",
  removeCompetitor: "removed a competitor",
  saveAutoRefresh: "changed automatic refresh",
  createMcpToken: "created an API token",
  revokeMcpToken: "revoked an API token",
  renameMcpToken: "renamed an API token",
  saveSlackWebhook: "changed the Slack webhook",
  saveProjectInputs: "changed the project answers",
  saveGoals: "changed goals",
  saveFunnel: "saved a funnel",
  deleteFunnel: "deleted a funnel",
};

/**
 * Tell plugins (Enterprise audit log) what happened. Never throws. `action` is
 * a core action id, or a plugin's own wording ("changed single sign-on").
 */
export async function audit(user: Viewer, action: string, form?: FormData) {
  const label = LABEL[action] ?? (action.includes(" ") ? action.slice(0, 80) : undefined);
  if (!label) return;
  try {
    const { runHook } = await import("@/lib/plugins");
    const target = form?.get("projectId") ?? form?.get("name") ?? form?.get("source") ?? undefined;
    await runHook("onAudit", {
      at: new Date().toISOString(),
      workspaceId: user.workspaceId,
      userId: user.id,
      userEmail: user.email,
      action: label,
      target: typeof target === "string" ? target.slice(0, 120) : undefined,
    });
  } catch (err) {
    console.error("[signalyst] audit hook", err);
  }
}
