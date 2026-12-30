"use client";

import type { LucideIcon } from "lucide-react";
import {
  BarChart3,
  Bell,
  Boxes,
  Check,
  ChevronsLeft,
  ChevronsRight,
  ChevronsUpDown,
  DollarSign,
  FileText,
  Filter,
  FlaskConical,
  Globe,
  LayoutDashboard,
  Lightbulb,
  ListChecks,
  LogOut,
  Megaphone,
  Menu,
  Newspaper,
  Plug,
  Plus,
  Puzzle,
  Rocket,
  Server,
  Settings,
  Shield,
  Sparkles,
  Swords,
  Target,
  Users,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { logoutAction } from "@/app/(auth)/actions";
import { openSampleAction } from "@/app/actions";
import { AskPopover } from "@/components/ask";
import { LogoMark } from "@/components/logo";
import { parseRange, RANGES } from "@/lib/range";

export interface ShellProject {
  /** Must-have setup steps left: GA4, Search Console, one competitor. */
  mustLeft?: number;
  id: string;
  name: string;
  /** Website domain: the switcher shows its icon. */
  domain?: string | null;
  demo: boolean;
  sources: string[];
  /** Platforms its data comes from (ios, android, web, mac), for the platform filter. */
  platforms: string[];
  unread: number;
  /** Status dot per section (sample project, or once a section has real data). */
  status?: Partial<Record<string, "good" | "warn" | "bad">>;
}

interface NavItem {
  href?: string;
  hint?: string;
  activeOn?: string[];
  sampleOnly?: boolean;
  group?: NavData["group"];
  path: string;
  label: string;
  icon: LucideIcon;
  /** Any of these sources makes the page live; otherwise it is shown dimmed. */
  needs?: string[];
  badge?: "unread";
  dataPage?: boolean;
}

/** Sidebar entries from the plugin registry (serializable: icons by name). */
export interface NavData {
  path: string;
  href?: string;
  label: string;
  icon: string;
  group: "main" | "grow" | "keep" | "watch" | "plan" | "more" | "data" | "bottom" | "hidden";
  hint?: string;
  activeOn?: string[];
  needs?: string[];
  badge?: "unread";
  dataPage?: boolean;
  sampleOnly?: boolean;
}

const ICONS: Record<string, LucideIcon> = {
  LayoutDashboard,
  ListChecks,
  Sparkles,
  Target,
  Globe,
  Lightbulb,
  Megaphone,
  Users,
  Boxes,
  DollarSign,
  Server,
  Swords,
  Rocket,
  Plug,
  Bell,
  Newspaper,
  Shield,
  FileText,
  Filter,
  BarChart3,
  Puzzle,
};

const toNav = (d: NavData[]): NavItem[] => d.map((n) => ({ ...n, icon: ICONS[n.icon] ?? Puzzle }));

function initial(name: string) {
  return name.trim().charAt(0).toUpperCase() || "?";
}

/** The project's own site icon; its initial only when it has no website. */
function ProjectIcon({ p, size }: { p: ShellProject | null; size: number }) {
  if (p?.domain)
    return (
      <span
        className="flex shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-white"
        style={{ width: size, height: size }}
      >
        {/* biome-ignore lint/performance/noImgElement: tiny proxied icon */}
        <img
          src={`/api/icon?d=${encodeURIComponent(p.domain)}`}
          alt=""
          width={size - 6}
          height={size - 6}
          className="object-contain"
        />
      </span>
    );
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-md bg-brand text-xs font-semibold text-on-brand"
      style={{ width: size, height: size }}
    >
      {p ? initial(p.name) : "?"}
    </span>
  );
}

function useClickOutside(ref: React.RefObject<HTMLDetailsElement | null>) {
  const pathname = usePathname();
  // biome-ignore lint/correctness/useExhaustiveDependencies: close on navigation
  useEffect(() => {
    if (ref.current) ref.current.open = false;
  }, [pathname, ref]);
  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) ref.current.open = false;
    };
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, [ref]);
}

