import crypto from "crypto";
import bcrypt from "bcrypt";
import { getUserByEmail, getActiveUserByIdFromDB, updateUserPasswordInDB } from "../users/user.repository";
import { assertValidPassword } from "../users/user.service";
import { revokeAllRefreshTokensOfUserInDB } from "./refresh_token.repository";
import {
  countResetTokensOfUserSinceInDB,
  createResetTokenInDB,
  getValidResetTokenForUpdateFromDB,
  useAllResetTokensOfUserInDB,
} from "./password_reset.repository";
import { buildPasswordResetEmail, resetLinkFor, RESET_LINK_TTL_MINUTES } from "./password-reset.email";
import { sendEmail } from "../../shared/email/email";
import { withTransaction } from "../../shared/config/database";
import { AppError } from "../../shared/types/errors";
import { normalizeEmailAddress } from "../../shared/email/email-address";
import { recordServerErrorServ } from "../error-log/error_log.service";

// At most this many links an hour for one account, whoever asks and from
// wherever - on top of the per-IP rate limit, so nobody can flood someone's
// mailbox from many addresses.
const MAX_LINKS_PER_HOUR = 3;

// "Mot de passe oublié": e-mails a one-time link to that account. Answers
// the same whether the e-mail has an account or not (the controller's 204) -
// never a way to find out who uses Docky. The e-mail is sent in the
// background: waiting for the SMTP server would make an existing account
// answer measurably slower than an unknown one.
export const requestPasswordResetServ = async (email: unknown): Promise<void> => {
  if (typeof email !== "string" || email.trim() === "") {
    throw new AppError("An e-mail is required", 400);
  }
  // Not one address: no account can have it - the same 204.
  const address = normalizeEmailAddress(email);
  if (!address) {
    return;
  }
  const user = await getUserByEmail(address);
  if (!user || user.is_active === false) {
    return;
  }
  if (await countResetTokensOfUserSinceInDB(user.id, 60) >= MAX_LINKS_PER_HOUR) {
    return;
  }

  const token = crypto.randomBytes(32).toString("base64url");
  await withTransaction(async () => {
    await useAllResetTokensOfUserInDB(user.id);
    await createResetTokenInDB(user.id, token, new Date(Date.now() + RESET_LINK_TTL_MINUTES * 60_000));
  });

  sendEmail(buildPasswordResetEmail(user.email, user.language, resetLinkFor(token)))
    // Recorded (Paramètres > Erreurs, Discord) - never left unseen.
    .catch(err => void recordServerErrorServ(err, { location: "password reset e-mail", company_id: user.company_id, user_id: user.id }));
};

const invalidLink = () => new AppError("This reset link is invalid, used or expired", 400, "RESET_LINK_INVALID");

// The new password, through a link from the e-mail. Ends every session of
// that account (someone who knew the old password is logged out) and every
// other link it was sent.
export const resetPasswordServ = async (token: unknown, password: unknown): Promise<void> => {
  if (typeof token !== "string" || token === "") {
    throw invalidLink();
  }
  assertValidPassword(password);
  const passwordHash = await bcrypt.hash(password as string, 10);

  await withTransaction(async () => {
    const link = await getValidResetTokenForUpdateFromDB(token);
    // A deactivated account: its links stop working too.
    if (!link || !(await getActiveUserByIdFromDB(link.user_id))) {
      throw invalidLink();
    }
    await updateUserPasswordInDB(link.user_id, passwordHash);
    await useAllResetTokensOfUserInDB(link.user_id);
    await revokeAllRefreshTokensOfUserInDB(link.user_id);
  });
};
