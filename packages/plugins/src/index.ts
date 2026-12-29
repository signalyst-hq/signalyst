/**
 * Signalyst's plugin registry. Built-in features register here the same way a
 * private package would, so the app reads its sidebar, settings tabs, extra
 * Opportunities tabs, project pages, API routes, MCP tools and jobs from one place.
 *
 * Kept free of React and server code: render functions return whatever the host
 * renders (React nodes in the web app), typed here as `unknown`.
 */

export type NavGroup =
  "main" | "grow" | "keep" | "watch" | "plan" | "more" | "data" | "bottom" | "hidden";

/** A sidebar entry. `path` is relative to /p/<project>; `icon` is a lucide icon name. */
export interface NavEntry {
  path: string;
  label: string;
  /** One line on what the page gives you (sidebar tooltip). */
  hint?: string;
  icon: string;
  group: NavGroup;
  /** Any of these sources makes the page live; otherwise it is shown dimmed. */
  needs?: string[];
  badge?: "unread";
  /** Pages with numbers get the date-range and platform controls. */
  dataPage?: boolean;
  /** Only on the sample project (no live version yet). */
  sampleOnly?: boolean;
  /** Other paths that light this entry up (e.g. /funnels under Conversion). */
  activeOn?: string[];
  /** Hidden unless isEnabled(feature) says yes. */
  feature?: string;
}

export interface SettingsTab {
  id: string;
  label: string;
  /** "project": settings for the project you're on; "org": workspace-wide. */
  group: "project" | "org";
  feature?: string;
}

export interface Viewer {
  id: string;
  role: string;
  workspaceId: string;
}

export interface ProjectRef {
  id: string;
  workspaceId: string;
  name: string;
  url: string | null;
}

export interface RenderCtx {
  project: ProjectRef;
  user?: Viewer;
  searchParams?: Record<string, string | undefined>;
  /** For project pages: the path after /p/<id>/x/<slug>. */
  rest?: string[];
}

export interface SettingsSection {
  /** A built-in tab id ("project", "general", …) or a plugin's own settingsTabs id. */
  tab: string;
  id: string;
  title: string;
  description: string;
  render: (ctx: { user: Viewer; project?: ProjectRef }) => unknown;
  feature?: string;
}

export interface OpportunityTab {
  id: string;
  label: string;
  icon: string;
  render: (ctx: RenderCtx) => unknown;
  feature?: string;
}

/** A page at /p/<project>/x/<slug>. */
export interface ProjectPage {
  slug: string;
  title: string;
  render: (ctx: RenderCtx) => unknown;
  feature?: string;
}

/** An API route at /api/x/<path>. The handler checks its own auth. */
export interface ApiRoute {
  path: string;
  method: "GET" | "POST" | "PUT" | "DELETE";
  handler: (req: Request, params: { rest: string[] }) => Promise<Response>;
}

/** Same shape as the core MCP tools. */
export interface McpTool {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  readOnly: boolean;
  run: (
    ctx: { workspaceId: string; db: unknown },
    args: Record<string, unknown>,
  ) => Promise<unknown>;
}

/** Background work. Runs only when automatic refresh is on for the project. */
export interface Job {
  id: string;
  run: (project: ProjectRef) => Promise<void>;
}

export interface AuthProvider {
  id: string;
  name: string;
  /** Where the sign-in button sends people. */
  startUrl: string;
}

export type Action = "read" | "write" | "manage" | "billing";

