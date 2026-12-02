import { db } from "../../shared/config/database";
import { hashToken } from "./refresh_token.repository";

// "Mot de passe oublié" links (041_add_password_reset_tokens.sql) - only the
// token's hash is stored, like a refresh token.

export const countResetTokensOfUserSinceInDB = async (user_id: number, minutes: number): Promise<number> => {
  const result = await db().query(
    `SELECT COUNT(*)::int AS count FROM password_reset_tokens
      WHERE user_id = $1 AND created_at > NOW() - make_interval(mins => $2)`,
    [user_id, minutes]
  );
  return result.rows[0].count;
};

// Every link of this user not used yet stops working - a newer one replaces
// them, a changed password ends them all.
export const useAllResetTokensOfUserInDB = async (user_id: number) => {
  await db().query(
    `UPDATE password_reset_tokens SET used_at = NOW() WHERE user_id = $1 AND used_at IS NULL`,
    [user_id]
  );
};

export const createResetTokenInDB = async (user_id: number, token: string, expires_at: Date) => {
  await db().query(
    `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at) VALUES ($1, $2, $3)`,
    [user_id, hashToken(token), expires_at]
  );
};

// Locked until the transaction ends - the same link sent twice at once is
// used only once.
export const getValidResetTokenForUpdateFromDB = async (token: string): Promise<{ id: number; user_id: number } | null> => {
  const result = await db().query(
    `SELECT id, user_id FROM password_reset_tokens
      WHERE token_hash = $1 AND used_at IS NULL AND expires_at > NOW()
      FOR UPDATE`,
    [hashToken(token)]
  );
  return result.rows[0] ?? null;
};