function ProjectSwitcher({
  projects,
  current,
  collapsed,
}: {
  projects: ShellProject[];
  current: ShellProject | null;
  collapsed: boolean;
}) {
  const ref = useRef<HTMLDetailsElement>(null);
  useClickOutside(ref);
  const hasSample = projects.some((p) => p.demo);
  return (
    <details ref={ref} className="relative">
      <summary
        className={`flex cursor-pointer items-center gap-2 rounded-lg border border-border bg-surface text-sm shadow-[var(--shadow-sm)] hover:bg-muted ${
          collapsed ? "justify-center p-1" : "px-2 py-1.5"
        }`}
        title={current?.name}
      >
        <ProjectIcon p={current} size={28} />
        {!collapsed && (
          <>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium leading-tight">
                {current?.name ?? "No project"}
              </span>
              {current?.demo && (
                <span className="block text-xs leading-tight text-text-2">Sample data</span>
              )}
            </span>
            <ChevronsUpDown size={14} className="shrink-0 text-text-2" />
          </>
        )}
      </summary>
      <div className="card absolute top-full left-0 z-40 mt-1 w-64 p-1">
        <div className="px-2 pt-1.5 pb-1 text-xs font-medium text-text-2">Projects</div>
        {projects.map((p) => (
          <Link key={p.id} href={`/p/${p.id}/opportunities`} className="nav-link">
            <ProjectIcon p={p} size={24} />
            <span className="min-w-0 flex-1 truncate text-text">{p.name}</span>
            {p.id === current?.id && <Check size={14} />}
          </Link>
        ))}
        <div className="my-1 border-t border-border" />
        <Link href="/setup" className="nav-link">
          <Plus size={15} /> New project
        </Link>
        <Link href="/settings?tab=projects" className="nav-link">
          <Settings size={15} /> Manage projects
        </Link>
        {!hasSample && (
          <form action={openSampleAction}>
            <button type="submit" className="nav-link w-full">
              <FlaskConical size={15} /> Open sample project
            </button>
          </form>
        )}
      </div>
    </details>
  );
}

function NavLink({
  item,
  base,
  active,
  collapsed,
  dim,
  unread,
  status,
  connected,
  mustLeft,
}: {
  connected?: number;
  mustLeft?: number;
  item: NavItem;
  base: string;
  active: boolean;
  collapsed: boolean;
  dim: boolean;
  unread: number;
  status?: "good" | "warn" | "bad";
}) {
  const Icon = item.icon;
  return (
    <Link
      // Always the page itself, even with nothing connected: the page explains why it's empty.
      href={item.href ?? `${base}${item.path}`}
      className={`nav-link relative ${collapsed ? "justify-center" : ""}`}
      aria-current={active ? "page" : undefined}
      title={`${item.label}${item.hint ? `: ${item.hint}` : ""}${dim ? " (no data yet: open to see why)" : ""}`}
    >
      <Icon size={17} strokeWidth={1.75} className="shrink-0" />
      {!collapsed && <span className="flex-1 truncate">{item.label}</span>}
      {/* Long names keep the reason in the tooltip instead of a tag. */}
      {!collapsed && dim && !active && item.label.length <= 14 && (
        <span className="shrink-0 rounded border border-border px-1 text-[10px] text-text-2">
          No data
        </span>
      )}
      {collapsed && item.path === "/sources" && (mustLeft ?? 0) > 0 && (
        <span className="absolute top-1 right-1 h-2 w-2 rounded-full bg-warn" />
      )}
      {!collapsed && item.path === "/sources" && connected !== undefined && (
        <span
          className={`shrink-0 text-xs ${(mustLeft ?? 0) > 0 ? "rounded bg-warn/15 px-1.5 text-warn" : "text-text-2"}`}
        >
          {(mustLeft ?? 0) > 0 ? `${mustLeft} to set up` : `${connected} connected`}
        </span>
      )}
      {status && (
        <span
          title={{ good: "Going well", warn: "Needs a look", bad: "Needs you now" }[status]}
          className={`h-2 w-2 shrink-0 rounded-full ${collapsed ? "absolute top-1.5 right-1.5" : ""} ${
            { good: "bg-good", warn: "bg-warn", bad: "bg-bad" }[status]
          }`}
        />
      )}
      {item.badge === "unread" && unread > 0 && (
        <span
          className={
            collapsed
              ? "absolute top-1 right-1 h-2 w-2 rounded-full bg-brand"
              : "num rounded-full bg-brand px-1.5 text-xs font-medium text-on-brand"
          }
        >
          {collapsed ? "" : unread}
        </span>
      )}
    </Link>
  );
}

