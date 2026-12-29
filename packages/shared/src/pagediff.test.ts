import { describe, expect, it } from "vitest";
import { diffText, isChurn, pageText } from "./pagediff";

const page = (
  price: string,
  extra = "",
) => `<html><head><title>x</title><script>track()</script></head><body>
<nav>Home Pricing Login</nav>
<div class="cookie-banner">We use cookies. Accept all</div>
<h1>Meeting notes without a bot</h1>
<p>Pro plan: ${price} per month</p>
${extra}
<p>Updated 3 minutes ago</p>
<footer>© 2026 Acme. All rights reserved.</footer></body></html>`;

describe("pageText", () => {
  it("keeps the readable copy and drops scripts, nav, footer and cookie banners", () => {
    const t = pageText(page("$10"));
    expect(t).toContain("Meeting notes without a bot");
    expect(t).toContain("Pro plan: $10 per month");
    expect(t.join(" ")).not.toMatch(/track\(\)|cookies|Login|All rights reserved/);
  });
});

describe("diffText", () => {
  it("reports real copy changes and counts churn as noise", () => {
    const before = pageText(page("$10"));
    const after = pageText(page("$12", "<p>New: Windows app</p>")).map((l) =>
      l === "Updated 3 minutes ago" ? "Updated 1 minute ago" : l,
    );
    const d = diffText(before, after);
    expect(d.added).toEqual(["Pro plan: $12 per month", "New: Windows app"]);
    expect(d.removed).toEqual(["Pro plan: $10 per month"]);
    expect(d.noise).toBe(2);
  });

  it("finds nothing when only churn changed", () => {
    const d = diffText(["Hello world copy", "Dec 3, 2026"], ["Hello world copy", "Dec 4, 2026"]);
    expect(d.added).toEqual([]);
    expect(d.removed).toEqual([]);
    expect(d.noise).toBe(2);
  });

  it("knows churn when it sees it", () => {
    expect(isChurn("2026-12-29")).toBe(true);
    expect(isChurn("5 hours ago")).toBe(true);
    expect(isChurn("Sign in")).toBe(true);
    expect(isChurn("Unlimited meetings on every plan")).toBe(false);
  });
});
