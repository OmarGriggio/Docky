import { describe, expect, it } from "vitest";
import { buildTrialDeletionEmail } from "./trial-deletion.email";

describe("the e-mail warning a trial before its deletion", () => {
  it("says when, in the admin's language, with a link to log in", () => {
    const email = buildTrialDeletionEmail("a@b.ch", "DE", "Muster AG", "01.09.2026", "30.11.2026", "https://app.docky-app.ch/");
    expect(email.subject).toBe("Docky - dein Konto wird am 30.11.2026 gelöscht");
    expect(email.text).toContain("Muster AG");
    expect(email.text).toContain("https://app.docky-app.ch/login");
  });

  it("sends a reply to Docky's contact address, never the noreply sender", () => {
    expect(buildTrialDeletionEmail("a@b.ch", "FR", "X", "01.09.2026", "30.11.2026", undefined, "contact@docky-app.ch").replyTo).toBe("contact@docky-app.ch");
    expect(buildTrialDeletionEmail("a@b.ch", "FR", "X", "01.09.2026", "30.11.2026", undefined, " ").replyTo).toBeUndefined();
  });

  it("escapes the company's name in the HTML", () => {
    const email = buildTrialDeletionEmail("a@b.ch", "FR", "<b>Pirate</b> & Cie", "01.09.2026", "30.11.2026");
    expect(email.html).toContain("&lt;b&gt;Pirate&lt;/b&gt; &amp; Cie");
    expect(email.html).not.toContain("<b>Pirate");
  });
});
