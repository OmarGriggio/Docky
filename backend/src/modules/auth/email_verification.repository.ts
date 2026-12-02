import { db } from "../../shared/config/database";
import { hashToken } from "./refresh_token.repository";

// The links confirming a new account's e-mail (043_add_email_verification_tokens.sql)
// - only the token's hash is stored, like a password reset link.

export const countVerificationTokensOfUserSinceInDB = async (user_id: number, minutes: number): Promise<number> => {
  const result = await db().query(
    `SELECT COUNT(*)::int AS count FROM email_verification_tokens
      WHERE user_id = $1 AND created_at > NOW() - make_interval(mins => $2)`,
    [user_id, minutes]
  );
  return result.rows[0].count;
};

// Every link of this user not used yet stops working - a newer one replaces
// them, a confirmed address ends them all.
export const useAllVerificationTokensOfUserInDB = async (user_id: number) => {
  await db().query(
    `UPDATE email_verification_tokens SET used_at = NOW() WHERE user_id = $1 AND used_at IS NULL`,
    [user_id]
  );
};

export const createVerificationTokenInDB = async (user_id: number, token: string, expires_at: Date) => {
  await db().query(
    `INSERT INTO email_verification_tokens (user_id, token_hash, expires_at) VALUES ($1, $2, $3)`,
    [user_id, hashToken(token), expires_at]
  );
};

// Locked until the transaction ends - the same link opened twice at once
// confirms once.
export const getValidVerificationTokenForUpdateFromDB = async (token: string): Promise<{ id: number; user_id: number } | null> => {
  const result = await db().query(
    `SELECT id, user_id FROM email_verification_tokens
      WHERE token_hash = $1 AND used_at IS NULL AND expires_at > NOW()
      FOR UPDATE`,
    [hashToken(token)]
  );
  return result.rows[0] ?? null;
};
