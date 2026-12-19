import { askPrompt } from "@/lib/ai/ask";
import { streamAi } from "@/lib/ai/engine";
import { currentUser } from "@/lib/auth";
import { demoAnswer, demoMode, demoStream } from "@/lib/demo";
import { ndjson } from "@/lib/ndjson";
import { projectsList } from "@/lib/server";

/** Ask AI, streamed. */
export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return new Response("Sign in", { status: 401 });
  const body = (await req.json().catch(() => null)) as {
    projectId?: string;
    history?: { role: "user" | "ai"; text: string }[];
  } | null;
  const project = (await projectsList()).find((p) => p.id === body?.projectId);
  if (!project || !Array.isArray(body?.history)) return new Response("Not found", { status: 404 });
  const history = body.history
    .filter((t) => (t.role === "user" || t.role === "ai") && typeof t.text === "string")
    .map((t) => ({ role: t.role, text: t.text.slice(0, 4000) }));
  if (demoMode()) {
    const last = [...history].reverse().find((t) => t.role === "user")?.text ?? "";
    return ndjson(demoStream(demoAnswer(last)));
  }
  try {
    const q = await askPrompt(project, history);
    return ndjson(streamAi(user.workspaceId, { ...q, web: true }));
  } catch (err) {
    return new Response(err instanceof Error ? err.message : "Bad request", { status: 400 });
  }
}
