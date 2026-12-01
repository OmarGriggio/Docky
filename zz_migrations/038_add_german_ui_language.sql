-- German as a UI language (Paramètres > Langue): a user's language can be
-- DE too. Only the app's own texts - the PDFs print in the client's own
-- language (clients.language), German included, see zz_docs/features/pdf.md.

ALTER TABLE users DROP CONSTRAINT IF EXISTS users_language_check;
ALTER TABLE users ADD CONSTRAINT users_language_check CHECK (language IN ('FR', 'EN', 'DE'));
