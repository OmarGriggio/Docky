-- A template's e-mail texts: the subject and message a quote, an invoice or
-- a payment reminder is e-mailed with (modules/documents/document-email.ts).
-- Null or blank: Docky's default text in the client's language. One
-- reminder text for every level.
ALTER TABLE templates ADD COLUMN IF NOT EXISTS quote_email_subject TEXT;
ALTER TABLE templates ADD COLUMN IF NOT EXISTS quote_email_message TEXT;
ALTER TABLE templates ADD COLUMN IF NOT EXISTS invoice_email_subject TEXT;
ALTER TABLE templates ADD COLUMN IF NOT EXISTS invoice_email_message TEXT;
ALTER TABLE templates ADD COLUMN IF NOT EXISTS reminder_email_subject TEXT;
ALTER TABLE templates ADD COLUMN IF NOT EXISTS reminder_email_message TEXT;

-- A payment reminder e-mailed (its level) - null: the quote or invoice itself.
ALTER TABLE document_emails ADD COLUMN IF NOT EXISTS reminder_level SMALLINT;
ALTER TABLE document_emails DROP CONSTRAINT IF EXISTS document_emails_reminder_level_check;
ALTER TABLE document_emails ADD CONSTRAINT document_emails_reminder_level_check
    CHECK (reminder_level IS NULL OR reminder_level BETWEEN 1 AND 3);
