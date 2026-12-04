import { SubscriptionStatus } from "../../shared/subscription/subscription";
import { AppError } from "../../shared/types/errors";
import { PdfLanguage } from "../../pdf/templates/pdf-labels";
import { Template } from "../templates/template.types";

// Sending a quote, an invoice or a payment reminder to its client by e-mail
// - the pure part (what can be sent, limits, texts, the attachment's name,
// checking what the dialog sends). The sending itself:
// document_email.service.ts. Pure - see document-email.test.ts.

// How many e-mails a company can send in 24 hours - low on purpose: a free
// trial is open to anyone, and docky-app.ch must never be used to send spam
// (its mailbox would be blocked for every company).
export const EMAIL_DAILY_LIMITS: Record<SubscriptionStatus, number> = { TRIAL: 5, ACTIVE: 15 };

export const EMAIL_LIMIT_WINDOW_MS = 24 * 60 * 60 * 1000;

// Every trial together, in the same 24 hours: anyone can open a trial, so
// many trials opened at once to send phishing through docky-app.ch would
// each stay under their own 5 - this caps them all (decided 2026-12-04). A
// paying company isn't counted nor stopped by it.
export const TRIAL_EMAILS_GLOBAL_DAILY_LIMIT = 50;

export const SUBJECT_MAX_LENGTH = 200;
export const MESSAGE_MAX_LENGTH = 5000;

export type EmailedDocumentType = "QUOTE" | "INVOICE";
// What an e-mail carries: the quote or invoice itself, or one of an
// invoice's payment reminders.
export type EmailKind = EmailedDocumentType | "REMINDER";
export type EmailReminderLevel = 1 | 2 | 3;

type EmailableDocument = { type: string; status: string | null; is_active: boolean };

/** Whether a quote or an invoice itself can be e-mailed: an active draft - once sent, it's been sent (a quote back to DRAFT can go again). */
export const isEmailable = (document: EmailableDocument): document is { type: EmailedDocumentType; status: "DRAFT"; is_active: true } =>
  (document.type === "QUOTE" || document.type === "INVOICE")
  && document.is_active
  && document.status === "DRAFT";

/** Whether an invoice's reminders can be e-mailed: an active invoice still SENT - not once paid or cancelled. */
export const isReminderEmailable = (document: EmailableDocument): boolean =>
  document.type === "INVOICE" && document.is_active && document.status === "SENT";

/** The reminder level a request asks for - none (the document itself), or 1 to 3; anything else a 400. */
export const reminderLevelOf = (value: unknown): EmailReminderLevel | null => {
  if (value === undefined || value === null || value === "") {
    return null;
  }
  const level = Number(value);
  if (level !== 1 && level !== 2 && level !== 3) {
    throw new AppError("reminderLevel must be 1, 2 or 3", 400);
  }
  return level;
};

/** The limit reached, as the error the dialog shows - a trial's says subscribing gives more. */
export const assertUnderDailyLimit = (status: SubscriptionStatus, sentInWindow: number): void => {
  if (sentInWindow >= EMAIL_DAILY_LIMITS[status]) {
    throw status === "TRIAL"
      ? new AppError("The free trial sends at most 5 e-mails a day", 429, "EMAIL_TRIAL_LIMIT")
      : new AppError("At most 15 e-mails a day", 429, "EMAIL_DAILY_LIMIT");
  }
};

/** Every trial's e-mails together past the global cap - a 429 until the oldest leave the 24 hours. */
export const assertUnderTrialGlobalLimit = (sentByTrialsInWindow: number): void => {
  if (sentByTrialsInWindow >= TRIAL_EMAILS_GLOBAL_DAILY_LIMIT) {
    throw new AppError("Free trials together have reached their e-mails for today", 429, "EMAIL_TRIAL_GLOBAL_LIMIT");
  }
};

interface EmailTexts {
  subject: string;
  message: string;
}

