import { describe, expect, it } from "vitest";
import { buildPasswordResetEmail, resetLinkFor } from "./password-reset.email";

describe("resetLinkFor", () => {
  it("points at the app's reset page, the token encoded", () => {
    expect(resetLinkFor("abc-_9", "https://app.docky-app.ch")).toBe("https://app.docky-app.ch/reset-password?token=abc-_9");
    expect(resetLinkFor("a+b/c", "https://app.docky-app.ch/")).toBe("https://app.docky-app.ch/reset-password?token=a%2Bb%2Fc");
  });

  it("falls back on the local dev server", () => {
    expect(resetLinkFor("t", "")).toBe("http://localhost:4200/reset-password?token=t");
  });
});

describe("buildPasswordResetEmail", () => {
  const link = "https://app.docky-app.ch/reset-password?token=t";

  it("is in the user's own language, the link in both versions", () => {
    const fr = buildPasswordResetEmail("a@b.ch", "FR", link);
    expect(fr.to).toBe("a@b.ch");
    expect(fr.subject).toContain("mot de passe");
    expect(fr.text).toContain(link);
    expect(fr.html).toContain(`href="${link}"`);
    expect(buildPasswordResetEmail("a@b.ch", "EN", link).subject).toContain("password");
    expect(buildPasswordResetEmail("a@b.ch", "DE", link).subject).toContain("Passwort");
  });

  it("falls back on French for a language it doesn't know", () => {
    expect(buildPasswordResetEmail("a@b.ch", "IT" as never, link).subject).toContain("mot de passe");
  });
});
