/**
 * The competitor brief as Markdown, from changes and their Ignore/Watch/Act labels.
 * Pure, so it is free to build and easy to test.
 */
export type Decision = "ignore" | "watch" | "act";
export type Area = "pricing" | "positioning" | "product" | "hiring" | "other";

export const AREAS: Area[] = ["pricing", "positioning", "product", "hiring", "other"];
export const AREA_LABEL: Record<Area, string> = {
  pricing: "Pricing",
  positioning: "Positioning",
  product: "Product",
  hiring: "Hiring",
  other: "Other",
};
export const DECISION_LABEL: Record<Decision, string> = {
  act: "Act this week",
  watch: "Watch",
  ignore: "Ignore",
};

export interface BriefChange {
  id: string;
  competitor: string;
  title: string;
  url: string | null;
}

export interface BriefLabel {
  d: Decision;
  area: Area;
  why: string;
  move?: string;
}

export interface BriefGap {
  competitor: string;
  title: string;
  why: string;
  d: Decision;
  impact?: string;
  effort?: string;
}

export function briefMarkdown(
  project: string,
  changes: BriefChange[],
  labels: Record<string, BriefLabel | undefined>,
  gaps: BriefGap[] = [],
): { content: string; act: number; watch: number; ignored: number; unlabelled: number } {
  const items = changes
    .map((e) => ({ e, l: labels[e.id] }))
    .filter((x): x is { e: BriefChange; l: BriefLabel } => !!x.l && x.l.d !== "ignore");
  const unlabelled = changes.filter((e) => !labels[e.id]).length;
  const ignored = changes.filter((e) => labels[e.id]?.d === "ignore").length;
  const lines: string[] = [`## Competitor brief for ${project}`, ""];
  if (!items.length)
    lines.push(
      changes.length
        ? `${changes.length} changes this week, none worth acting on or watching.`
        : "No competitor changes this week.",
      "",
    );
  for (const d of ["act", "watch"] as const) {
    const of = items.filter((x) => x.l.d === d);
    if (!of.length) continue;
    lines.push(`### ${DECISION_LABEL[d]} (${of.length})`, "");
    for (const a of AREAS) {
      const inArea = of.filter((x) => x.l.area === a);
      if (!inArea.length) continue;
      lines.push(`**${AREA_LABEL[a]}**`, "");
      for (const { e, l } of inArea)
        lines.push(
          `- **${e.competitor}**: ${e.url ? `[${e.title}](${e.url})` : e.title}. ${l.why}${l.move ? ` *Move:* ${l.move}` : ""}`,
        );
      lines.push("");
    }
  }
  const close = gaps.filter((g) => g.d === "act");
  if (close.length) {
    lines.push(`### Close the gap (${close.length})`, "");
    for (const g of close)
      lines.push(
        `- **vs ${g.competitor}**: ${g.title}. ${g.why}${g.impact ? ` *Impact ${g.impact}, effort ${g.effort ?? "?"}.*` : ""}`,
      );
    lines.push("");
  }
  if (ignored) lines.push(`_${ignored} routine change${ignored === 1 ? "" : "s"} ignored._`);
  if (unlabelled)
    lines.push(
      `_${unlabelled} change${unlabelled === 1 ? "" : "s"} not labelled yet: Competitors → Monitoring → Label new changes._`,
    );
  return {
    content: lines.join("\n").trim(),
    act: items.filter((x) => x.l.d === "act").length,
    watch: items.filter((x) => x.l.d === "watch").length,
    ignored,
    unlabelled,
  };
}
