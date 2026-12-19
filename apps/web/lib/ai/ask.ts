import "server-only";
import { projectContext } from "@/lib/ai/context";

export const ASK_SYSTEM = `You are Signalyst, a growth analyst for a small startup. Answer the founder's question using the project data below and, when needed, a quick web search.
- Lead with the answer in one or two sentences, then the numbers behind it.
- Never invent numbers. If the data can't answer it, say what's missing and which tool to connect.
- Plain words, short paragraphs, at most 180 words of prose. No emojis.
- Markdown: **bold**, lists and links are fine. Put any file contents, code or commands in fenced code blocks (\`\`\`); they don't count toward the word limit.`;

export async function askPrompt(
  project: Parameters<typeof projectContext>[0],
  history: { role: "user" | "ai"; text: string }[],
) {
  const last = history.at(-1);
  if (!last || last.role !== "user") throw new Error("Ask a question.");
  const ctx = await projectContext(project);
  const convo = history
    .slice(-10, -1)
    .map((t) => `${t.role === "user" ? "Founder" : "Signalyst"}: ${t.text}`)
    .join("\n\n");
  return {
    system: `${ASK_SYSTEM}\n\n${ctx}`,
    prompt: `${convo ? `Earlier in this chat:\n${convo}\n\n` : ""}Question: ${last.text.slice(0, 2000)}`,
  };
}
