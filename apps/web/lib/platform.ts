/** Amplitude's platform values (iOS, Android, Web…) as people say them. */
export function platformLabel(raw: string): string {
  const v = raw.trim().toLowerCase();
  if (v === "ios") return "iOS app";
  if (v === "android") return "Android app";
  if (v === "web") return "Web";
  if (v === "mac" || v === "macos" || v === "mac os x") return "Mac app";
  if (v === "unknown" || v === "(none)" || !v) return "Not set";
  return raw;
}