export interface Plugin {
  id: string;
  name?: string;
  nav?: NavEntry[];
  settingsTabs?: SettingsTab[];
  settingsSections?: SettingsSection[];
  opportunityTabs?: OpportunityTab[];
  projectPages?: ProjectPage[];
  apiRoutes?: ApiRoute[];
  mcpTools?: McpTool[];
  jobs?: Job[];
  authProviders?: AuthProvider[];
  /** Return true/false to decide, undefined to leave it to the next plugin or the default. */
  permissions?: (user: Viewer, action: Action, resource: string) => boolean | undefined;
  /** Return true/false to switch a feature on or off for a workspace, undefined to pass. */
  entitlements?: (feature: string, workspaceId: string) => boolean | undefined;
  hooks?: {
    onProjectCreate?: (project: ProjectRef) => Promise<void> | void;
    onSignup?: (user: Viewer) => Promise<void> | void;
  };
}

const g = globalThis as unknown as { __signalystPlugins?: Map<string, Plugin> };
if (!g.__signalystPlugins) g.__signalystPlugins = new Map();
const registry = g.__signalystPlugins;

/** Add a plugin. Registering the same id again replaces it (safe on hot reload). */
export function registerPlugin(p: Plugin): void {
  if (!p.id || !/^[a-z0-9][a-z0-9-]*$/.test(p.id)) throw new Error(`Bad plugin id "${p.id}"`);
  registry.set(p.id, p);
}

export function plugins(): Plugin[] {
  return [...registry.values()];
}

/** For tests. */
export function resetPlugins(): void {
  registry.clear();
}

/**
 * Is a feature on for this workspace? Plugins (plans, enterprise) can switch
 * features off or on; with none deciding, everything is on.
 */
export function isEnabled(feature: string | undefined, workspaceId: string): boolean {
  if (!feature) return true;
  for (const p of plugins()) {
    const v = p.entitlements?.(feature, workspaceId);
    if (v !== undefined) return v;
  }
  return true;
}

/**
 * The one permission check. Plugins decide first; the default is the app's
 * roles today: owners and admins can do everything, members can read and
 * update their own work (statuses, notes) but not manage settings or billing.
 */
export function can(user: Viewer, action: Action, resource = "workspace"): boolean {
  for (const p of plugins()) {
    const v = p.permissions?.(user, action, resource);
    if (v !== undefined) return v;
  }
  if (user.role === "owner" || user.role === "admin") return true;
  return action === "read" || action === "write";
}

const enabled = <T extends { feature?: string }>(xs: T[], ws: string) =>
  xs.filter((x) => isEnabled(x.feature, ws));

export const navEntries = (ws: string) =>
  enabled(
    plugins().flatMap((p) => p.nav ?? []),
    ws,
  );
export const settingsTabs = (ws: string) =>
  enabled(
    plugins().flatMap((p) => p.settingsTabs ?? []),
    ws,
  );
export const settingsSections = (tab: string, ws: string) =>
  enabled(
    plugins()
      .flatMap((p) => p.settingsSections ?? [])
      .filter((s) => s.tab === tab),
    ws,
  );
export const opportunityTabs = (ws: string) =>
  enabled(
    plugins().flatMap((p) => p.opportunityTabs ?? []),
    ws,
  );
export const projectPage = (slug: string, ws: string) =>
  enabled(
    plugins().flatMap((p) => p.projectPages ?? []),
    ws,
  ).find((x) => x.slug === slug);
export const apiRoute = (method: string, path: string) =>
  plugins()
    .flatMap((p) => p.apiRoutes ?? [])
    .find((r) => r.method === method && (r.path === path || path.startsWith(`${r.path}/`)));
export const mcpTools = () => plugins().flatMap((p) => p.mcpTools ?? []);
export const jobs = () => plugins().flatMap((p) => p.jobs ?? []);
export const authProviders = () => plugins().flatMap((p) => p.authProviders ?? []);

export async function runHook<K extends keyof NonNullable<Plugin["hooks"]>>(
  name: K,
  ...args: Parameters<NonNullable<NonNullable<Plugin["hooks"]>[K]>>
): Promise<void> {
  for (const p of plugins()) {
    const fn = p.hooks?.[name] as ((...a: unknown[]) => unknown) | undefined;
    if (fn) await fn(...args);
  }
}
