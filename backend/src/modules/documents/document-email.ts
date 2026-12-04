import { SubscriptionStatus } from "../../shared/subscription/subscription";
import { AppError } from "../../shared/types/errors";
import { PdfLanguage } from "../../pdf/templates/pdf-labels";

// Sending a quote or an invoice to its client by e-mail - the pure part
// (limits, default texts, the attachment's name, checking what the dialog
// sends). The sending itself: document_email.service.ts. Pure - see
// document-email.test.ts.

// How many e-mails a company can send in 24 hours - low on purpose: a free
// trial is open to anyone, and docky-app.ch must never be used to send spam
// (its mailbox would be blocked for every company).
export const EMAIL_DAILY_LIMITS: Record<SubscriptionStatus, number> = { TRIAL: 5, ACTIVE: 15 };

export const EMAIL_LIMIT_WINDOW_MS = 24 * 60 * 60 * 1000;

export const SUBJECT_MAX_LENGTH = 200;
export const MESSAGE_MAX_LENGTH = 5000;

export type EmailedDocumentType = "QUOTE" | "INVOICE";

/** Whether a document can be e-mailed: an active quote or invoice, not cancelled or rejected. */
export const isEmailable = (document: { type: string; status: string | null; is_active: boolean }): document is { type: EmailedDocumentType; status: string; is_active: true } =>
  (document.type === "QUOTE" || document.type === "INVOICE")
  && document.is_active
  && document.status !== "CANCELLED"
  && document.status !== "REJECTED";

/** The limit reached, as the error the dialog shows - a trial's says subscribing gives more. */
export const assertUnderDailyLimit = (status: SubscriptionStatus, sentInWindow: number): void => {
  if (sentInWindow >= EMAIL_DAILY_LIMITS[status]) {
    throw status === "TRIAL"
      ? new AppError("The free trial sends at most 5 e-mails a day", 429, "EMAIL_TRIAL_LIMIT")
      : new AppError("At most 15 e-mails a day", 429, "EMAIL_DAILY_LIMIT");
  }
};

// The default subject and message, in the client's language, with the
// document texts' {{placeholders}} - filled before the dialog shows them.
// The client is addressed formally (vous, Sie), like the reminders - the
// UI's "du" is Docky talking to its own user, not a company to its client.
const DEFAULT_TEXTS: Record<PdfLanguage, Record<EmailedDocumentType, { subject: string; message: string }>> = {
  FR: {
    QUOTE: {
      subject: "Offre {{numero_document}}",
      message: "{{titre_client}},\n\nVeuillez trouver ci-joint notre offre {{numero_document}}.\n\nNous restons à votre disposition pour toute question.\n\nMeilleures salutations\n{{signature_entreprise}}",
    },
    INVOICE: {
      subject: "Facture {{numero_document}}",
      message: "{{titre_client}},\n\nVeuillez trouver ci-joint notre facture {{numero_document}} d'un montant de {{montant}}.\n\nNous vous remercions de votre confiance.\n\nMeilleures salutations\n{{signature_entreprise}}",
    },
  },
  EN: {
    QUOTE: {
      subject: "Quote {{numero_document}}",
      message: "{{titre_client}},\n\nPlease find attached our quote {{numero_document}}.\n\nDo not hesitate to contact us with any questions.\n\nKind regards\n{{signature_entreprise}}",
    },
    INVOICE: {
      subject: "Invoice {{numero_document}}",
      message: "{{titre_client}},\n\nPlease find attached our invoice {{numero_document}} for {{montant}}.\n\nThank you for your trust.\n\nKind regards\n{{signature_entreprise}}",
    },
  },
  DE: {
    QUOTE: {
      subject: "Offerte {{numero_document}}",
      message: "{{titre_client}}\n\nIm Anhang finden Sie unsere Offerte {{numero_document}}.\n\nFür Fragen stehen wir Ihnen gerne zur Verfügung.\n\nFreundliche Grüsse\n{{signature_entreprise}}",
    },
    INVOICE: {
      subject: "Rechnung {{numero_document}}",
      message: "{{titre_client}}\n\nIm Anhang finden Sie unsere Rechnung {{numero_document}} über {{montant}}.\n\nVielen Dank für Ihr Vertrauen.\n\nFreundliche Grüsse\n{{signature_entreprise}}",
    },
  },
};

export const defaultEmailTexts = (type: EmailedDocumentType, language: PdfLanguage) => DEFAULT_TEXTS[language][type];

const ATTACHMENT_LABELS: Record<PdfLanguage, Record<EmailedDocumentType, string>> = {
  FR: { QUOTE: "Offre", INVOICE: "Facture" },
  EN: { QUOTE: "Quote", INVOICE: "Invoice" },
  DE: { QUOTE: "Offerte", INVOICE: "Rechnung" },
};

/** "Facture FAC-2026-0012.pdf" - anything but letters, digits, dashes, dots and spaces dropped from the number. */
export const attachmentNameOf = (type: EmailedDocumentType, number: string, language: PdfLanguage): string =>
  `${ATTACHMENT_LABELS[language][type]} ${number.replace(/[^\p{L}\p{N}._ -]/gu, "").trim()}`.trim() + ".pdf";

/** The subject and message as sent: required, not too long; the subject on one line. A 400 otherwise. */
export const emailContentOf = (subject: unknown, message: unknown): { subject: string; message: string } => {
  const cleanSubject = typeof subject === "string" ? subject.replace(/[\r\n]+/g, " ").trim() : "";
  const cleanMessage = typeof message === "string" ? message.replace(/\r\n/g, "\n").trim() : "";
  if (!cleanSubject || !cleanMessage) {
    throw new AppError("A subject and a message are required", 400, "EMAIL_CONTENT_REQUIRED");
  }
  if (cleanSubject.length > SUBJECT_MAX_LENGTH || cleanMessage.length > MESSAGE_MAX_LENGTH) {
    throw new AppError("The subject or the message is too long", 400, "EMAIL_CONTENT_TOO_LONG");
  }
  return { subject: cleanSubject, message: cleanMessage };
};

const escapeHtml = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/** The message as the e-mail's HTML part: escaped (never markup from the dialog), line breaks kept. */
export const messageToHtml = (message: string): string =>
  `<div style="font-family: Arial, sans-serif; font-size: 15px; line-height: 1.5; color: #14231b;">${escapeHtml(message).replace(/\n/g, "<br>")}</div>`;

/** The name the e-mail comes from: "Dupont Sàrl via Docky" - only the company's name, never an address of its own. */
export const senderNameOf = (companyName: string | null | undefined): string => {
  const name = (companyName ?? "").replace(/[\r\n"<>]/g, " ").replace(/\s+/g, " ").trim();
  return name ? `${name} via Docky` : "Docky";
};
