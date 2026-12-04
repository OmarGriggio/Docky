import { describe, expect, it } from "vitest";
import {
  assertUnderDailyLimit, attachmentNameOf, defaultEmailTexts, emailContentOf, emailTextsOf, isEmailable, isReminderEmailable,
  messageToHtml, reminderLevelOf, senderNameOf, assertUnderTrialGlobalLimit, TRIAL_EMAILS_GLOBAL_DAILY_LIMIT,
} from "./document-email";

describe("isEmailable", () => {
  it("takes an active quote or invoice still a draft - once sent, it's been sent", () => {
    expect(isEmailable({ type: "INVOICE", status: "DRAFT", is_active: true })).toBe(true);
    expect(isEmailable({ type: "QUOTE", status: "DRAFT", is_active: true })).toBe(true);
    for (const status of ["SENT", "PAID", "CANCELLED", "ACCEPTED", "REJECTED"]) {
      expect(isEmailable({ type: "INVOICE", status, is_active: true })).toBe(false);
    }
    expect(isEmailable({ type: "QUOTE", status: "DRAFT", is_active: false })).toBe(false);
    expect(isEmailable({ type: "PROJECT", status: null, is_active: true })).toBe(false);
  });
});

describe("isReminderEmailable", () => {
  it("takes an active invoice still sent - not once paid or cancelled", () => {
    expect(isReminderEmailable({ type: "INVOICE", status: "SENT", is_active: true })).toBe(true);
    expect(isReminderEmailable({ type: "INVOICE", status: "PAID", is_active: true })).toBe(false);
    expect(isReminderEmailable({ type: "INVOICE", status: "SENT", is_active: false })).toBe(false);
    expect(isReminderEmailable({ type: "QUOTE", status: "SENT", is_active: true })).toBe(false);
  });
});

describe("reminderLevelOf", () => {
  it("is none without one, 1 to 3, a 400 otherwise", () => {
    expect(reminderLevelOf(undefined)).toBeNull();
    expect(reminderLevelOf("")).toBeNull();
    expect(reminderLevelOf("2")).toBe(2);
    expect(reminderLevelOf(3)).toBe(3);
    for (const value of [0, 4, "x", 1.5]) {
      expect(() => reminderLevelOf(value)).toThrow(expect.objectContaining({ statusCode: 400 }));
    }
  });
});

describe("assertUnderDailyLimit", () => {
  it("lets a trial send 5 a day and a paying company 15", () => {
    expect(() => assertUnderDailyLimit("TRIAL", 4)).not.toThrow();
    expect(() => assertUnderDailyLimit("TRIAL", 5)).toThrow(expect.objectContaining({ statusCode: 429, code: "EMAIL_TRIAL_LIMIT" }));
    expect(() => assertUnderDailyLimit("ACTIVE", 14)).not.toThrow();
    expect(() => assertUnderDailyLimit("ACTIVE", 15)).toThrow(expect.objectContaining({ statusCode: 429, code: "EMAIL_DAILY_LIMIT" }));
  });
});

describe("defaultEmailTexts", () => {
  it("has a subject and a message per language and type, with the document's number", () => {
    for (const language of ["FR", "EN", "DE"] as const) {
      for (const type of ["QUOTE", "INVOICE"] as const) {
        const texts = defaultEmailTexts(type, language);
        expect(texts.subject).toContain("{{numero_document}}");
        expect(texts.message).toContain("{{titre_client}}");
      }
    }
    expect(defaultEmailTexts("INVOICE", "DE").subject).toBe("Rechnung {{numero_document}}");
  });

  it("names a reminder's level, with the invoice's number", () => {
    expect(defaultEmailTexts("REMINDER", "FR", 2).subject).toBe("2e rappel - facture {{numero_facture}}");
    expect(defaultEmailTexts("REMINDER", "FR", 3).message).toContain("notre mise en demeure");
    expect(defaultEmailTexts("REMINDER", "DE", 1).subject).toBe("Mahnung - Rechnung {{numero_facture}}");
    expect(defaultEmailTexts("REMINDER", "EN", 3).message).toContain("our formal notice");
  });
});

