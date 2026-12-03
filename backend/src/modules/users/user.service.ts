import { createUserDB, getUserByEmail, getUserByIdFromDB, getAllUsersWithCompanyFromDB, deleteUserDB, updateUserLanguageDB } from "./user.repository";
import { CreateUserData, Language, LANGUAGES, Role } from "./user.types";
import { addCompanyServ } from "../companies/company.service";
import { getCompanyByIdFromDB, setCompanySubscriptionInDB } from "../companies/company.repository";
import { trialEndFrom } from "../../shared/subscription/subscription";
import { revokeAllRefreshTokensOfUserInDB } from "../auth/refresh_token.repository";
import { createVerificationLinkServ, sendVerificationEmail } from "../auth/email_verification.service";
import { createStarterDataServ } from "../onboarding/onboarding.service";
import { recordTermsAcceptanceInDB } from "../companies/terms.repository";
import { LEGAL_TEXTS_VERSION } from "../../shared/legal/legal";
import { AppError, NotFoundError, ConflictError, ForbiddenError } from "../../shared/types/errors";
import { normalizeEmailAddress } from "../../shared/email/email-address";
import { TokenPayload } from "../../shared/middlewares/jwt.service";
import { withTransaction } from "../../shared/config/database";
import bcrypt from "bcrypt";

// bcrypt only ever looks at the first 72 bytes - anything past that would be
// silently ignored, so it's refused instead. The frontend asks for 8+ too,
// but that was the only place the rule existed. Also a new password set
// through "Mot de passe oublié" (password_reset.service.ts).
const PASSWORD_MIN_LENGTH = 8;
const PASSWORD_MAX_BYTES = 72;

export const assertValidPassword = (password: unknown) => {
  if (typeof password !== "string" || password.length < PASSWORD_MIN_LENGTH) {
    throw new AppError(`The password needs at least ${PASSWORD_MIN_LENGTH} characters`, 400);
  }
  if (Buffer.byteLength(password, "utf8") > PASSWORD_MAX_BYTES) {
    throw new AppError(`The password can't be longer than ${PASSWORD_MAX_BYTES} bytes`, 400);
  }
};

// Every company's accounts, with their company's name (platform admin only).
export const getAllUsers = async () => {
  return await getAllUsersWithCompanyFromDB();
};

// Any company's account (the platform admin's list), never a platform
// admin's own - not the caller's either. The account's sessions are revoked
// first, so a refresh token still sitting in the removed employee's browser
// can't mint one more access token (the rows themselves go with the user,
// see 005_cascade_user_deletion.sql).
export const deleteUserService = async (id: number) => {
  const user = await getUserByIdFromDB(id);
  if (!user) {
    throw new NotFoundError("User not found");
  }
  if (user.role === "PLATFORM_ADMIN") {
    throw new ConflictError("A platform admin's account can't be deleted here", "USER_IS_PLATFORM_ADMIN");
  }
  await revokeAllRefreshTokensOfUserInDB(id);
  return await deleteUserDB(id, user.company_id);
};

// POST /user serves two different flows on purpose:
// - actor === null: unauthenticated self-registration - creates a brand-new
//   company (named by `companyName`) and its first ADMIN, in one transaction.
//   It used to take the company_id of a company created by an earlier, separate
//   POST /company, which let anyone claim any company that had no user yet.
// - actor set: an authenticated PLATFORM_ADMIN adding an account to a company -
//   the body's company_id (Paramètres > Utilisateurs lists every company's
//   accounts, the form picks one; checked to exist) or else the token's own
//   (theirs, or an impersonated one), and the role is ADMIN or USER, never PLATFORM_ADMIN
//   (that one is only ever created by hand in the database). Deliberately
//   PLATFORM_ADMIN only, not ADMIN - user management was centralized there,
//   see user.routes.ts.
export const createUserService = async (userData: CreateUserData, actor: TokenPayload | null) => {
  assertValidPassword(userData.passwordHash);

  // One address, lowercase - never a list the confirmation e-mail would go to.
  const email = normalizeEmailAddress(userData.email);
  if (!email) {
    throw new AppError("A single valid e-mail address is required", 400, "EMAIL_INVALID");
  }
  userData = { ...userData, email };

  if (await getUserByEmail(userData.email)) {
    throw new ConflictError("Email already exists");
  }
  const passwordHash = await bcrypt.hash(userData.passwordHash, 10);

  if (actor) {
    if (actor.role !== "PLATFORM_ADMIN") {
      throw new ForbiddenError();
    }
    const role: Role = userData.role === "ADMIN" ? "ADMIN" : "USER";
    const companyId = userData.company_id == null ? actor.company_id : Number(userData.company_id);
    if (!Number.isInteger(companyId) || !(await getCompanyByIdFromDB(companyId))) {
      throw new NotFoundError("Company not found");
    }
    return await createUserDB({ ...userData, role, company_id: companyId, passwordHash });
  }

  const companyName = typeof userData.companyName === "string" ? userData.companyName.trim() : "";
  if (!companyName) {
    throw new AppError("A company name is required to register", 400);
  }
  // The signup form's checkbox - the terms, the privacy policy and the data
  // processing agreement, the version recorded with the company.
  if (userData.acceptTerms !== true) {
    throw new AppError("The terms must be accepted to register", 400, "TERMS_NOT_ACCEPTED");
  }

  const language: Language = LANGUAGES.includes(userData.language as Language) ? userData.language as Language : "FR";

  // The company, its admin (unconfirmed - can't log in yet) and the link
  // confirming its e-mail together; the e-mail itself once committed.
  const { user, token } = await withTransaction(async () => {
    const company = await addCompanyServ({
      name: companyName,
      email: null,
      phone: null,
      iban: null,
      street: null,
      postal_code: null,
      city: null,
      country: null,
      logo: null,
      vat_rate: 8.1,
      vat_number: null,
      website: null,
      bank_name: null,
      bank_account: null,
      qr_iban: null,
      payment_reference_type: "SCOR",
    });
    // A company signing up on its own starts a free trial (shared/subscription).
    await setCompanySubscriptionInDB(company.id, "TRIAL", trialEndFrom(new Date()));
    await recordTermsAcceptanceInDB(company.id, LEGAL_TEXTS_VERSION);
    // Something to start with - a starter catalog, a few sample clients and
    // documents dated from today (modules/onboarding).
    await createStarterDataServ(company.id, language);
    const user = await createUserDB({ ...userData, role: "ADMIN", company_id: company.id, passwordHash }, { language, unverified: true });
    return { user, token: await createVerificationLinkServ(user.id) };
  });
  sendVerificationEmail(user, language, token);
  return user;
};

// Self-only (see user.routes.ts) - the acting user's own id, never a body/param id.
export const updateUserLanguageServ = async (userId: number, language: Language) => {
  const user = await updateUserLanguageDB(userId, language);
  if (!user) {
    throw new NotFoundError("User not found");
  }
  return user;
};
