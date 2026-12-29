/** Starts the background scheduler once per server process (Node only). */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { readEnv, isLocalHost } = await import("@signalyst/shared");
  const env = readEnv(process.env);
  if (!isLocalHost(env.HOST) && !env.SIGNALYST_ALLOW_REMOTE) {
    console.warn(
      "[signalyst] There is no login yet. Listening on a non-local address needs SIGNALYST_ALLOW_REMOTE=1.",
    );
  }
  if (process.env.SIGNALYST_DEMO === "1" || process.env.DEMO_MODE === "true") return;
  // Nothing refreshes on its own unless a workspace turns it on in Settings → General.
  const { startAutoRefresh } = await import("./lib/auto-refresh");
  startAutoRefresh();
}
