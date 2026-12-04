import { db } from "../../shared/config/database";
import { DEMO_COMPANY_ID } from "../companies/company.service";
import { Language } from "../users/user.types";

export const deleteLoginHistoryBeforeInDB = async (before: Date): Promise<number> =>
  (await db().query("DELETE FROM login_history WHERE created_at < $1", [before])).rowCount ?? 0;

// An error not seen since - one that comes back starts a new group.
export const deleteErrorGroupsLastSeenBeforeInDB = async (before: Date): Promise<number> =>
  (await db().query("DELETE FROM error_groups WHERE last_seen_at < $1", [before])).rowCount ?? 0;

// One-time links and sessions expired before `before`, used or not.
export const deleteTokensExpiredBeforeInDB = async (before: Date): Promise<number> => {
  let deleted = 0;
  for (const table of ["password_reset_tokens", "email_verification_tokens", "refresh_tokens"]) {
    deleted += (await db().query(`DELETE FROM ${table} WHERE expires_at < $1`, [before])).rowCount ?? 0;
  }
  return deleted;
};

// Companies that signed up on their own (a trial) none of whose accounts
// ever confirmed its e-mail, the newest made before `createdBefore` - only
// the signup itself and its starter data are in them.
export const getUnconfirmedSignupsFromDB = async (createdBefore: Date): Promise<number[]> => {
  const result = await db().query(
    `SELECT c.id FROM companies c
     WHERE c.subscription_status = 'TRIAL' AND c.id <> $2
       AND EXISTS (SELECT 1 FROM users u WHERE u.company_id = c.id)
       AND NOT EXISTS (SELECT 1 FROM users u WHERE u.company_id = c.id AND (u.email_verified_at IS NOT NULL OR u.created_at >= $1))
     ORDER BY c.id`,
    [createdBefore, DEMO_COMPANY_ID]
  );
  return result.rows.map(row => row.id);
};

export interface AbandonedTrial {
  id: number;
  name: string | null;
  trial_ends_at: Date;
  deletion_warned_at: Date | null;
}

// Trials over since before `endedBefore` not yet warned about their current
// end - never warned, or warned before the trial was extended.
export const getTrialsToWarnFromDB = async (endedBefore: Date): Promise<AbandonedTrial[]> => {
  const result = await db().query(
    `SELECT id, name, trial_ends_at, deletion_warned_at FROM companies
     WHERE subscription_status = 'TRIAL' AND trial_ends_at < $1 AND id <> $2
       AND (deletion_warned_at IS NULL OR deletion_warned_at < trial_ends_at)
     ORDER BY id`,
    [endedBefore, DEMO_COMPANY_ID]
  );
  return result.rows;
};

// Trials warned about their current end - the caller checks the date.
export const getWarnedTrialsFromDB = async (): Promise<AbandonedTrial[]> => {
  const result = await db().query(
    `SELECT id, name, trial_ends_at, deletion_warned_at FROM companies
     WHERE subscription_status = 'TRIAL' AND id <> $1
       AND deletion_warned_at IS NOT NULL AND deletion_warned_at > trial_ends_at
     ORDER BY id`,
    [DEMO_COMPANY_ID]
  );
  return result.rows;
};

// Right before deleting, in the deletion's own transaction, the company's row
// locked: is it still what the list said - a trial warned about its current
// end, or a signup never confirmed? An admin activating or extending it
// meanwhile (or the account confirmed) keeps it.
export const getWarnedTrialForDeletionFromDB = async (companyId: number): Promise<AbandonedTrial | null> => {
  const result = await db().query(
    `SELECT id, name, trial_ends_at, deletion_warned_at FROM companies
     WHERE id = $1 AND id <> $2 AND subscription_status = 'TRIAL'
       AND deletion_warned_at IS NOT NULL AND deletion_warned_at > trial_ends_at
     FOR UPDATE`,
    [companyId, DEMO_COMPANY_ID]
  );
  return result.rows[0] ?? null;
};

export const isUnconfirmedSignupForDeletionInDB = async (companyId: number, createdBefore: Date): Promise<boolean> => {
  const result = await db().query(
    `SELECT c.id FROM companies c
     WHERE c.id = $1 AND c.id <> $3 AND c.subscription_status = 'TRIAL'
       AND EXISTS (SELECT 1 FROM users u WHERE u.company_id = c.id)
       AND NOT EXISTS (SELECT 1 FROM users u WHERE u.company_id = c.id AND (u.email_verified_at IS NOT NULL OR u.created_at >= $2))
     FOR UPDATE`,
    [companyId, createdBefore, DEMO_COMPANY_ID]
  );
  return result.rows.length > 0;
};

export const markDeletionWarnedInDB = async (companyId: number, at: Date): Promise<void> => {
  await db().query("UPDATE companies SET deletion_warned_at = $1 WHERE id = $2", [at, companyId]);
};

export const getCompanyAdminsFromDB = async (companyId: number): Promise<{ email: string; language: Language }[]> => {
  const result = await db().query(
    "SELECT email, language FROM users WHERE company_id = $1 AND role = 'ADMIN' AND is_active = true ORDER BY id",
    [companyId]
  );
  return result.rows;
};
