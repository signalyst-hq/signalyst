/**
 * Reading an AI assistant's answer: which brands it names, in what order, how it
 * talks about them, and which visits came from AI assistants. Pure helpers.
 */

export interface Brand {
  name: string;
  domain?: string;
}

export interface Named {
  name: string;
  /** 1 = named first among the tracked brands. */
  position: number;
  sentiment: "positive" | "neutral" | "negative";
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Words to look for: the name, and the domain without its ending ("meetinkapp"). */
function needles(b: Brand): string[] {
  const out = [b.name.replace(/\.(ai|io|app|com|co)$/i, "")];
  const d = b.domain?.replace(/^www\./, "").split(".")[0];
  if (d && d.length > 3 && d.toLowerCase() !== out[0]?.toLowerCase()) out.push(d);
  return out.filter((x) => x.length >= 3);
}

const POS =
  /\b(best|great|excellent|recommend|top|leading|strong|popular|favorite|ideal|standout|private|affordable)\b/i;
const NEG =
  /\b(expensive|lacks?|limited|missing|no longer|poor|worse|weak|complain|issues?|bugs?|pricey|downside|however|but)\b/i;

function sentimentNear(text: string, at: number): Named["sentiment"] {
  const start = Math.max(text.lastIndexOf(".", at), text.lastIndexOf("\n", at)) + 1;
  const endDot = text.indexOf(".", at);
  const end = endDot === -1 ? text.length : endDot;
  const s = text.slice(start, end);
  const neg = NEG.test(s);
  const pos = POS.test(s);
  return neg && !pos ? "negative" : pos && !neg ? "positive" : "neutral";
}

/** Tracked brands an answer names, ordered by where they first appear. */
export function brandsIn(text: string, brands: Brand[]): Named[] {
  const hits: { name: string; at: number }[] = [];
  for (const b of brands) {
    let at = -1;
    for (const n of needles(b)) {
      const m = new RegExp(`(^|[^a-z0-9])${esc(n)}([^a-z0-9]|$)`, "i").exec(text);
      if (m && (at === -1 || m.index < at)) at = m.index + (m[1]?.length ?? 0);
    }
    if (at >= 0) hits.push({ name: b.name, at });
  }
  return hits
    .sort((a, b) => a.at - b.at)
    .map((h, i) => ({ name: h.name, position: i + 1, sentiment: sentimentNear(text, h.at) }));
}

/** URLs cited in an answer's text (for engines that don't return citations separately). */
export function urlsIn(text: string): string[] {
  return [
    ...new Set(
      (text.match(/https?:\/\/[^\s)<>\]"']+/g) ?? []).map((u) => u.replace(/[.,;:]+$/, "")),
    ),
  ].slice(0, 20);
}

/** Share of voice: how often each brand is named across a set of answers. */
export function shareOfVoice(answers: Named[][], brands: string[]): Record<string, number> {
  const total = answers.length || 1;
  return Object.fromEntries(
    brands.map((b) => [
      b,
      Math.round((answers.filter((a) => a.some((n) => n.name === b)).length / total) * 100),
    ]),
  );
}

export const AI_REFERRERS: { name: string; match: RegExp }[] = [
  { name: "ChatGPT", match: /(chatgpt\.com|chat\.openai\.com|openai)/i },
  { name: "Perplexity", match: /perplexity/i },
  { name: "Gemini", match: /(gemini\.google|bard\.google)/i },
  { name: "Copilot", match: /(copilot\.microsoft|bing\.com\/chat|edgeservices)/i },
  { name: "Claude", match: /claude\.ai/i },
];

/** Which AI assistant a referrer or source belongs to, if any. */
export function aiReferrer(source: string): string | null {
  return AI_REFERRERS.find((r) => r.match.test(source))?.name ?? null;
}
