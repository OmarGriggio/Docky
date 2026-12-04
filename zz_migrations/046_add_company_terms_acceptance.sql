-- Which version of the legal texts (terms, privacy policy, data processing
-- agreement - frontend/public/legal/) a company accepted when it signed up,
-- and when. Null for every company that existed before and for those the
-- platform admin makes: nobody accepted anything through the app for them.
ALTER TABLE companies ADD COLUMN IF NOT EXISTS terms_accepted_version VARCHAR(20);
ALTER TABLE companies ADD COLUMN IF NOT EXISTS terms_accepted_at TIMESTAMPTZ;
