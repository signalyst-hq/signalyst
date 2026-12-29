import {
  getSetting,
  listCompetitors,
  listConnections,
  listMembers,
  pendingInvites,
} from "@signalyst/db";
import { listTokens } from "@signalyst/mcp";
import { ACCENT_IDS, ACCENTS, STYLE_IDS, STYLES } from "@signalyst/shared";
import { Plus, Trash2 } from "lucide-react";
import { headers } from "next/headers";
import Link from "next/link";
import {
  deleteProjectAction,
  disconnectGoogleAction,
  memberRoleAction,
  removeGoogleClientAction,
  removeMemberAction,
  revokeInviteAction,
  revokeMcpTokenAction,
  toggleShareDashboardAction,
} from "@/app/actions";
import { AiConnect } from "@/components/ai-connect";
import { AppearanceForm } from "@/components/appearance-form";
import { AutoRefreshForm } from "@/components/auto-refresh-form";
import { SlackWebhookForm } from "@/components/brief-forms";
import { CopyText } from "@/components/copy-text";
import { GoogleClientForm } from "@/components/google-forms";
import { McpTokenForm } from "@/components/mcp-token-form";
import { ProjectInputsForm } from "@/components/project-inputs-form";
import { ReportScheduleForm } from "@/components/report-schedule-form";
import { InviteForm, ProjectSettingsForm, WorkspaceForm } from "@/components/settings-forms";
import { PageHeader } from "@/components/ui";
import { aiChoices } from "@/lib/ai/engine";
import { requireUser } from "@/lib/auth";
import { autoRefresh, lastAutoRefresh, projectRefresh, REFRESH_OPTIONS } from "@/lib/auto-refresh";
import { slackWebhook } from "@/lib/decisions";
import { shortDate } from "@/lib/format";
import { googleClient, googleGrant } from "@/lib/google";
import { DEFAULT_GOOGLE_CLIENT } from "@/lib/google-default";
import { settingsSections, settingsTabs } from "@/lib/plugins";
import { INPUT_FIELDS, projectInputs } from "@/lib/project-inputs";
import { appearance, currentProject, db, projectsList } from "@/lib/server";
import { reportSchedule, shareToken } from "@/lib/share";

