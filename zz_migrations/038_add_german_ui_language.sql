-- German as a UI language (Paramètres > Langue): a user's language can be
-- DE too. Only the app's own texts - the PDFs still print in the client's
-- language as before (a DE client's in French until they have German labels).

ALTER TABLE users DROP CONSTRAINT IF EXISTS users_language_check;
ALTER TABLE users ADD CONSTRAINT users_language_check CHECK (language IN ('FR', 'EN', 'DE'));
