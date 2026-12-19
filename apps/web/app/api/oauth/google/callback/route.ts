import { cookies } from "next/headers";
import { type NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { googleClient, saveGoogleGrant } from "@/lib/google";

const OAUTH_COOKIE = "signalyst_google_oauth";

/** Google sends the user back here with a code; swap it for a refresh token. */
export async function GET(req: NextRequest) {
  const user = await requireAdmin();
  const jar = await cookies();
  const pending = JSON.parse(jar.get(OAUTH_COOKIE)?.value ?? "null") as {
    state: string;
    verifier: string;
    project: string;
    source: string;
    redirectUri: string;
  } | null;
  jar.delete({ name: OAUTH_COOKIE, path: "/api/oauth/google" });

  const back = (q: string) =>
    NextResponse.redirect(
      new URL(
        pending?.project
          ? `/p/${pending.project}/connect/${pending.source}?${q}`
          : `/settings?tab=google&${q}`,
        req.url,
      ),
    );

  const sp = req.nextUrl.searchParams;
  if (!pending || sp.get("state") !== pending.state) return back("google=expired");
  if (sp.get("error")) return back(`google=${encodeURIComponent(sp.get("error") ?? "denied")}`);

  const client = await googleClient(user.workspaceId);
  if (!client) return back("google=noclient");

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code: sp.get("code") ?? "",
      code_verifier: pending.verifier,
      redirect_uri: pending.redirectUri,
      client_id: client.clientId,
      client_secret: client.clientSecret,
    }),
  });
  const token = (await res.json()) as {
    access_token?: string;
    refresh_token?: string;
    error_description?: string;
  };
  if (!res.ok || !token.refresh_token || !token.access_token) {
    console.error("[signalyst] google oauth", res.status, token.error_description);
    return back("google=failed");
  }

  let email: string | undefined;
  try {
    const me = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: { authorization: `Bearer ${token.access_token}` },
    });
    email = ((await me.json()) as { email?: string }).email;
  } catch {
    // the email is only a label
  }

  await saveGoogleGrant(user.workspaceId, {
    refreshToken: token.refresh_token,
    clientId: client.clientId,
    clientSecret: client.clientSecret,
    email,
  });
  return back("google=connected");
}
