import { z } from "zod";
import { fetchJson, HttpError } from "../util";

/**
 * Google service-account auth with Web Crypto (Node + Workers, no googleapis).
 * Self-hosters create a service account and give it read access to their GA4
 * property / Search Console site. No OAuth app or Google verification needed.
 */

export const serviceAccountSchema = z
  .string()
  .trim()
  .min(1, "Paste the service account JSON key")
  .transform((raw, ctx) => {
    try {
      const parsed = JSON.parse(raw);
      if (parsed.type !== "service_account" || !parsed.client_email || !parsed.private_key) {
        ctx.addIssue({ code: "custom", message: "That is not a service account JSON key" });
        return z.NEVER;
      }
      return raw;
    } catch {
      ctx.addIssue({ code: "custom", message: "The service account key must be valid JSON" });
      return z.NEVER;
    }
  });

interface ServiceAccount {
  client_email: string;
  private_key: string;
  token_uri?: string;
}

function b64url(data: Uint8Array | string): string {
  const bytes = typeof data === "string" ? new TextEncoder().encode(data) : data;
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function pemToBytes(pem: string): Uint8Array<ArrayBuffer> {
  const body = pem.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  const bin = atob(body);
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

const cache = new Map<string, { token: string; expires: number }>();

export function serviceAccountEmail(json: string): string {
  return (JSON.parse(json) as ServiceAccount).client_email;
}

export async function googleAccessToken(json: string, scope: string): Promise<string> {
  const sa = JSON.parse(json) as ServiceAccount;
  const cacheKey = `${sa.client_email}|${scope}`;
  const hit = cache.get(cacheKey);
  if (hit && hit.expires > Date.now() + 60_000) return hit.token;

  const now = Math.floor(Date.now() / 1000);
  const tokenUri = sa.token_uri ?? "https://oauth2.googleapis.com/token";
  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = b64url(
    JSON.stringify({ iss: sa.client_email, scope, aud: tokenUri, iat: now, exp: now + 3600 }),
  );
  const key = await crypto.subtle.importKey(
    "pkcs8",
    pemToBytes(sa.private_key),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = new Uint8Array(
    await crypto.subtle.sign(
      "RSASSA-PKCS1-v1_5",
      key,
      new TextEncoder().encode(`${header}.${claims}`),
    ),
  );
  const assertion = `${header}.${claims}.${b64url(signature)}`;

  const res = await fetchJson<{ access_token: string; expires_in: number }>(tokenUri, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  });
  cache.set(cacheKey, { token: res.access_token, expires: Date.now() + res.expires_in * 1000 });
  return res.access_token;
}

export const SERVICE_ACCOUNT_STEPS = [
  "In Google Cloud Console, create (or pick) a project and enable the API named below.",
  "IAM & Admin → Service accounts → Create service account (no roles needed).",
  "Open it → Keys → Add key → Create new key → JSON. A .json file downloads.",
];

// ---------- "Connect with Google" (OAuth, acting as the signed-in user) ----------

/** Read-only scopes Signalyst asks for when someone connects with Google. */
export const GOOGLE_SCOPES = [
  "openid",
  "email",
  "https://www.googleapis.com/auth/analytics.readonly",
  "https://www.googleapis.com/auth/webmasters.readonly",
];

export const googleOAuthSchema = z.object({
  refreshToken: z.string().min(1),
  clientId: z.string().min(1),
  clientSecret: z.string().min(1),
  email: z.string().optional(),
});
export type GoogleOAuth = z.infer<typeof googleOAuthSchema>;

/**
 * Google refused the saved sign-in (expired or revoked). Apps whose consent
 * screen is still in "Testing" get refresh tokens that die after 7 days.
 */
export const GOOGLE_SIGNIN_EXPIRED =
  "Google sign-in expired or was revoked. Reconnect Google to start syncing again.";

export const isGoogleSigninExpired = (msg?: string | null) =>
  Boolean(msg && (msg.includes(GOOGLE_SIGNIN_EXPIRED) || /invalid_grant/.test(msg)));

/** A short-lived access token for the signed-in Google user. */
export async function googleUserToken(o: GoogleOAuth): Promise<string> {
  const cacheKey = `oauth|${o.refreshToken.slice(-16)}`;
  const hit = cache.get(cacheKey);
  if (hit && hit.expires > Date.now() + 60_000) return hit.token;
  let res: { access_token: string; expires_in: number };
  try {
    res = await fetchJson("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "refresh_token",
        refresh_token: o.refreshToken,
        client_id: o.clientId,
        client_secret: o.clientSecret,
      }),
    });
  } catch (err) {
    if (err instanceof HttpError && /invalid_grant/.test(err.message))
      throw new Error(GOOGLE_SIGNIN_EXPIRED);
    throw err;
  }
  cache.set(cacheKey, { token: res.access_token, expires: Date.now() + res.expires_in * 1000 });
  return res.access_token;
}

/** Either way of reaching Google: a signed-in user, or a service account key. */
export interface GoogleCredentials {
  oauth?: GoogleOAuth;
  serviceAccount?: string;
}

export function googleToken(c: GoogleCredentials, scope: string): Promise<string> {
  if (c.oauth) return googleUserToken(c.oauth);
  if (c.serviceAccount) return googleAccessToken(c.serviceAccount, scope);
  throw new Error("Connect with Google or add a service account key");
}

/** Who Signalyst reads as, for error messages. */
export function googleIdentity(c: GoogleCredentials): string {
  if (c.oauth) return c.oauth.email ?? "your Google account";
  if (c.serviceAccount) return serviceAccountEmail(c.serviceAccount);
  return "Signalyst";
}

/** Optional key field: an empty form value means "not using a key". */
export const optionalServiceAccount = z.preprocess(
  (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
  serviceAccountSchema.optional(),
);

export const hasGoogleCredentials = (c: GoogleCredentials) => Boolean(c.oauth || c.serviceAccount);
