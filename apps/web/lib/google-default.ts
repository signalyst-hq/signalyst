// A Google sign-in client compiled into Signalyst as the default, or null.
// Leave it null in git: set SIGNALYST_GOOGLE_CLIENT_ID and SIGNALYST_GOOGLE_CLIENT_SECRET
// in apps/web/.env.local instead (scripts/google-default.mjs writes them there).
export const DEFAULT_GOOGLE_CLIENT: { clientId: string; clientSecret: string } | null = null;