describe("emailTextsOf", () => {
  const none = {
    quote_email_subject: null, quote_email_message: null, invoice_email_subject: null, invoice_email_message: null,
    reminder_email_subject: null, reminder_email_message: null,
  };

  it("takes the template's own texts, each blank one the default in the client's language", () => {
    expect(emailTextsOf(none, "QUOTE", "EN")).toEqual(defaultEmailTexts("QUOTE", "EN"));
    const own = emailTextsOf({ ...none, invoice_email_subject: "Notre facture {{numero_document}}", invoice_email_message: "  " }, "INVOICE", "DE");
    expect(own).toEqual({ subject: "Notre facture {{numero_document}}", message: defaultEmailTexts("INVOICE", "DE").message });
    expect(emailTextsOf({ ...none, reminder_email_message: "Relance" }, "REMINDER", "FR", 2))
      .toEqual({ subject: "2e rappel - facture {{numero_facture}}", message: "Relance" });
  });
});

describe("attachmentNameOf", () => {
  it("names the PDF after the document in the client's language", () => {
    expect(attachmentNameOf("INVOICE", "FAC-2026-0012", "FR")).toBe("Facture FAC-2026-0012.pdf");
    expect(attachmentNameOf("QUOTE", "OFF-2026-0003", "DE")).toBe("Offerte OFF-2026-0003.pdf");
    expect(attachmentNameOf("REMINDER", "FAC-2026-0012", "FR", 3)).toBe("Mise en demeure FAC-2026-0012.pdf");
  });

  it("drops what a file name can't hold", () => {
    expect(attachmentNameOf("QUOTE", "2026/12\\ab\"c", "EN")).toBe("Quote 202612abc.pdf");
  });
});

describe("emailContentOf", () => {
  it("trims, keeps the subject on one line", () => {
    expect(emailContentOf(" Facture\r\nBcc: x@y.ch ", "Bonjour\r\n\r\nMerci ")).toEqual({ subject: "Facture Bcc: x@y.ch", message: "Bonjour\n\nMerci" });
  });

  it("requires both, not too long", () => {
    expect(() => emailContentOf("", "Bonjour")).toThrow(expect.objectContaining({ statusCode: 400, code: "EMAIL_CONTENT_REQUIRED" }));
    expect(() => emailContentOf("Facture", "   ")).toThrow(expect.objectContaining({ code: "EMAIL_CONTENT_REQUIRED" }));
    expect(() => emailContentOf(42, null)).toThrow(expect.objectContaining({ code: "EMAIL_CONTENT_REQUIRED" }));
    expect(() => emailContentOf("x".repeat(201), "Bonjour")).toThrow(expect.objectContaining({ code: "EMAIL_CONTENT_TOO_LONG" }));
    expect(() => emailContentOf("Facture", "x".repeat(5001))).toThrow(expect.objectContaining({ code: "EMAIL_CONTENT_TOO_LONG" }));
  });
});

describe("messageToHtml", () => {
  it("escapes everything and keeps the line breaks", () => {
    expect(messageToHtml("<b>Dupont & fils</b>\n\"ok\"")).toContain("&lt;b&gt;Dupont &amp; fils&lt;/b&gt;<br>&quot;ok&quot;");
  });
});

describe("senderNameOf", () => {
  it("is the company's name via Docky, Docky alone without one", () => {
    expect(senderNameOf("Dupont Sàrl")).toBe("Dupont Sàrl via Docky");
    expect(senderNameOf("  ")).toBe("Docky");
    expect(senderNameOf(null)).toBe("Docky");
    expect(senderNameOf("Evil <a@b.ch>\r\nBcc")).toBe("Evil a b.ch Bcc via Docky");
  });

  it("never shows an address of its own - a trial named after a bank's support address", () => {
    expect(senderNameOf("support@ubs.com")).toBe("support ubs.com via Docky");
  });
});

describe("assertUnderTrialGlobalLimit", () => {
  it("refuses once every trial together has sent the global cap", () => {
    expect(() => assertUnderTrialGlobalLimit(TRIAL_EMAILS_GLOBAL_DAILY_LIMIT - 1)).not.toThrow();
    expect(() => assertUnderTrialGlobalLimit(TRIAL_EMAILS_GLOBAL_DAILY_LIMIT)).toThrow(expect.objectContaining({ statusCode: 429, code: "EMAIL_TRIAL_GLOBAL_LIMIT" }));
  });
});
