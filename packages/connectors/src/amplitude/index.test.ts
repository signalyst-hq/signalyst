import { describe, expect, it } from "vitest";
import { pickActivation, pickSignup, zipGroups } from "./index";

describe("amplitude event picking", () => {
  const meetink = [
    { name: "daily_snapshot", totals: 86 },
    { name: "error", totals: 86 },
    { name: "speech_model_downloaded", totals: 81 },
    { name: "meeting_recorded", totals: 25 },
    { name: "transcript_generated", totals: 23 },
    { name: "notes_generated", totals: 19 },
    { name: "ask_used", totals: 17 },
    { name: "onboarding_completed", totals: 6 },
    { name: "calendar_connected", totals: 2 },
  ];

  it("finds the signup event by name", () => {
    expect(pickSignup(meetink.map((e) => e.name))).toBe("onboarding_completed");
    expect(pickSignup(["Sign Up", "Page Viewed"])).toBe("Sign Up");
    expect(pickSignup(["page_viewed"])).toBeUndefined();
  });

  it("picks the busiest action event, skipping noise and the signup", () => {
    expect(pickActivation(meetink, "onboarding_completed")).toBe("meeting_recorded");
  });

  it("prefers an explicit activation event", () => {
    expect(
      pickActivation([
        { name: "project_created", totals: 50 },
        { name: "user_activated", totals: 3 },
      ]),
    ).toBe("user_activated");
  });
});

describe("zipGroups", () => {
  it("reads the users API shape (seriesMeta)", () => {
    const rows = zipGroups({
      data: {
        series: [
          [1, 2],
          [0, 3],
        ],
        seriesMeta: ["iOS", "Android"],
        xValues: ["2026-12-01", "2026-12-02"],
      },
    });
    expect(rows).toEqual([
      { group: "iOS", date: "2026-12-01", value: 1 },
      { group: "iOS", date: "2026-12-02", value: 2 },
      { group: "Android", date: "2026-12-02", value: 3 },
    ]);
  });
  it("reads the segmentation shape (seriesLabels) and names empty groups", () => {
    const rows = zipGroups({
      data: {
        series: [[5], [4]],
        seriesLabels: [
          [0, "Web"],
          [0, "(none)"],
        ],
        xValues: ["2026-12-01T00:00:00"],
      },
    });
    expect(rows).toEqual([
      { group: "Web", date: "2026-12-01", value: 5 },
      { group: "Unknown", date: "2026-12-01", value: 4 },
    ]);
  });
});
