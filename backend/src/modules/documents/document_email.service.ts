import { withTransaction } from "../../shared/config/database";
import { sendEmail } from "../../shared/email/email";
import { normalizeEmailAddress } from "../../shared/email/email-address";
import { AppError, ConflictError, ForbiddenError, NotFoundError } from "../../shared/types/errors";
import { getClientByIdServ } from "../clients/client.service";
import { DEMO_COMPANY_ID, getCompanyByIdServ } from "../companies/company.service";
import { getDocumentCompleteServ } from "./document_complete.service";
import { getDepositDeductionsServ, updateDocumentStatusServ } from "./document.service";
import { amountDue } from "./deposit";
import { hasTypedRecipient, placeholderSourceOf } from "../../pdf/templates/dto/shared";
import { buildDocumentValues } from "../../pdf/templates/document.placeholders";
import { buildReminderValues } from "../../pdf/templates/reminder.placeholders";
import { fillPlaceholders } from "../../pdf/templates/placeholders";
import { toPdfLanguage } from "../../pdf/templates/pdf-labels";
import { generateInvoicePdfServ, generateQuotePdfServ, generateReminderPdfServ } from "../../pdf/pdf.service";
import { templateOfDocumentServ } from "../templates/template.service";
import { reminderToPrintServ } from "../reminders/reminder.service";
import {
  assertUnderDailyLimit, assertUnderTrialGlobalLimit, attachmentNameOf, EMAIL_DAILY_LIMITS, EMAIL_LIMIT_WINDOW_MS, EmailReminderLevel,
  emailContentOf, emailTextsOf, isEmailable, isReminderEmailable, messageToHtml, reminderLevelOf, senderNameOf,
} from "./document-email";
import {
  countDocumentEmailsSinceInDB, countTrialEmailsSinceInDB, getCompanySubscriptionForUpdateFromDB, getDocumentEmailsFromDB, insertDocumentEmailInDB,
} from "./document_email.repository";
import { DocumentEmail, DocumentEmailDraft, SendDocumentEmailRequest } from "./document_email.types";
import { recordServerErrorServ } from "../error-log/error_log.service";
import { notifyDiscord } from "../../shared/notifications/discord";

// Sending a quote, an invoice or one of its payment reminders to the client
// by e-mail, its PDF attached (see zz_docs/features/document-emails.md).
// From MAIL_FROM's address under the company's name ("Dupont Sàrl via
// Docky"), a reply going to the company's own e-mail. The company's admin
// only (the routes), never the demo company (its login is public), at most
// a few a day (document-email.ts). A quote or an invoice goes while it's a
// draft, and becomes SENT - frozen like any document sent; a reminder,
// once sent (recorded), while its invoice is still SENT - nothing automatic,
// the user sends it.

// The document as an e-mail needs it: one that can be sent, its client,
// company, language, template and texts' values - a reminder's (its date,
// what it asked for) when `level` is one.
const loadEmailSource = async (id: number, company_id: number, level: EmailReminderLevel | null) => {
  const document = await getDocumentCompleteServ(id, company_id);
  if (level === null ? !isEmailable(document) : !isReminderEmailable(document)) {
    throw new ConflictError(
      level === null
        ? "Only a quote or an invoice still a draft can be e-mailed"
        : "Only a reminder of an invoice still sent and unpaid can be e-mailed",
      "DOCUMENT_NOT_EMAILABLE"
    );
  }
  // That level sent already (a 404 otherwise) - e-mailed as it went out.
  const reminder = level === null ? null : await reminderToPrintServ(id, company_id, level);
  const client = await getClientByIdServ(document.client_id, company_id);
  const company = await getCompanyByIdServ(company_id);
  const template = await templateOfDocumentServ(document.template_id, company_id);
  const language = toPdfLanguage(client.language);
  const due = amountDue(document.amount_incl_vat, await getDepositDeductionsServ(document, company_id));
  const source = placeholderSourceOf(document, client, company, language, reminder?.amountDue ?? due);
  const values = reminder ? buildReminderValues(source, reminder.date) : buildDocumentValues(source);
  const kind = level === null ? document.type as "QUOTE" | "INVOICE" : "REMINDER";
  return {
    document, client, company, language, values,
    texts: emailTextsOf(template, kind, language, level ?? 1),
    attachmentName: attachmentNameOf(kind, document.number, language, level ?? 1),
  };
};

const windowStart = (now: Date) => new Date(now.getTime() - EMAIL_LIMIT_WINDOW_MS);

// The SMTP server refusing, carried out of the transaction: recorded once
// it's rolled back - recorded inside, the record would be rolled back too.
class EmailSendFailure extends Error {
  constructor(public readonly cause: unknown) {
    super("The e-mail couldn't be sent");
  }
}

