import { type NextRequest, NextResponse } from "next/server";

const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;
const SESSION_COOKIE = "signalyst_session";
const PROJECT_COOKIE = "signalyst_project";

/** Pages anyone can open. Everything else needs a session cookie. */
const PUBLIC = [
  /^\/$/,
  /^\/login$/,
  /^\/signup$/,
  /^\/forgot-password$/,
  /^\/reset-password$/,
  /^\/invite\/[^/]+$/,
  // Token-authenticated (Bearer), checked in the route itself.
  /^\/api\/mcp$/,
  // The free competitor report and its share links.
  /^\/report$/,
  /^\/r\/[A-Za-z0-9_-]+$/,
  // Read-only dashboard links.
  /^\/s\/[A-Za-z0-9_-]+$/,
  // Plugin routes that are public by design (read-only share links).
  /^\/api\/x\/public\//,
];

const DEMO = process.env.SIGNALYST_DEMO === "1" || process.env.DEMO_MODE === "true";
/** The only non-GET requests the demo answers: canned AI text, nothing saved. */
const DEMO_POST = /^\/api\/ai\/(ask|action)$/;

export function proxy(req: NextRequest) {
  // Until the app is served over HTTPS, only answer requests addressed to this
  // machine. Blocks DNS-rebinding tricks that point a domain at 127.0.0.1.
  if (process.env.SIGNALYST_ALLOW_REMOTE !== "1") {
    const host = req.headers.get("host") ?? "";
    if (!LOCAL.test(host)) {
      return new NextResponse("Signalyst only answers on localhost.", { status: 403 });
    }
  }

  const { pathname, search } = req.nextUrl;

  if (DEMO) {
    const read = req.method === "GET" || req.method === "HEAD";
    if ((!read && !DEMO_POST.test(pathname)) || pathname.startsWith("/api/oauth"))
      return new NextResponse(
        "This is a read-only demo. Self-host Signalyst to use your own data.",
        {
          status: 403,
        },
      );
    if (/^\/(login|signup|forgot-password|reset-password|invite\/.*)$/.test(pathname))
      return NextResponse.redirect(new URL("/", req.url));
    return NextResponse.next();
  }

  const signedIn = Boolean(req.cookies.get(SESSION_COOKIE)?.value);

  if (!signedIn && !PUBLIC.some((re) => re.test(pathname))) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.search = `?next=${encodeURIComponent(pathname + search)}`;
    return NextResponse.redirect(url);
  }

  const res = NextResponse.next();
  // Remember the last project opened, so /app lands back on it.
  // Background prefetches of sidebar links are not visits: ignore them.
  const prefetch =
    req.headers.has("next-router-prefetch") ||
    req.headers.get("purpose") === "prefetch" ||
    (req.headers.get("sec-purpose") ?? "").includes("prefetch");
  const project = /^\/p\/([0-9a-f-]{36})(\/|$)/.exec(pathname)?.[1];
  if (project && !prefetch && req.cookies.get(PROJECT_COOKIE)?.value !== project) {
    res.cookies.set(PROJECT_COOKIE, project, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
    });
  }
  return res;
}

export const config = {
  matcher: "/((?!_next/static|_next/image|favicon.ico|icon.svg|demo/).*)",
};
