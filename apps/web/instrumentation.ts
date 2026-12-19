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
  const { startScheduler } = await import("@signalyst/jobs/node");
  const { deps } = await import("./lib/server");
  startScheduler(deps);
  const { startMonitor } = await import("./lib/monitor");
  startMonitor();
}
