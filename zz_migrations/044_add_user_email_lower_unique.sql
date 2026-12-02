-- One account per mailbox, whatever the case: "Anna@x.ch" and "anna@x.ch"
-- are the same address (lookups compare lower(email) since 044, new
-- addresses are stored lowercase - shared/email/email-address.ts). Only
-- created when no two existing accounts already differ by case alone - the
-- migration never fails a startup over it; such a pair would be merged by
-- hand first.
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM users GROUP BY lower(email) HAVING COUNT(*) > 1) THEN
        CREATE UNIQUE INDEX IF NOT EXISTS users_email_lower_key ON users (lower(email));
    END IF;
END $$;
