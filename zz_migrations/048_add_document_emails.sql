-- Every quote or invoice e-mailed to its client from Docky (POST
-- /document/:id/email): to whom, when, by whom, with what subject - shown on
-- the document as its sending history, and what the daily limit counts
-- (modules/documents/document-email.ts). The message itself and the PDF
-- aren't kept. Goes with its document (deleted with it) and its company;
-- the user who sent it can be deleted, the row stays.
-- (048, not 046: 046 and 047 are taken on the legal-texts branch.)
CREATE TABLE IF NOT EXISTS document_emails (
    id SERIAL PRIMARY KEY,
    company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    document_id INTEGER NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    sent_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    recipient VARCHAR(255) NOT NULL,
    subject VARCHAR(200) NOT NULL,
    sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS document_emails_document_id_idx ON document_emails (document_id);
CREATE INDEX IF NOT EXISTS document_emails_company_sent_at_idx ON document_emails (company_id, sent_at);
