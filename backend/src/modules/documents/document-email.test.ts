import { describe, expect, it } from "vitest";
import {
  assertUnderDailyLimit, attachmentNameOf, defaultEmailTexts, emailContentOf, isEmailable, messageToHtml, senderNameOf,
} from "./document-email";

describe("isEmailable", () => {
  it("takes an active quote or invoice, not cancelled or rejected", () => {
    expect(isEmailable({ type: "INVOICE", status: "DRAFT", is_active: true })).toBe(true);
    expect(isEmailable({ type: "INVOICE", status: "PAID", is_active: true })).toBe(true);
    expect(isEmailable({ type: "QUOTE", status: "SENT", is_active: true })).toBe(true);
    expect(isEmailable({ type: "INVOICE", status: "CANCELLED", is_active: true })).toBe(false);
    expect(isEmailable({ type: "QUOTE", status: "REJECTED", is_active: true })).toBe(false);
    expect(isEmailable({ type: "QUOTE", status: "SENT", is_active: false })).toBe(false);
    expect(isEmailable({ type: "PROJECT", status: null, is_active: true })).toBe(false);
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
});

describe("attachmentNameOf", () => {
  it("names the PDF after the document in the client's language", () => {
    expect(attachmentNameOf("INVOICE", "FAC-2026-0012", "FR")).toBe("Facture FAC-2026-0012.pdf");
    expect(attachmentNameOf("QUOTE", "OFF-2026-0003", "DE")).toBe("Offerte OFF-2026-0003.pdf");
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
    expect(senderNameOf("Evil <a@b.ch>\r\nBcc")).toBe("Evil a@b.ch Bcc via Docky");
  });
});