function Sidebar({
  nav,
  projects,
  current,
  collapsed,
  onToggle,
  mobileOpen,
  onCloseMobile,
}: {
  nav: NavItem[];
  projects: ShellProject[];
  current: ShellProject | null;
  collapsed: boolean;
  onToggle: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}) {
  const pathname = usePathname();
  const base = current ? `/p/${current.id}` : "";
  const sources = new Set(current?.sources ?? []);
  const isActive = (item: NavItem) =>
    item.href
      ? false
      : item.path === ""
        ? pathname === base
        : pathname.startsWith(base + item.path) ||
          Boolean(item.activeOn?.some((x) => pathname.startsWith(base + x)));
  const group = (title: string | null, items: NavItem[]) => (
    <div className="flex flex-col gap-0.5">
      {title === "" && <div className="mx-2 my-2 border-t border-border" />}
      {title &&
        (collapsed ? (
          <div className="mx-2 my-2 border-t border-border" />
        ) : (
          <div className="px-2 pt-4 pb-1 text-xs font-medium text-text-2">{title}</div>
        ))}
      {items
        // Ads and Impact have no live version yet: shown on the sample project only.
        .filter((item) => current?.demo || !item.sampleOnly)
        .map((item) => (
          <NavLink
            key={item.path}
            item={item}
            base={base}
            active={isActive(item)}
            collapsed={collapsed}
            dim={Boolean(!current?.demo && item.needs && !item.needs.some((s) => sources.has(s)))}
            unread={current?.unread ?? 0}
            status={current?.status?.[item.path.slice(1)]}
            connected={current?.demo ? undefined : current?.sources.length}
            mustLeft={current?.mustLeft}
          />
        ))}
    </div>
  );

  return (
    <>
      {mobileOpen && (
        <button
          type="button"
          aria-label="Close menu"
          className="fixed inset-0 z-40 bg-black/30 md:hidden"
          onClick={onCloseMobile}
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex flex-col border-r border-border bg-surface px-3 py-3 transition-[width,transform] duration-200 md:sticky md:top-0 md:z-auto md:h-screen md:translate-x-0 md:bg-surface/70 ${
          collapsed ? "md:w-[64px]" : "md:w-[248px]"
        } w-[264px] ${mobileOpen ? "translate-x-0" : "-translate-x-full"}`}
      >
        <div className={`mb-4 flex h-8 items-center ${collapsed ? "justify-center" : "px-2"}`}>
          <Link href={base || "/app"} className="flex items-center gap-2">
            <LogoMark />
            {!collapsed && (
              <span className="text-base font-semibold tracking-tight">Signalyst</span>
            )}
          </Link>
        </div>

        {current && <ProjectSwitcher projects={projects} current={current} collapsed={collapsed} />}

        <nav className="mt-3 flex min-h-0 flex-1 flex-col overflow-y-auto">
          {current ? (
            (() => {
              // Sources stays near the top until the must-haves are connected.
              const main = inGroup(nav, "main");
              const sources = inGroup(nav, "data");
              const setup = !current?.demo && (current?.mustLeft ?? 0) > 0;
              const top = setup ? [...main.slice(0, 1), ...sources, ...main.slice(1)] : main;
              return (
                <>
                  {group(null, top)}
                  {inGroup(nav, "watch").length > 0 && group("Competition", inGroup(nav, "watch"))}
                  {inGroup(nav, "grow").length > 0 && group("Grow", inGroup(nav, "grow"))}
                  {inGroup(nav, "keep").length > 0 && group("Product", inGroup(nav, "keep"))}
                  {inGroup(nav, "plan").length > 0 && group("Plan", inGroup(nav, "plan"))}
                  {inGroup(nav, "more").length > 0 && group("More", inGroup(nav, "more"))}
                  <div className="mt-auto pt-2">
                    {group("", [...(setup ? [] : sources), ...inGroup(nav, "bottom")])}
                  </div>
                </>
              );
            })()
          ) : (
            <p className="px-2 text-sm text-text-2">
              {collapsed ? "" : "Create a project to start."}
            </p>
          )}
        </nav>

        <div className="mt-3 flex flex-col gap-0.5 border-t border-border pt-3">
          <Link
            href={current ? `/settings?project=${current.id}` : "/settings"}
            className={`nav-link ${collapsed ? "justify-center" : ""}`}
            aria-current={pathname.startsWith("/settings") ? "page" : undefined}
            title={collapsed ? "Settings" : undefined}
          >
            <Settings size={17} strokeWidth={1.75} />
            {!collapsed && "Settings"}
          </Link>
          <button
            type="button"
            onClick={onToggle}
            className={`nav-link hidden text-text-2 md:flex ${collapsed ? "justify-center" : ""}`}
            title={collapsed ? "Expand sidebar (shortcut: [ )" : "Collapse sidebar (shortcut: [ )"}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? (
              <ChevronsRight size={17} strokeWidth={1.75} className="shrink-0" />
            ) : (
              <ChevronsLeft size={17} strokeWidth={1.75} className="shrink-0" />
            )}
            {!collapsed && <span className="flex-1 text-left">Collapse</span>}
          </button>
        </div>
      </aside>
    </>
  );
}

const PLATFORM_NAMES: Record<string, string> = {
  ios: "iOS app",
  android: "Android app",
  web: "Web",
  mac: "Mac app",
};

/** All / iOS / Android / Web / Mac. Kept in the URL and a cookie so it follows you. */
function PlatformControl({ platforms }: { platforms: string[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const saved =
    typeof document === "undefined"
      ? null
      : /(?:^|; )signalyst_platform=([^;]+)/.exec(document.cookie)?.[1];
  const value = params.get("platform") ?? (saved && saved !== "all" ? saved : "all");
  const set = (v: string) => {
    // biome-ignore lint/suspicious/noDocumentCookie: one small non-secret preference
    document.cookie = `signalyst_platform=${v}; path=/; max-age=31536000; samesite=lax`;
    const next = new URLSearchParams(params.toString());
    if (v === "all") next.delete("platform");
    else next.set("platform", v);
    const qs = next.toString();
    router.replace(`${pathname}${qs ? `?${qs}` : ""}`, { scroll: false });
    router.refresh();
  };
  return (
    <select
      aria-label="Platform"
      title="Show numbers for one platform"
      className="input h-8 w-auto text-xs"
      value={platforms.includes(value) ? value : "all"}
      onChange={(e) => set(e.target.value)}
    >
      <option value="all">All platforms</option>
      {platforms.map((p) => (
        <option key={p} value={p}>
          {PLATFORM_NAMES[p] ?? p}
        </option>
      ))}
    </select>
  );
}

function DateControls() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const range = parseRange(params.get("range"));
  const set = (key: string, value: string) => {
    const next = new URLSearchParams(params.toString());
    next.set(key, value);
    router.replace(`${pathname}?${next.toString()}`, { scroll: false });
  };
  return (
    <div className="flex items-center gap-2">
      <div className="hidden rounded-lg border border-border bg-muted p-0.5 sm:inline-flex">
        {RANGES.map((r) => (
          <button
            key={r.id}
            type="button"
            title={r.label}
            onClick={() => set("range", r.id)}
            className={`num rounded-md px-2.5 py-1 text-xs font-medium ${
              r.id === range.id ? "bg-surface text-text shadow-sm" : "text-text-2 hover:text-text"
            }`}
          >
            {r.short}
          </button>
        ))}
      </div>
      <select
        aria-label="Date range"
        className="input h-8 w-auto text-xs sm:hidden"
        value={range.id}
        onChange={(e) => set("range", e.target.value)}
      >
        {RANGES.map((r) => (
          <option key={r.id} value={r.id}>
            {r.label}
          </option>
        ))}
      </select>
    </div>
  );
}

function UserMenu({
  user,
  projectId,
}: {
  user: { name: string; email: string; role: string };
  projectId?: string;
}) {
  const ref = useRef<HTMLDetailsElement>(null);
  useClickOutside(ref);
  return (
    <details ref={ref} className="relative">
      <summary
        className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-muted text-xs font-semibold hover:ring-2 hover:ring-border"
        title={user.name}
      >
        {user.name
          .split(" ")
          .map((s) => s[0])
          .slice(0, 2)
          .join("")
          .toUpperCase()}
      </summary>
      <div className="card absolute top-full right-0 z-40 mt-2 w-60 p-1">
        <div className="px-2.5 py-2">
          <div className="truncate text-sm font-medium">{user.name}</div>
          <div className="truncate text-xs text-text-2">{user.email}</div>
          <div className="mt-1 text-xs capitalize text-text-2">{user.role}</div>
        </div>
        <div className="my-1 border-t border-border" />
        <Link
          href={projectId ? `/settings?project=${projectId}` : "/settings"}
          className="nav-link"
        >
          <Settings size={15} /> Settings
        </Link>
        <form action={logoutAction}>
          <button type="submit" className="nav-link w-full">
            <LogOut size={15} /> Log out
          </button>
        </form>
      </div>
    </details>
  );
}

const inGroup = (nav: NavItem[], g: NavData["group"]) => nav.filter((n) => n.group === g);

function pageLabel(pathname: string, base: string, all: NavItem[]) {
  if (pathname.startsWith("/settings")) return "Settings";
  if (pathname.startsWith("/setup/ai")) return "Connect AI";
  if (pathname.startsWith("/setup")) return "New project";
  if (pathname.includes("/connect")) return "Connect source";
  if (pathname.includes("/sources/add")) return "Add source";
  const item = all.find((i) =>
    i.path === "" ? pathname === base : pathname.startsWith(base + i.path),
  );
  return item?.label ?? "";
}

export function AppShell({
  user,
  projects,
  lastProjectId,
  initialCollapsed,
  nav,
  children,
}: {
  nav: NavData[];
  user: { name: string; email: string; role: string };
  projects: ShellProject[];
  lastProjectId?: string;
  initialCollapsed: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const navItems = toNav(nav);
  const fromPath = /^\/p\/([^/]+)/.exec(pathname)?.[1];
  // The layout doesn't re-render on client navigation, so lastProjectId goes stale:
  // remember the last project page opened here instead.
  const [lastSeen, setLastSeen] = useState(lastProjectId);
  useEffect(() => {
    if (!fromPath) return;
    setLastSeen(fromPath);
    // In-app navigation often never reaches the server, so the page records the
    // project it shows; Settings and /app read this when no project is in the URL.
    // biome-ignore lint/suspicious/noDocumentCookie: one small non-secret value
    document.cookie = `signalyst_open_project=${fromPath}; path=/; max-age=31536000; samesite=lax`;
  }, [fromPath]);
  const fromQuery = pathname.startsWith("/settings") ? searchParams.get("project") : null;
  const current =
    projects.find((p) => p.id === fromPath) ??
    projects.find((p) => p.id === fromQuery) ??
    projects.find((p) => p.id === lastSeen) ??
    projects[0] ??
    null;
  const base = current ? `/p/${current.id}` : "";
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [askOpen, setAskOpen] = useState(false);

  const toggle = useCallback(() => {
    setCollapsed((c) => {
      document.cookie = `signalyst_sidebar=${c ? "open" : "collapsed"}; path=/; max-age=31536000; samesite=lax`;
      return !c;
    });
  }, []);

  // biome-ignore lint/correctness/useExhaustiveDependencies: close on navigation
  useEffect(() => {
    setMobileOpen(false);
    setAskOpen(false);
  }, [pathname]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest("input, textarea, select, [contenteditable]")) return;
      if (e.key === "[" && !e.metaKey && !e.ctrlKey) toggle();
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "j") {
        e.preventDefault();
        setAskOpen((o) => !o);
      }
      if (e.key === "Escape") setAskOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggle]);

  const label = pageLabel(pathname, base, navItems);
  const item = navItems.find((i) =>
    i.path === "" ? pathname === base : pathname.startsWith(base + i.path),
  );
  const tabParam = searchParams.get("tab");
  const NO_DATES = ["visibility", "ai", "scan", "insights", "log"];
  const showDates = Boolean(
    current && item?.dataPage && !(tabParam && NO_DATES.includes(tabParam)),
  );
  // Only where numbers can be split by platform (not GTM, Opportunities, Competitors).
  const showPlatform = Boolean(
    current?.platforms.length &&
      (item?.dataPage || item?.path === "/features") &&
      !(
        tabParam &&
        ["visibility", "scan", "mentions", "actions", "insights", "log"].includes(tabParam)
      ),
  );

  return (
    <div className="flex min-h-screen">
      <Sidebar
        nav={navItems}
        projects={projects}
        current={current}
        collapsed={collapsed}
        onToggle={toggle}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-border bg-bg/85 px-4 backdrop-blur lg:px-6">
          <button
            type="button"
            className="btn btn-ghost btn-sm px-1.5 md:hidden"
            onClick={() => setMobileOpen(true)}
            aria-label="Open menu"
          >
            <Menu size={18} />
          </button>
          <nav className="flex min-w-0 items-center gap-2 text-sm" aria-label="Breadcrumb">
            {current && (
              <Link href={base} className="hidden truncate text-text-2 hover:text-text sm:block">
                {current.name}
              </Link>
            )}
            {current && label && <span className="hidden text-text-2 sm:block">/</span>}
            <span className="truncate font-medium">{label}</span>
          </nav>
          <div className="ml-auto flex items-center gap-2">
            {showPlatform && current && <PlatformControl platforms={current.platforms} />}
            {showDates && <DateControls />}
            {current && !pathname.startsWith(`${base}/ask`) && (
              <div className="relative">
                <button
                  type="button"
                  className={`flex h-8 w-8 items-center justify-center rounded-lg border text-brand ${
                    askOpen
                      ? "border-brand bg-brand-soft"
                      : "border-border bg-surface hover:bg-brand-soft"
                  }`}
                  onClick={() => setAskOpen((o) => !o)}
                  aria-label="Ask AI about this page"
                  aria-expanded={askOpen}
                  title="Ask AI about this page (⌘J)"
                >
                  <Sparkles size={16} />
                </button>
                {askOpen && (
                  <AskPopover
                    projectId={current.id}
                    page={label}
                    onClose={() => setAskOpen(false)}
                  />
                )}
              </div>
            )}
            {current && (
              <Link
                href={`${base}/alerts`}
                className="btn btn-ghost btn-sm relative px-1.5"
                aria-label="Alerts"
              >
                <Bell size={17} />
                {current.unread > 0 && (
                  <span className="absolute top-1 right-1 h-2 w-2 rounded-full bg-bad ring-2 ring-bg" />
                )}
              </Link>
            )}
            <UserMenu user={user} projectId={current?.id} />
          </div>
        </header>
        <main className="min-w-0 flex-1">
          <div className="mx-auto max-w-7xl px-4 py-6 lg:px-8 lg:py-8">{children}</div>
        </main>
      </div>
    </div>
  );
}
