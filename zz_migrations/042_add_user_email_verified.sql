-- When the account's e-mail address was confirmed - null: not yet, and a
-- user can't log in until it is. Only a company signing up on its own
-- (POST /user's public registration) starts unconfirmed; every account that
-- already exists, and every one the platform admin creates, counts as
-- confirmed - hence the default.
ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified_at TIMESTAMPTZ DEFAULT NOW();
