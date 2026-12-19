import { cachedDetail, detailPrompt, saveDetail } from "@/lib/ai/action-detail";
import { streamAi } from "@/lib/ai/engine";
import { currentUser } from "@/lib/auth";
import { demoMode, demoStream } from "@/lib/demo";
import { ndjson } from "@/lib/ndjson";
import { projectsList } from "@/lib/server";

/** The action window (Explain + Prompt), streamed the first time, then served from cache. */
export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return new Response("Sign in", { status: 401 });
  const b = (await req.json().catch(() => null)) as {
    projectId?: string;
    k?: string;
    title?: string;
    hint?: string;
    fresh?: boolean;
  } | null;
  const project = (await projectsList()).find((p) => p.id === b?.projectId);
  const k = String(b?.k ?? "").slice(0, 120);
  if (!project || !k) return new Response("Not found", { status: 404 });
  if (!b?.fresh || demoMode()) {
    const have = await cachedDetail(project, k);
    if (have) return Response.json({ cached: have });
  }
  if (demoMode())
    return ndjson(
      demoStream(
        "### What\nThis demo has a written explanation for the main actions only.\n### Why\nThe public demo never calls a real AI model.\n### Time\n1 minute\n### Run in\nchat assistant\n### Steps\n1. Self-host Signalyst.\n2. Connect Claude, Gemini or a local model.\n3. Open this action again.\n### Prompt\nSelf-host Signalyst to get a prompt for this action.",
      ),
    );
  const q = await detailPrompt(
    project,
    String(b?.title ?? "").slice(0, 300),
    String(b?.hint ?? "").slice(0, 1500),
  );
  return ndjson(streamAi(user.workspaceId, { ...q, timeoutMs: 180_000 }), (full) =>
    saveDetail(project, k, full),
  );
}
