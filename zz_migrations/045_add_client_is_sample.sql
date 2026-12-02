-- The sample clients a company signing up on its own starts with
-- (modules/onboarding). "Supprimer les exemples" deletes them and every
-- document, chantier and address tied to them - the company's numbering
-- then starts again from its first number. Every other client: false.
ALTER TABLE clients ADD COLUMN IF NOT EXISTS is_sample BOOLEAN NOT NULL DEFAULT FALSE;
