import { db } from "../../shared/config/database";
import { SubscriptionStatus } from "../../shared/subscription/subscription";
import { DocumentEmail } from "./document_email.types";

// The company's subscription, its row locked until the transaction ends: two
// e-mails sent at the same moment count one after the other, never both
// under the limit. FOR NO KEY UPDATE, not FOR UPDATE: held while the PDF is
// printed and the SMTP server answers, a FOR UPDATE would also block every
// insert referencing the company (a line, a client - their foreign key
// check) and deadlock with a document's content being saved meanwhile.
export const getCompanySubscriptionForUpdateFromDB = async (company_id: number): Promise<SubscriptionStatus | null> => {
  const result = await db().query("SELECT subscription_status FROM companies WHERE id = $1 FOR NO KEY UPDATE", [company_id]);
  return result.rows[0]?.subscription_status ?? null;
};

export const countDocumentEmailsSinceInDB = async (company_id: number, since: Date): Promise<number> => {
  const result = await db().query(
    "SELECT COUNT(*)::int AS count FROM document_emails WHERE company_id = $1 AND sent_at > $2",
    [company_id, since]
  );
  return result.rows[0].count;
};

export const insertDocumentEmailInDB = async (
  company_id: number, document_id: number, sent_by: number, recipient: string, subject: string, reminder_level: number | null
): Promise<void> => {
  await db().query(
    "INSERT INTO document_emails (company_id, document_id, sent_by, recipient, subject, reminder_level) VALUES ($1, $2, $3, $4, $5, $6)",
    [company_id, document_id, sent_by, recipient, subject, reminder_level]
  );
};

// Every trial's e-mails together since `since` - the global cap
// (TRIAL_EMAILS_GLOBAL_DAILY_LIMIT). Not locked across companies: two trials
// sending at the same moment can pass it by one, harmless for a cap.
export const countTrialEmailsSinceInDB = async (since: Date): Promise<number> => {
  const result = await db().query(
    `SELECT COUNT(*)::int AS count FROM document_emails e
     JOIN companies c ON c.id = e.company_id
     WHERE c.subscription_status = 'TRIAL' AND e.sent_at > $1`,
    [since]
  );
  return result.rows[0].count;
};

// A document's sending history, the latest first, with who sent each.
export const getDocumentEmailsFromDB = async (document_id: number, company_id: number): Promise<DocumentEmail[]> => {
  const result = await db().query(
    `SELECT e.id, e.recipient, e.subject, e.sent_at, e.reminder_level,
            NULLIF(TRIM(CONCAT(u.first_name, ' ', u.last_name)), '') AS sent_by_name, u.email AS sent_by_email
     FROM document_emails e
     LEFT JOIN users u ON u.id = e.sent_by
     WHERE e.document_id = $1 AND e.company_id = $2
     ORDER BY e.sent_at DESC, e.id DESC`,
    [document_id, company_id]
  );
  return result.rows;
};
