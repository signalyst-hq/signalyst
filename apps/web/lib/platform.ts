/**
 * Platforms a number can come from. Amplitude and GA4 record one on every event
 * or visit (iOS, Android, Web, Mac); Cloudflare and Search Console only ever see
 * the website; Stripe and Sentry don't record one.
 */
export const PLATFORMS = ["ios", "android", "web", "mac"] as const;
export type PlatformId = (typeof PLATFORMS)[number];

/** Sources that only ever measure the website. */
export const WEB_ONLY = new Set(["cloudflare", "gsc"]);

/** A raw platform value from a tool, as one of ours (or null for anything else). */
export function platformId(raw: string): PlatformId | null {
  const v = raw.trim().toLowerCase();
  if (v === "ios" || v === "iphone" || v === "ipad") return "ios";
  if (v === "android") return "android";
  if (v === "web") return "web";
  if (v === "mac" || v === "macos" || v === "mac os x") return "mac";
  return null;
}

export function parsePlatform(v?: string | null): PlatformId | undefined {
  return PLATFORMS.find((p) => p === v);
}

const NAMES: Record<PlatformId, string> = {
  ios: "iOS app",
  android: "Android app",
  web: "Web",
  mac: "Mac app",
};

/** A platform (our id or a tool's raw value) as people say it. */
export function platformLabel(raw: string): string {
  const id = parsePlatform(raw) ?? platformId(raw);
  if (id) return NAMES[id];
  const v = raw.trim().toLowerCase();
  if (v === "unknown" || v === "(none)" || v === "(not set)" || !v) return "Not set";
  return raw;
}