/** Two levels: settings for the project you're on, then organization-wide ones (from the plugin registry). */
const BUILT_IN = new Set([
  "project",
  "general",
  "projects",
  "members",
  "appearance",
  "ai",
  "google",
]);

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <section className="grid gap-4 border-b border-border py-7 md:grid-cols-3">
      <div>
        <h2 className="text-[15px] font-medium">{title}</h2>
        <p className="mt-1 text-sm text-text-2">{description}</p>
      </div>
      <div className="md:col-span-2">{children}</div>
    </section>
  );
}

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; project?: string }>;
}) {
  const { tab: tabParam, project: projectParam } = await searchParams;
  const user = await requireUser();
  const TABS = [...settingsTabs(user.workspaceId)].sort(
    (a, b) => Number(a.group === "org") - Number(b.group === "org"),
  );
  const tab = TABS.find((t) => t.id === tabParam)?.id ?? "project";
  const admin = user.role !== "member";
  const [refreshEvery, lastRefresh] = await Promise.all([
    autoRefresh(user.workspaceId),
    lastAutoRefresh(user.workspaceId),
  ]);
  const project = await currentProject(projectParam);
  const tokens = (await listTokens(db(), user.workspaceId)).filter(
    (t) => admin || t.userId === user.id,
  );
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host") ?? "127.0.0.1:4500"}`;
  const [ownRefresh, lastProjectRefresh] = project
    ? await Promise.all([projectRefresh(project), lastAutoRefresh(user.workspaceId, project.id)])
    : ["inherit" as const, null];
  const defaultLabel =
    REFRESH_OPTIONS.find((o) => o.value === refreshEvery)?.label.split(":")[0] ?? "Off";

  return (
    <div className="max-w-5xl">
      <PageHeader
        title="Settings"
        description={`${user.workspaceName} · you are ${user.role === "owner" ? "the owner" : `an ${user.role}`}`}
      />
      <nav className="flex flex-wrap items-end gap-1 border-b border-border">
        {TABS.map((t, i) => [
          i > 0 && TABS[i - 1]?.group !== t.group ? (
            <span
              key={`${t.id}-sep`}
              className="mx-2 mb-2 h-4 w-px self-end bg-border"
              aria-hidden
            />
          ) : null,
          <Link
            key={t.id}
            href={`/settings?tab=${t.id}${project ? `&project=${project.id}` : ""}`}
            className={`-mb-px border-b-2 px-3 py-2 text-sm ${
              t.id === tab
                ? "border-brand font-medium text-text"
                : "border-transparent text-text-2 hover:text-text"
            }`}
          >
            {t.label}
          </Link>,
        ])}
      </nav>

      {tab === "project" &&
        (project ? (
          <>
            <Section
              title={project.name}
              description="Name, website, currency and time zone for this project. Switch project in the sidebar; add or delete projects under Projects."
            >
              <ProjectSettingsForm project={project} disabled={!admin} />
            </Section>
            <Section
              title="Automatic refresh"
              description={`Override the organization default (now: ${defaultLabel}) for ${project.name} only.${lastProjectRefresh ? ` Last automatic refresh: ${new Date(lastProjectRefresh).toLocaleString()}.` : ""}`}
            >
              <AutoRefreshForm
                projectId={project.id}
                value={ownRefresh}
                options={[
                  { value: "inherit", label: `Use the organization default (${defaultLabel})` },
                  ...REFRESH_OPTIONS,
                ]}
                disabled={!admin}
              />
            </Section>
            <Section
              title="About this project"
              description="Optional answers Opportunities can't read from data: launch date, users, revenue, goal, audience and channels."
            >
              <ProjectInputsForm
                projectId={project.id}
                fields={INPUT_FIELDS}
                values={(await projectInputs(project)) as Record<string, string | undefined>}
              />
            </Section>
            <Section
              title="Slack"
              description="An incoming webhook for the channel that should get this project's weekly brief. Create one in Slack under Apps → Incoming Webhooks."
            >
              <SlackWebhookForm projectId={project.id} hasUrl={!!(await slackWebhook(project))} />
            </Section>
            <Section
              title="Read-only dashboard link"
              description="Anyone with the link sees this project's KPI snapshot (last 7 or 30 days vs before) and top channels, nothing else. Turn it off to revoke the link."
            >
              {
                await (async () => {
                  const t = await shareToken(project);
                  return (
                    <div className="flex flex-wrap items-center gap-2">
                      <form action={toggleShareDashboardAction}>
                        <input type="hidden" name="projectId" value={project.id} />
                        <button
                          type="submit"
                          className="btn btn-secondary btn-sm"
                          disabled={!admin}
                        >
                          {t ? "Turn off link" : "Create link"}
                        </button>
                      </form>
                      {t && (
                        <>
                          <code className="rounded bg-muted px-2 py-1 text-xs">{`${origin}/s/${t}`}</code>
                          <CopyText text={`${origin}/s/${t}`} label="Copy" />
                        </>
                      )}
                    </div>
                  );
                })()
              }
            </Section>
            <Section
              title="Scheduled report"
              description="Post the KPI report to this project's Slack channel every week or month. Runs with automatic refresh, so it stays off while refresh is off."
            >
              <ReportScheduleForm projectId={project.id} value={await reportSchedule(project)} />
            </Section>
            <Section
              title="Sources"
              description="The tools this project pulls numbers from, and their sync status."
            >
              <Link href={`/p/${project.id}/sources`} className="btn btn-secondary btn-sm">
                Open Sources
              </Link>
            </Section>
          </>
        ) : (
          <p className="py-8 text-sm text-text-2">No project yet. Add one under Projects.</p>
        ))}

      {tab === "general" && (
        <>
          <Section
            title="Workspace"
            description="The company or team. Holds all projects and members."
          >
            <WorkspaceForm name={user.workspaceName} disabled={!admin} />
          </Section>
          <Section
            title="Automatic refresh (default)"
            description={`For every project that doesn't set its own. Pulls fresh numbers from every tool and re-runs the weekly AI checks (competitors, mentions, features, opportunities). AI checks spend AI credits, so this is off by default. Sync everything and Sync now always work.${lastRefresh ? ` Last automatic refresh: ${new Date(lastRefresh).toLocaleString()}.` : ""}`}
          >
            <AutoRefreshForm value={refreshEvery} options={REFRESH_OPTIONS} disabled={!admin} />
          </Section>
          <Section
            title="API tokens"
            description="Personal tokens for the Signalyst MCP server, so Claude Code or Claude Desktop can read your projects, numbers and opportunities and mark opportunities done. A token acts as you. It is shown once; Signalyst keeps only a hash."
          >
            <div className="flex flex-col gap-4">
              {tokens.length > 0 && (
                <ul className="divide-y divide-border rounded-lg border border-border">
                  {tokens.map((t) => (
                    <li key={t.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                      <div className="min-w-0 flex-1">
                        <div className="font-medium">{t.name}</div>
                        <div className="text-xs text-text-2">
                          {t.hint}… · made {shortDate(t.createdAt.slice(0, 10))}
                          {t.lastUsedAt
                            ? ` · last used ${shortDate(t.lastUsedAt.slice(0, 10))}`
                            : " · never used"}
                        </div>
                      </div>
                      <form action={revokeMcpTokenAction}>
                        <input type="hidden" name="id" value={t.id} />
                        <button type="submit" className="btn btn-secondary btn-sm">
                          Revoke
                        </button>
                      </form>
                    </li>
                  ))}
                </ul>
              )}
              <McpTokenForm origin={origin} />
            </div>
          </Section>
        </>
      )}

      {settingsSections(tab, user.workspaceId).map((x) => (
        <Section key={x.id} title={x.title} description={x.description}>
          {x.render({ user, project: project ?? undefined }) as React.ReactNode}
        </Section>
      ))}
      {!BUILT_IN.has(tab) && settingsSections(tab, user.workspaceId).length === 0 && (
        <p className="py-8 text-sm text-text-2">Nothing here yet.</p>
      )}

      {tab === "projects" && <Projects admin={admin} current={project?.id} />}

      {tab === "members" && <Members workspaceId={user.workspaceId} me={user.id} admin={admin} />}

      {tab === "appearance" && <Appearance />}

      {tab === "ai" && <Ai workspaceId={user.workspaceId} admin={admin} />}

      {tab === "google" && <Google workspaceId={user.workspaceId} admin={admin} />}
    </div>
  );
}

async function Members({
  workspaceId,
  me,
  admin,
}: {
  workspaceId: string;
  me: string;
  admin: boolean;
}) {
  const [members, invites] = await Promise.all([
    listMembers(db(), workspaceId),
    pendingInvites(db(), workspaceId),
  ]);
  return (
    <>
      {admin && (
        <Section
          title="Invite"
          description="Creates a link you send yourself. No email setup needed."
        >
          <InviteForm />
        </Section>
      )}
      <Section
        title="Members"
        description="Owners and admins manage sources and settings. Members can view everything."
      >
        <div className="card divide-y divide-border">
          {members.map((m) => (
            <div key={m.userId} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-muted text-xs font-semibold">
                {m.name
                  .split(" ")
                  .map((s) => s[0])
                  .slice(0, 2)
                  .join("")
                  .toUpperCase()}
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium">
                  {m.name} {m.userId === me && <span className="text-text-2">(you)</span>}
                </div>
                <div className="truncate text-xs text-text-2">{m.email}</div>
              </div>
              {admin && m.role !== "owner" && m.userId !== me ? (
                <div className="flex items-center gap-1.5">
                  <form action={memberRoleAction}>
                    <input type="hidden" name="userId" value={m.userId} />
                    <input
                      type="hidden"
                      name="role"
                      value={m.role === "admin" ? "member" : "admin"}
                    />
                    <button type="submit" className="btn btn-ghost btn-sm capitalize">
                      {m.role} · make {m.role === "admin" ? "member" : "admin"}
                    </button>
                  </form>
                  <form action={removeMemberAction}>
                    <input type="hidden" name="userId" value={m.userId} />
                    <button
                      type="submit"
                      className="btn btn-ghost btn-sm hover:!text-bad"
                      aria-label="Remove member"
                    >
                      <Trash2 size={14} />
                    </button>
                  </form>
                </div>
              ) : (
                <span className="badge capitalize">{m.role}</span>
              )}
            </div>
          ))}
        </div>
        {invites.length > 0 && (
          <div className="mt-5">
            <h3 className="mb-2 text-sm font-medium text-text-2">Pending invites</h3>
            <div className="card divide-y divide-border">
              {invites.map((i) => (
                <div key={i.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                  <span className="min-w-0 flex-1 truncate">{i.email}</span>
                  <span className="badge capitalize">{i.role}</span>
                  <span className="text-xs text-text-2">expires {shortDate(i.expiresAt)}</span>
                  {admin && (
                    <form action={revokeInviteAction}>
                      <input type="hidden" name="inviteId" value={i.id} />
                      <button type="submit" className="btn btn-ghost btn-sm">
                        Revoke
                      </button>
                    </form>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </Section>
    </>
  );
}

async function Appearance() {
  const look = await appearance();
  return (
    <AppearanceForm
      look={look}
      styles={STYLE_IDS.map((id) => ({
        id,
        name: STYLES[id].name,
        description: STYLES[id].description,
        darkOnly: STYLES[id].scheme === "dark",
      }))}
      accents={ACCENT_IDS.map((id) => ({
        id,
        name: ACCENTS[id].name,
        color: ACCENTS[id].color ?? null,
      }))}
    />
  );
}

async function Ai({ workspaceId, admin }: { workspaceId: string; admin: boolean }) {
  const choices = await aiChoices(workspaceId);
  return (
    <Section
      title="AI"
      description="Writes insights, finds competitors and answers Ask AI. Only totals and top lists are sent, never customer data."
    >
      <p className="mb-4 text-sm">
        Now using:{" "}
        <span className={choices.status.ready ? "font-medium" : "text-bad"}>
          {choices.status.label}
        </span>
      </p>
      {admin ? (
        <AiConnect choices={choices} />
      ) : (
        <p className="text-sm text-text-2">Ask an admin to change this.</p>
      )}
    </Section>
  );
}

const GOOGLE_STEPS = [
  "Open Google Cloud → Google Auth Platform (console.cloud.google.com/auth). Pick or create a project.",
  "Branding: give the app a name (e.g. Signalyst) and your email. Audience: External, then add your Google account as a test user, or publish the app.",
  "APIs: enable Google Analytics Data API, Google Analytics Admin API and Google Search Console API.",
  "Clients → Create client → Desktop app → Create, then Download JSON.",
  "Load that file below. Done: every Google source now shows Connect with Google.",
];

async function Google({ workspaceId, admin }: { workspaceId: string; admin: boolean }) {
  const [client, grant, custom] = await Promise.all([
    googleClient(workspaceId),
    googleGrant(workspaceId),
    getSetting<{ clientId?: string } | null>(db(), workspaceId, "google_client"),
  ]);
  const fromEnv = Boolean(process.env.SIGNALYST_GOOGLE_CLIENT_ID);
  const builtIn = !fromEnv && !custom?.clientId && Boolean(DEFAULT_GOOGLE_CLIENT);
  return (
    <>
      <Section
        title="Google sign-in"
        description="Lets GA4 and Search Console connect with a Google sign-in instead of key files. Set once per Signalyst."
      >
        {fromEnv ? (
          <p className="text-sm text-text-2">Set on the server (SIGNALYST_GOOGLE_CLIENT_ID).</p>
        ) : builtIn && admin ? (
          <div className="flex flex-col gap-4">
            <p className="text-sm text-text-2">
              Using the built-in Signalyst sign-in. Nothing to set up. Hosting Signalyst on your own
              domain? Load your own client below.
            </p>
            <details>
              <summary className="cursor-pointer text-sm text-text-2 hover:text-text">
                Use my own Google client
              </summary>
              <div className="mt-4">
                <GoogleClientForm />
              </div>
            </details>
          </div>
        ) : !admin ? (
          <p className="text-sm text-text-2">Ask an admin to set this up.</p>
        ) : (
          <div className="flex flex-col gap-5">
            {client ? (
              <div className="flex items-center justify-between gap-3 rounded-lg border border-border px-4 py-3">
                <div className="min-w-0">
                  <div className="text-sm font-medium">Sign-in client saved</div>
                  <div className="truncate font-mono text-xs text-text-2">{client.clientId}</div>
                </div>
                <form action={removeGoogleClientAction}>
                  <button type="submit" className="btn btn-ghost btn-sm hover:!text-bad">
                    <Trash2 size={14} /> Remove
                  </button>
                </form>
              </div>
            ) : (
              <ol className="flex flex-col gap-2.5">
                {GOOGLE_STEPS.map((s, i) => (
                  <li key={s} className="flex gap-3 text-sm leading-relaxed text-text-2">
                    <span className="num flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-border text-xs font-medium text-text">
                      {i + 1}
                    </span>
                    <span>{s}</span>
                  </li>
                ))}
              </ol>
            )}
            <GoogleClientForm saved={client?.clientId} />
          </div>
        )}
      </Section>
      <Section
        title="Google account"
        description="The account Signalyst reads GA4 and Search Console as. Read-only."
      >
        {grant ? (
          <div className="flex items-center justify-between gap-3 rounded-lg border border-border px-4 py-3">
            <div className="text-sm">
              Signed in as <span className="font-medium">{grant.email ?? "a Google account"}</span>
            </div>
            {admin && (
              <form action={disconnectGoogleAction}>
                <input type="hidden" name="back" value="/settings?tab=google" />
                <button type="submit" className="btn btn-ghost btn-sm hover:!text-bad">
                  Disconnect
                </button>
              </form>
            )}
          </div>
        ) : (
          <p className="text-sm text-text-2">
            Not connected. Open Sources → Add source → Google Analytics or Search Console and click
            Connect with Google.
          </p>
        )}
      </Section>
    </>
  );
}

async function Projects({ admin, current }: { admin: boolean; current?: string }) {
  const all = await projectsList();
  const rows = await Promise.all(
    all.map(async (p) => ({
      p,
      sources: (await listConnections(db(), p.id)).length,
      rivals: (await listCompetitors(db(), p.id)).length,
    })),
  );
  return (
    <div className="py-7">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-text-2">
          Every project in this workspace. Deleting one removes its connections, numbers,
          competitors, AI results and to-dos. It can't be undone.
        </p>
        <Link href="/setup" className="btn btn-secondary btn-sm">
          <Plus size={14} /> New project
        </Link>
      </div>
      <ul className="card divide-y divide-border">
        {rows.map(({ p, sources, rivals }) => (
          <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4">
            <div className="min-w-0 flex-1">
              <Link href={`/p/${p.id}`} className="font-medium hover:text-brand">
                {p.name}
              </Link>
              {p.id === current && (
                <span className="ml-2 rounded bg-muted px-1.5 text-[11px] text-text-2">
                  open now
                </span>
              )}
              <div className="mt-0.5 text-xs text-text-2">
                {[
                  p.url?.replace(/^https?:\/\//, "").replace(/\/$/, ""),
                  `${sources} ${sources === 1 ? "source" : "sources"}`,
                  `${rivals} ${rivals === 1 ? "competitor" : "competitors"}`,
                  `added ${shortDate(p.createdAt.slice(0, 10))}`,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </div>
            </div>
            {admin && (
              <details className="group">
                <summary className="btn btn-sm cursor-pointer list-none border-bad/30 text-bad hover:bg-bad/5">
                  <Trash2 size={13} /> Delete
                </summary>
                <form
                  action={deleteProjectAction}
                  className="mt-3 flex flex-wrap items-end gap-2 rounded-lg border border-bad/30 p-3"
                >
                  <input type="hidden" name="projectId" value={p.id} />
                  <label className="label min-w-56 flex-1">
                    Type "{p.name}" to delete it for good
                    <input name="confirm" className="input" autoComplete="off" required />
                  </label>
                  <button type="submit" className="btn bg-bad text-white hover:bg-bad/90">
                    Delete {p.name}
                  </button>
                </form>
              </details>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
