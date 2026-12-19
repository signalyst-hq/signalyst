import { describe, expect, it } from "vitest";
import { decryptJson, encryptJson, generateKeyBase64, importKey } from "./crypto";

describe("crypto", () => {
  it("round-trips JSON and uses a fresh IV each time", async () => {
    const key = await importKey(generateKeyBase64());
    const a = await encryptJson(key, { apiKey: "rk_test_123" });
    const b = await encryptJson(key, { apiKey: "rk_test_123" });
    expect(a).not.toBe(b);
    expect(await decryptJson(key, a)).toEqual({ apiKey: "rk_test_123" });
  });

  it("fails with the wrong key", async () => {
    const a = await encryptJson(await importKey(generateKeyBase64()), "x");
    await expect(decryptJson(await importKey(generateKeyBase64()), a)).rejects.toThrow();
  });
});
