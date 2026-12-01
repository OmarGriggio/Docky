-- A company's subscription: TRIAL until trial_ends_at (a company that signed
-- up on its own - POST /user's public registration), then read-only until it
-- pays - nothing is ever deleted when a trial ends, what was built during it
-- is what makes it worth paying for. ACTIVE: a paying company, no end. Every
-- company that exists already is ACTIVE (the default). "Expired" isn't
-- stored: a TRIAL whose trial_ends_at has passed (shared/subscription/
-- subscription.ts), so nothing has to run when a trial ends.

ALTER TABLE companies ADD COLUMN IF NOT EXISTS subscription_status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE';
ALTER TABLE companies ADD COLUMN IF NOT EXISTS trial_ends_at TIMESTAMPTZ;

ALTER TABLE companies DROP CONSTRAINT IF EXISTS companies_subscription_status_check;
ALTER TABLE companies ADD CONSTRAINT companies_subscription_status_check
    CHECK (subscription_status IN ('TRIAL', 'ACTIVE'));

-- A trial always has its end.
ALTER TABLE companies DROP CONSTRAINT IF EXISTS companies_trial_end_check;
ALTER TABLE companies ADD CONSTRAINT companies_trial_end_check
    CHECK (subscription_status <> 'TRIAL' OR trial_ends_at IS NOT NULL);
