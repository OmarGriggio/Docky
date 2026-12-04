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
import { fillPlaceholders } from "../../pdf/templates/placeholders";
import { toPdfLanguage } from "../../pdf/templates/pdf-labels";
import { generateInvoicePdfServ, generateQuotePdfServ } from "../../pdf/pdf.service";
import {
  assertUnderDailyLimit, attachmentNameOf, defaultEmailTexts, EMAIL_DAILY_LIMITS, EMAIL_LIMIT_WINDOW_MS,
  emailContentOf, isEmailable, messageToHtml, senderNameOf,
} from "./document-email";
import {
  countDocumentEmailsSinceInDB, getCompanySubscriptionForUpdateFromDB, getDocumentEmailsFromDB, insertDocumentEmailInDB,
} from "./document_email.repository";
import { DocumentEmailDraft, SendDocumentEmailRequest } from "./document_email.types";
import { recordServerErrorServ } from "../error-log/error_log.service";

// Sending a quote or an invoice to its client by e-mail, its PDF attached
// (Roadmap's "sending documents"). From MAIL_FROM's address under the
// company's name ("Dupont Sàrl via Docky"), a reply going to the company's
// own e-mail. The company's admin only (the routes), never the demo company
// (its login is public), at most a few a day (document-email.ts). A draft
// sent this way becomes SENT - frozen like any document sent.

// The document as an e-mail needs it: one that can be sent, its client,
// company, language and texts' values.
const loadEmailSource = async (id: number, company_id: number) => {
  const document = await getDocumentCompleteServ(id, company_id);
  if (!isEmailable(document)) {
    throw new ConflictError("Only an active quote or invoice, not cancelled or rejected, can be e-mailed", "DOCUMENT_NOT_EMAILABLE");
  }
  const client = await getClientByIdServ(document.client_id, company_id);
  const company = await getCompanyByIdServ(company_id);
  const language = toPdfLanguage(client.language);
  const due = amountDue(document.amount_incl_vat, await getDepositDeductionsServ(document, company_id));
  const values = buildDocumentValues(placeholderSourceOf(document, client, company, language, due));
  return { document, client, company, language, values };
};

const windowStart = (now: Date) => new Date(now.getTime() - EMAIL_LIMIT_WINDOW_MS);

export const getDocumentEmailDraftServ = async (id: number, company_id: number): Promise<DocumentEmailDraft> => {
  const { document, client, company, language, values } = await loadEmailSource(id, company_id);
  const texts = defaultEmailTexts(document.type, language);
  const status = company.subscription_status ?? "ACTIVE";
  return {
    // A recipient typed by hand on the document has no e-mail stored.
    to: hasTypedRecipient(client, document) ? null : normalizeEmailAddress(client.email),
    subject: fillPlaceholders(texts.subject, values),
    message: fillPlaceholders(texts.message, values),
    attachmentName: attachmentNameOf(document.type, document.number, language),
    marksAsSent: document.status === "DRAFT",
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
  const to = normalizeEmailAddress(request.to);
  if (!to) {
    throw new AppError("One valid e-mail address is required", 400, "EMAIL_RECIPIENT_INVALID");
  }
  const { subject, message } = emailContentOf(request.subject, request.message);

  // One transaction: the limit counted with the company locked, the draft
  // marked as sent, its PDF printed as sent (frozen address, look,
  // reference), the e-mail sent, then recorded. The e-mail can't be sent
  // (the SMTP server, a PDF the company's profile can't make yet): nothing
  // stays - the draft is still a draft, nothing counted.
  return await withTransaction(async () => {
    const status = await getCompanySubscriptionForUpdateFromDB(company_id);
    if (!status) {
      throw new NotFoundError("Company not found");
    }
    assertUnderDailyLimit(status, await countDocumentEmailsSinceInDB(company_id, windowStart(new Date())));

    const { document, company, language } = await loadEmailSource(id, company_id);
    if (document.status === "DRAFT") {
      await updateDocumentStatusServ(id, company_id, "SENT");
    }
    const pdf = document.type === "INVOICE"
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
        bcc: request.copyToMe === true ? sender.email : undefined,
        attachments: [{ filename: attachmentNameOf(document.type, document.number, language), content: Buffer.from(pdf) }],
      });
    } catch (error) {
      // Recorded (Paramètres > Erreurs, Discord) - an expired mailbox
      // password would otherwise only show as a message to the user.
      void recordServerErrorServ(error, { location: "document e-mail", company_id, user_id: sender.userId });
      throw new AppError("The e-mail couldn't be sent", 502, "EMAIL_SEND_FAILED");
    }
    await insertDocumentEmailInDB(company_id, id, sender.userId, to, subject);
    return { status: document.status === "DRAFT" ? "SENT" : document.status, history: await getDocumentEmailsFromDB(id, company_id) };
  });
};
