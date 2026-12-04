-- When a trial nobody subscribed to was last warned by e-mail that it's
-- about to be deleted (modules/retention) - it's deleted only after such a
-- warning, and a warning older than the trial's current end (extended since)
-- no longer counts.
ALTER TABLE companies ADD COLUMN IF NOT EXISTS deletion_warned_at TIMESTAMPTZ;
