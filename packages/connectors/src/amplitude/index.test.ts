import { describe, expect, it } from "vitest";
import { pickActivation, pickSignup } from "./index";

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
