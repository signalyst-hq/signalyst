import "server-only";
import { type GoogleOAuth, googleUserToken } from "@signalyst/connectors";
import { getSetting, listWorkspaceConnections, setSetting, updateConnection } from "@signalyst/db";
import { decryptJson, encryptJson } from "@signalyst/shared";
import { DEFAULT_GOOGLE_CLIENT } from "./google-default";
import { db, key } from "./server";

/** The OAuth client Signalyst signs in with (one per install). */
export interface GoogleClient {
  clientId: string;
  clientSecret: string;
}

/** The Google account a workspace connected, reused by GA4 and Search Console. */
export type GoogleGrant = GoogleOAuth & { email?: string };

const CLIENT_KEY = "google_client";
const GRANT_KEY = "google_grant";

/** Env vars win, then a client saved in Settings, then the built-in Signalyst client. */
export async function googleClient(workspaceId: string): Promise<GoogleClient | null> {
  const id = process.env.SIGNALYST_GOOGLE_CLIENT_ID;
  const secret = process.env.SIGNALYST_GOOGLE_CLIENT_SECRET;
  if (id && secret) return { clientId: id, clientSecret: secret };
  const saved = await getSetting<{ data: string } | null>(db(), workspaceId, CLIENT_KEY);
  if (saved?.data) return decryptJson<GoogleClient>(await key(), saved.data);
  return DEFAULT_GOOGLE_CLIENT;
}

export async function saveGoogleClient(workspaceId: string, client: GoogleClient | null) {
  await setSetting(
    db(),
    workspaceId,
    CLIENT_KEY,
    client ? { data: await encryptJson(await key(), client), clientId: client.clientId } : null,
  );
}

/** Parse a client JSON from Google Cloud ({"installed": …} or {"web": …}). */
export function parseClientJson(raw: string): GoogleClient | null {
  try {
    const j = JSON.parse(raw);
    const c = j.installed ?? j.web ?? j;
    if (typeof c.client_id === "string" && typeof c.client_secret === "string")
      return { clientId: c.client_id, clientSecret: c.client_secret };
  } catch {
    // not JSON
  }
  return null;
}

export async function googleGrant(workspaceId: string): Promise<GoogleGrant | null> {
  const saved = await getSetting<{ data: string } | null>(db(), workspaceId, GRANT_KEY);
  return saved ? decryptJson<GoogleGrant>(await key(), saved.data) : null;
}

export async function saveGoogleGrant(workspaceId: string, grant: GoogleGrant | null) {
  await setSetting(
    db(),
    workspaceId,
    GRANT_KEY,
    grant ? { data: await encryptJson(await key(), grant), email: grant.email ?? null } : null,
  );
}

/**
 * Every GA4 / Search Console connection keeps its own copy of the sign-in.
 * After a reconnect, hand the new one to each connection that used the same
 * Google account, so one click repairs them all. Returns the ids it updated.
 */
export async function relinkGoogleConnections(
  workspaceId: string,
  grant: GoogleGrant,
): Promise<string[]> {
  const rows = await listWorkspaceConnections(db(), workspaceId, ["ga4", "gsc"]);
  const k = await key();
  const updated: string[] = [];
  for (const c of rows) {
    const creds = await decryptJson<{ oauth?: GoogleGrant } & Record<string, unknown>>(
      k,
      c.credentials,
    ).catch(() => null);
    const old = creds?.oauth;
    if (!creds || !old) continue; // service-account connections never expire
    if (old.email && grant.email && old.email !== grant.email) continue;
    creds.oauth = {
      refreshToken: grant.refreshToken,
      clientId: grant.clientId,
      clientSecret: grant.clientSecret,
      email: grant.email ?? old.email,
    };
    await updateConnection(db(), c.id, {
      credentials: await encryptJson(k, creds),
      status: "active",
      lastError: null,
    });
    updated.push(c.id);
  }
  return updated;
}

async function getJson<T>(url: string, token: string): Promise<T> {
  const res = await fetch(url, { headers: { authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error(`Google said ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return (await res.json()) as T;
}

export interface Choice {
  value: string;
  label: string;
  sub?: string;
}

/** GA4 properties the signed-in user can read. */
export async function listGa4Properties(grant: GoogleGrant): Promise<Choice[]> {
  const token = await googleUserToken(grant);
  const out: Choice[] = [];
  let page = "";
  do {
    const res = await getJson<{
      accountSummaries?: {
        displayName: string;
        propertySummaries?: { property: string; displayName: string }[];
      }[];
      nextPageToken?: string;
    }>(
      `https://analyticsadmin.googleapis.com/v1beta/accountSummaries?pageSize=200${page ? `&pageToken=${page}` : ""}`,
      token,
    );
    for (const a of res.accountSummaries ?? []) {
      for (const p of a.propertySummaries ?? []) {
        const id = p.property.replace("properties/", "");
        out.push({ value: id, label: p.displayName, sub: `${a.displayName} · ${id}` });
      }
    }
    page = res.nextPageToken ?? "";
  } while (page);
  return out;
}

/** Search Console sites the signed-in user can read. */
export async function listGscSites(grant: GoogleGrant): Promise<Choice[]> {
  const token = await googleUserToken(grant);
  const res = await getJson<{ siteEntry?: { siteUrl: string; permissionLevel: string }[] }>(
    "https://www.googleapis.com/webmasters/v3/sites",
    token,
  );
  return (res.siteEntry ?? [])
    .filter((s) => s.permissionLevel !== "siteUnverifiedUser")
    .map((s) => ({
      value: s.siteUrl,
      label: s.siteUrl.replace(/^sc-domain:/, ""),
      sub: s.siteUrl.startsWith("sc-domain:") ? "Domain property" : "URL-prefix property",
    }));
}
