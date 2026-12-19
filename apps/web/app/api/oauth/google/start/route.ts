import { GOOGLE_SCOPES } from "@signalyst/connectors";
import { cookies } from "next/headers";
import { type NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { googleClient } from "@/lib/google";

const OAUTH_COOKIE = "signalyst_google_oauth";

function b64url(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString("base64url");
}

/** Start "Connect with Google": PKCE + state, then off to Google's consent screen. */
export async function GET(req: NextRequest) {
  const user = await requireAdmin();
  const project = req.nextUrl.searchParams.get("project") ?? "";
  const source = req.nextUrl.searchParams.get("source") ?? "ga4";
  const client = await googleClient(user.workspaceId);
  if (!client) return NextResponse.redirect(new URL("/settings?tab=google", req.url));

  const verifier = b64url(crypto.getRandomValues(new Uint8Array(32)));
  const challenge = b64url(
    new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))),
  );
  const state = b64url(crypto.getRandomValues(new Uint8Array(16)));
  const redirectUri = `${req.nextUrl.origin}/api/oauth/google/callback`;

  (await cookies()).set(
    OAUTH_COOKIE,
    JSON.stringify({ state, verifier, project, source, redirectUri }),
    { httpOnly: true, sameSite: "lax", path: "/api/oauth/google", maxAge: 600 },
  );

  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({
    client_id: client.clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: GOOGLE_SCOPES.join(" "),
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    state,
    code_challenge: challenge,
    code_challenge_method: "S256",
  }).toString();
  return NextResponse.redirect(url);
}
