import { describe, expect, it } from "vitest";
import { buildVerificationEmail, verifyLinkFor } from "./email-verification.email";

describe("verifyLinkFor", () => {
  it("points at the app's verify-email page", () => {
    expect(verifyLinkFor("abc", "https://app.docky-app.ch")).toBe("https://app.docky-app.ch/verify-email?token=abc");
  });
});

describe("buildVerificationEmail", () => {
  const link = "https://app.docky-app.ch/verify-email?token=t";

  it("is in the account's language, the link in both versions", () => {
    const fr = buildVerificationEmail("a@b.ch", "FR", link);
    expect(fr.subject).toContain("confirme");
    expect(fr.text).toContain(link);
    expect(fr.html).toContain(`href="${link}"`);
    expect(buildVerificationEmail("a@b.ch", "EN", link).subject).toContain("confirm");
    expect(buildVerificationEmail("a@b.ch", "DE", link).subject).toContain("bestätige");
  });
});
