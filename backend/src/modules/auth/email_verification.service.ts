import crypto from "crypto";
import { getUserByEmail, getActiveUserByIdFromDB, markUserEmailVerifiedInDB } from "../users/user.repository";
import { Language } from "../users/user.types";
import {
  countVerificationTokensOfUserSinceInDB,
  createVerificationTokenInDB,
  getValidVerificationTokenForUpdateFromDB,
  useAllVerificationTokensOfUserInDB,
} from "./email_verification.repository";
import { buildVerificationEmail, verifyLinkFor, VERIFY_LINK_TTL_HOURS } from "./email-verification.email";
import { sendEmail } from "../../shared/email/email";
import { withTransaction } from "../../shared/config/database";
import { AppError } from "../../shared/types/errors";
import { normalizeEmailAddress } from "../../shared/email/email-address";
import { recordServerErrorServ } from "../error-log/error_log.service";

// At most this many links an hour for one account, whoever asks - on top of
// the per-IP rate limit (the registration itself sends the first one).
const MAX_LINKS_PER_HOUR = 3;

// A new link for this account, the older ones ended - inside the caller's
// transaction when there is one (a registration: the account, its company
// and its first link together).
export const createVerificationLinkServ = async (userId: number): Promise<string> => {
  const token = crypto.randomBytes(32).toString("base64url");
  await useAllVerificationTokensOfUserInDB(userId);
  await createVerificationTokenInDB(userId, token, new Date(Date.now() + VERIFY_LINK_TTL_HOURS * 3_600_000));
  return token;
};

// Fire-and-forget: a registration doesn't fail because the SMTP server is
// slow or down - the user can ask for the e-mail again from the login page.
// A failure is recorded (Paramètres > Erreurs, Discord): left unseen, every
// new account would stay stuck before its first login.
export const sendVerificationEmail = (user: { id: number; company_id: number; email: string }, language: Language, token: string): void => {
  sendEmail(buildVerificationEmail(user.email, language, verifyLinkFor(token)))
    .catch(err => void recordServerErrorServ(err, { location: "e-mail confirmation", company_id: user.company_id, user_id: user.id }));
};

// "Renvoyer l'e-mail" (login page, the registration's own confirmation): the
// same 204 whatever the e-mail - nothing told about who has an account, or
// whether it's confirmed already.
export const resendVerificationServ = async (email: unknown): Promise<void> => {
  if (typeof email !== "string" || email.trim() === "") {
    throw new AppError("An e-mail is required", 400);
  }
  // Not one address: no account can have it - the same 204.
  const address = normalizeEmailAddress(email);
  if (!address) {
    return;
  }
  const user = await getUserByEmail(address);
  if (!user || user.is_active === false || user.email_verified_at) {
    return;
  }
  if (await countVerificationTokensOfUserSinceInDB(user.id, 60) >= MAX_LINKS_PER_HOUR) {
    return;
  }
  const token = await withTransaction(() => createVerificationLinkServ(user.id));
  sendVerificationEmail(user, user.language, token);
};

const invalidLink = () => new AppError("This confirmation link is invalid, used or expired", 400, "VERIFY_LINK_INVALID");

// The link from the e-mail: the address is confirmed, the account can log in.
export const verifyEmailServ = async (token: unknown): Promise<void> => {
  if (typeof token !== "string" || token === "") {
    throw invalidLink();
  }
  await withTransaction(async () => {
    const link = await getValidVerificationTokenForUpdateFromDB(token);
    if (!link || !(await getActiveUserByIdFromDB(link.user_id))) {
      throw invalidLink();
    }
    await markUserEmailVerifiedInDB(link.user_id);
    await useAllVerificationTokensOfUserInDB(link.user_id);
  });
};
