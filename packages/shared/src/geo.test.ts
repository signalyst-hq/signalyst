import { describe, expect, it } from "vitest";
import { aiReferrer, brandsIn, shareOfVoice, urlsIn } from "./geo";

const brands = [
  { name: "MeetInk", domain: "meetinkapp.com" },
  { name: "Otter.ai", domain: "otter.ai" },
  { name: "Granola", domain: "granola.ai" },
];

describe("brandsIn", () => {
  it("finds brands in order, with a rough sentiment", () => {
    const t =
      "The best option is Granola, a great note-taker. Otter is popular but expensive. MeetInk keeps audio on your Mac.";
    const r = brandsIn(t, brands);
    expect(r.map((x) => x.name)).toEqual(["Granola", "Otter.ai", "MeetInk"]);
    expect(r[0]?.sentiment).toBe("positive");
    expect(r[1]?.sentiment).toBe("neutral");
    expect(r[2]?.position).toBe(3);
  });
  it("matches the domain name and ignores partial words", () => {
    expect(brandsIn("Try meetinkapp for this.", brands).map((x) => x.name)).toEqual(["MeetInk"]);
    expect(brandsIn("Granolas are snacks", brands)).toEqual([]);
  });
});

describe("helpers", () => {
  it("share of voice and URLs", () => {
    const a = [brandsIn("Otter and Granola", brands), brandsIn("Granola only", brands)];
    expect(shareOfVoice(a, ["MeetInk", "Otter.ai", "Granola"])).toEqual({
      MeetInk: 0,
      "Otter.ai": 50,
      Granola: 100,
    });
    expect(urlsIn("See https://a.com/x, and (https://b.io).")).toEqual([
      "https://a.com/x",
      "https://b.io",
    ]);
  });
  it("spots AI referrers", () => {
    expect(aiReferrer("chatgpt.com")).toBe("ChatGPT");
    expect(aiReferrer("perplexity.ai / referral")).toBe("Perplexity");
    expect(aiReferrer("google")).toBeNull();
  });
});