// The trials' global cap reached: Discord told, at most once an hour - it
// may be someone using trials to send spam, or just a busy day.
const GLOBAL_CAP_ALERT_INTERVAL_MS = 60 * 60 * 1000;
let lastGlobalCapAlert = 0;
const alertTrialGlobalCap = (): void => {
  const now = Date.now();
  if (now - lastGlobalCapAlert >= GLOBAL_CAP_ALERT_INTERVAL_MS) {
    lastGlobalCapAlert = now;
    notifyDiscord("📧 **Plafond global des e-mails d'essai atteint** - les essais ne peuvent plus envoyer de documents pour l'instant. Vérifier qui envoie quoi (document_emails).");
  }
};

/** A document's e-mails, the latest first - the form shows the last one, the dialogs all of them. */
export const getDocumentEmailsServ = async (id: number, company_id: number): Promise<DocumentEmail[]> =>
  getDocumentEmailsFromDB(id, company_id);

export const getDocumentEmailDraftServ = async (id: number, company_id: number, reminderLevel?: unknown): Promise<DocumentEmailDraft> => {
  const level = reminderLevelOf(reminderLevel);
  const { document, client, company, values, texts, attachmentName } = await loadEmailSource(id, company_id, level);
  const status = company.subscription_status ?? "ACTIVE";
  return {
    // A recipient typed by hand on the document has no e-mail stored.
    to: hasTypedRecipient(client, document) ? null : normalizeEmailAddress(client.email),
    subject: fillPlaceholders(texts.subject, values),
    message: fillPlaceholders(texts.message, values),
    attachmentName,
    marksAsSent: level === null,
    locksDocument: level === null && document.type === "INVOICE",
    sentInWindow: await countDocumentEmailsSinceInDB(company_id, windowStart(new Date())),
    dailyLimit: EMAIL_DAILY_LIMITS[status],
    trial: status === "TRIAL",
    history: await getDocumentEmailsFromDB(id, company_id),
  };
};

export const sendDocumentEmailServ = async (
  id: number,
  company_id: number,
  sender: { userId: number; email: string },
  request: SendDocumentEmailRequest
) => {
  if (company_id === DEMO_COMPANY_ID) {
    throw new ForbiddenError("The demo company can't send e-mails");
  }
  const level = reminderLevelOf(request.reminderLevel);
  const to = normalizeEmailAddress(request.to);
  if (!to) {
    throw new AppError("One valid e-mail address is required", 400, "EMAIL_RECIPIENT_INVALID");
  }
  const { subject, message } = emailContentOf(request.subject, request.message);

  // One transaction: the limit counted with the company locked, a draft
  // marked as sent, its PDF printed as sent (frozen address, look,
  // reference), the e-mail sent, then recorded. The e-mail can't be sent
  // (the SMTP server, a PDF the company's profile can't make yet): nothing
  // stays - the draft is still a draft, nothing counted.
  try {
    return await sendInTransaction(id, company_id, sender, { to, subject, message, level, copyToMe: request.copyToMe === true });
  } catch (error) {
    if (error instanceof EmailSendFailure) {
      // Recorded (Paramètres > Erreurs, Discord) - an expired mailbox
      // password would otherwise only show as a message to the user.
      await recordServerErrorServ(error.cause, { location: "document e-mail", company_id, user_id: sender.userId });
      throw new AppError("The e-mail couldn't be sent", 502, "EMAIL_SEND_FAILED");
    }
    throw error;
  }
};

const sendInTransaction = async (
  id: number,
  company_id: number,
  sender: { userId: number; email: string },
  { to, subject, message, level, copyToMe }: { to: string; subject: string; message: string; level: EmailReminderLevel | null; copyToMe: boolean }
) =>
  withTransaction(async () => {
    const status = await getCompanySubscriptionForUpdateFromDB(company_id);
    if (!status) {
      throw new NotFoundError("Company not found");
    }
    const since = windowStart(new Date());
    assertUnderDailyLimit(status, await countDocumentEmailsSinceInDB(company_id, since));
    if (status === "TRIAL") {
      try {
        assertUnderTrialGlobalLimit(await countTrialEmailsSinceInDB(since));
      } catch (error) {
        alertTrialGlobalCap();
        throw error;
      }
    }

    const { document, company, attachmentName } = await loadEmailSource(id, company_id, level);
    if (level === null) {
      await updateDocumentStatusServ(id, company_id, "SENT");
    }
    const pdf = level !== null
      ? await generateReminderPdfServ(id, company_id, level)
      : document.type === "INVOICE"
        ? await generateInvoicePdfServ(id, company_id)
        : await generateQuotePdfServ(id, company_id);

    try {
      await sendEmail({
        to,
        subject,
        text: message,
        html: messageToHtml(message),
        fromName: senderNameOf(company.name),
        // The company's own e-mail, its user's when it has none.
        replyTo: normalizeEmailAddress(company.email) ?? sender.email,
        bcc: copyToMe ? sender.email : undefined,
        attachments: [{ filename: attachmentName, content: Buffer.from(pdf) }],
      });
    } catch (error) {
      throw new EmailSendFailure(error);
    }
    await insertDocumentEmailInDB(company_id, id, sender.userId, to, subject, level);
    return { status: level === null ? "SENT" : document.status, history: await getDocumentEmailsFromDB(id, company_id) };
  });