// The default subject and message, in the client's language, with the
// document texts' {{placeholders}} - filled before the dialog shows them.
// The client is addressed formally (vous, Sie), like the reminders - the
// UI's "du" is Docky talking to its own user, not a company to its client.
// A template's own texts replace them (emailTextsOf).
const DEFAULT_TEXTS: Record<PdfLanguage, Record<EmailedDocumentType, EmailTexts>> = {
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

// A reminder's: its level's name in the subject and the message (the
// reminder PDF's own title), the reminder placeholders ({{numero_facture}},
// {{date_facture}}).
const REMINDER_NAMES: Record<PdfLanguage, Record<EmailReminderLevel, { title: string; noun: string }>> = {
  FR: { 1: { title: "Rappel", noun: "rappel" }, 2: { title: "2e rappel", noun: "deuxième rappel" }, 3: { title: "Mise en demeure", noun: "mise en demeure" } },
  EN: { 1: { title: "Reminder", noun: "reminder" }, 2: { title: "Second reminder", noun: "second reminder" }, 3: { title: "Formal notice", noun: "formal notice" } },
  DE: { 1: { title: "Mahnung", noun: "Mahnung" }, 2: { title: "2. Mahnung", noun: "2. Mahnung" }, 3: { title: "Letzte Mahnung", noun: "letzte Mahnung" } },
};

const defaultReminderTexts = (language: PdfLanguage, level: EmailReminderLevel): EmailTexts => {
  const { title, noun } = REMINDER_NAMES[language][level];
  switch (language) {
    case "EN":
      return {
        subject: `${title} - invoice {{numero_facture}}`,
        message: `{{titre_client}},\n\nAccording to our records, our invoice {{numero_facture}} of {{date_facture}} is still unpaid. Please find attached our ${noun}.\n\nIf your payment has crossed this message, please disregard it.\n\nKind regards\n{{signature_entreprise}}`,
      };
    case "DE":
      return {
        subject: `${title} - Rechnung {{numero_facture}}`,
        message: `{{titre_client}}\n\nGemäss unserer Buchhaltung ist unsere Rechnung {{numero_facture}} vom {{date_facture}} noch offen. Im Anhang finden Sie unsere ${noun}.\n\nSollte sich Ihre Zahlung mit dieser Nachricht gekreuzt haben, betrachten Sie diese bitte als gegenstandslos.\n\nFreundliche Grüsse\n{{signature_entreprise}}`,
      };
    default:
      return {
        subject: `${title} - facture {{numero_facture}}`,
        message: `{{titre_client}},\n\nSauf erreur de notre part, notre facture {{numero_facture}} du {{date_facture}} n'est pas encore réglée. Veuillez trouver ci-joint notre ${noun}.\n\nSi votre paiement a croisé ce message, merci de ne pas en tenir compte.\n\nMeilleures salutations\n{{signature_entreprise}}`,
      };
  }
};

export const defaultEmailTexts = (kind: EmailKind, language: PdfLanguage, level: EmailReminderLevel = 1): EmailTexts =>
  kind === "REMINDER" ? defaultReminderTexts(language, level) : DEFAULT_TEXTS[language][kind];

export type TemplateEmailTexts = Pick<Template,
  "quote_email_subject" | "quote_email_message" | "invoice_email_subject" | "invoice_email_message" | "reminder_email_subject" | "reminder_email_message">;

const TEMPLATE_FIELDS = {
  QUOTE: ["quote_email_subject", "quote_email_message"],
  INVOICE: ["invoice_email_subject", "invoice_email_message"],
  REMINDER: ["reminder_email_subject", "reminder_email_message"],
} as const;

/** The texts an e-mail opens with: the template's own subject and message, each replaced by the default in the client's language when blank. */
export const emailTextsOf = (template: TemplateEmailTexts, kind: EmailKind, language: PdfLanguage, level: EmailReminderLevel = 1): EmailTexts => {
  const defaults = defaultEmailTexts(kind, language, level);
  const [subjectField, messageField] = TEMPLATE_FIELDS[kind];
  return {
    subject: template[subjectField]?.trim() ? template[subjectField]! : defaults.subject,
    message: template[messageField]?.trim() ? template[messageField]! : defaults.message,
  };
};

const ATTACHMENT_LABELS: Record<PdfLanguage, Record<EmailedDocumentType, string>> = {
  FR: { QUOTE: "Offre", INVOICE: "Facture" },
  EN: { QUOTE: "Quote", INVOICE: "Invoice" },
  DE: { QUOTE: "Offerte", INVOICE: "Rechnung" },
};

/** "Facture FAC-2026-0012.pdf", "2e rappel FAC-2026-0012.pdf" - anything but letters, digits, dashes, dots and spaces dropped from the number. */
export const attachmentNameOf = (kind: EmailKind, number: string, language: PdfLanguage, level: EmailReminderLevel = 1): string => {
  const label = kind === "REMINDER" ? REMINDER_NAMES[language][level].title : ATTACHMENT_LABELS[language][kind];
  return `${label} ${number.replace(/[^\p{L}\p{N}._ -]/gu, "").trim()}`.trim() + ".pdf";
};

/** The subject and message as sent: required, not too long; the subject on one line. A 400 otherwise. */
export const emailContentOf = (subject: unknown, message: unknown): EmailTexts => {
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
  const name = (companyName ?? "").replace(/[\r\n"<>@]/g, " ").replace(/\s+/g, " ").trim();
  return name ? `${name} via Docky` : "Docky";
};
