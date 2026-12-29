import { describe, expect, it } from "vitest";
import { briefMarkdown } from "./brief";

const changes = [
  { id: "1", competitor: "Otter", title: "Cut Pro price to $8", url: "https://otter.ai/pricing" },
  { id: "2", competitor: "Granola", title: "New careers page", url: null },
  { id: "3", competitor: "Granola", title: "Hiring 5 sales reps", url: null },
  { id: "4", competitor: "Fathom", title: "Blog post", url: null },
];

describe("briefMarkdown", () => {
  it("lists only Act and Watch, grouped by area, and counts the rest", () => {
    const b = briefMarkdown("MeetInk", changes, {
      "1": { d: "act", area: "pricing", why: "Undercuts us.", move: "Lead with one-time price." },
      "2": { d: "ignore", area: "other", why: "Routine." },
      "3": { d: "watch", area: "hiring", why: "Moving upmarket." },
    });
    expect(b.act).toBe(1);
    expect(b.watch).toBe(1);
    expect(b.ignored).toBe(1);
    expect(b.unlabelled).toBe(1);
    expect(b.content).toContain("### Act this week (1)");
    expect(b.content).toContain("**Pricing**");
    expect(b.content).toContain(
      "[Cut Pro price to $8](https://otter.ai/pricing). Undercuts us. *Move:* Lead with one-time price.",
    );
    expect(b.content).toContain("### Watch (1)");
    expect(b.content).not.toContain("New careers page");
    expect(b.content.indexOf("Act this week")).toBeLessThan(b.content.indexOf("Watch ("));
  });

  it("says so when nothing matters", () => {
    expect(briefMarkdown("X", [], {}).content).toContain("No competitor changes this week.");
    expect(
      briefMarkdown("X", changes.slice(1, 2), { "2": { d: "ignore", area: "other", why: "" } })
        .content,
    ).toContain("1 changes this week, none worth acting on");
  });

  it("adds Act gap steps under Close the gap", () => {
    const b = briefMarkdown("X", [], {}, [
      {
        competitor: "Otter",
        title: "Publish an Otter alternative page",
        why: "They rank, we don't.",
        d: "act",
        impact: "high",
        effort: "low",
      },
      { competitor: "Otter", title: "Watch their API", why: "", d: "watch" },
    ]);
    expect(b.content).toContain("### Close the gap (1)");
    expect(b.content).toContain("**vs Otter**: Publish an Otter alternative page.");
    expect(b.content).not.toContain("Watch their API");
  });
});
