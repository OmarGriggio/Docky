import { describe, expect, it } from "vitest";
import { isSingleEmailAddress, normalizeEmailAddress } from "./email-address";

describe("normalizeEmailAddress", () => {
  it("trims and lowercases one address", () => {
    expect(normalizeEmailAddress("  Anna.Muster@Example.CH ")).toBe("anna.muster@example.ch");
    expect(normalizeEmailAddress("a+tag@sub.example.ch")).toBe("a+tag@sub.example.ch");
  });

  it("refuses a list, a display name or anything that isn't one address", () => {
    for (const value of [
      "v1@x.ch,v2@y.ch", "v1@x.ch; v2@y.ch", "\"Evil\" <c@d.ch>", "a b@x.ch", "a@x.ch\nBcc: b@y.ch",
      "no-at-sign", "a@nodot", "@x.ch", "a@", "", "   ", 5, null, undefined, `${"a".repeat(251)}@x.ch`,
    ]) {
      expect(normalizeEmailAddress(value)).toBeNull();
    }
  });
});

describe("isSingleEmailAddress", () => {
  it("is one recipient, nothing more", () => {
    expect(isSingleEmailAddress("a@x.ch")).toBe(true);
    expect(isSingleEmailAddress("a@x.ch, b@y.ch")).toBe(false);
  });
});
