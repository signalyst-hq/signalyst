/**
 * The action window's text format, shared by the server (which saves it) and the
 * browser (which reads it while it streams). Prompt comes last, so it may hold
 * anything, headings included.
 */
export interface ActionDetail {
  what: string;
  why: string;
  steps: string[];
  time: string;
  /** Who should run the prompt: a coding agent (in the repo) or a chat assistant. */
  runIn: "coding agent" | "chat assistant";
  prompt: string;
  at: string;
}

export const SECTIONS = ["What", "Why", "Time", "Run in", "Steps", "Prompt"] as const;

export function parseDetail(text: string): ActionDetail {
  const pi = text.search(/^###\s*Prompt\s*$/im);
  const head = pi >= 0 ? text.slice(0, pi) : text;
  const prompt =
    pi >= 0
      ? text
          .slice(pi)
          .replace(/^###\s*Prompt\s*\n?/i, "")
          .replace(/^```[\w-]*\n?|\n?```\s*$/g, "")
          .trim()
      : "";
  const get = (name: string) => {
    const re = new RegExp(`^###\\s*${name}\\s*$([\\s\\S]*?)(?=^###\\s|$(?![\\s\\S]))`, "im");
    return (re.exec(head)?.[1] ?? "").trim();
  };
  return {
    what: get("What"),
    why: get("Why"),
    time: get("Time").split("\n")[0] ?? "",
    runIn: /coding/i.test(get("Run in")) ? "coding agent" : "chat assistant",
    steps: get("Steps")
      .split("\n")
      .map((l) => l.replace(/^\s*(?:\d+[.)]|[-*•])\s*/, "").trim())
      .filter(Boolean)
      .slice(0, 8),
    prompt,
    at: new Date().toISOString(),
  };
}
