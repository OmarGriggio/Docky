import { Company } from "./company.types";
import { isQrIban, isValidIban, isValidSwissIban } from "../../pdf/swiss-qr-bill/payment-reference";
import { companyHasPlatformAdminInDB, createCompanyInDB, deleteCompanyAndDataInDB, getCompanyByIdFromDB, getCompaniesFromDB, setCompanySubscriptionInDB, updateCompanyInDB, updateCompanyLogoInDB } from "./company.repository";
import { Subscription, withSubscriptionState } from "../../shared/subscription/subscription";
import { AppError, ConflictError, NotFoundError } from "../../shared/types/errors";
import { createPlaceholderClientInDB } from "../clients/client.repository";
import { withTransaction } from "../../shared/config/database";
import { createStarterTemplateServ } from "../templates/template.service";
import { deleteFilesWithPrefixServ } from "../../shared/storage/storage.service";
import { recordServerErrorServ } from "../error-log/error_log.service";
import { hasSampleDataInDB } from "../onboarding/onboarding.repository";

export const getAllCompaniesServ = async () => {
  const now = new Date();
  return (await getCompaniesFromDB()).map((company: Company & Subscription) => withSubscriptionState(company, now));
};

/**
 * A company switched to paying (ACTIVE) or given a trial until a day - the
 * platform admin's, by hand until payments are online. Anything else is a
 * 400.
 */
export const setCompanySubscriptionServ = async (id: number, body: { status?: unknown; trial_ends_at?: unknown }) => {
  const invalid = () => new AppError("A subscription is ACTIVE, or TRIAL with a trial_ends_at date", 400, "SUBSCRIPTION_INVALID");
  let trialEnd: Date | null = null;
  if (body.status === "TRIAL") {
    trialEnd = typeof body.trial_ends_at === "string" ? new Date(body.trial_ends_at) : new Date(NaN);
    if (isNaN(trialEnd.getTime())) {
      throw invalid();
    }
  } else if (body.status !== "ACTIVE") {
    throw invalid();
  }
  const company = await setCompanySubscriptionInDB(id, body.status, trialEnd);
  if (!company) {
    throw new NotFoundError("Company not found");
  }
  return withSubscriptionState(company as Company & Subscription, new Date());
};

/** A company as its own page shows it - with where its trial stands. */
// GET /company/:id: the company, its subscription's state, and whether it
// still has its sample data (modules/onboarding - the dashboard offers to
// delete it).
export const getCompanyWithSubscriptionServ = async (id: number) => {
  const company = withSubscriptionState((await getCompanyByIdServ(id)) as Company & Subscription, new Date());
  return { ...company, has_sample_data: await hasSampleDataInDB(id) };
};

export const getCompanyByIdServ = async (id: number): Promise<Company> => {
  const company = await getCompanyByIdFromDB(id);
  if (!company) {
    throw new NotFoundError("Company not found");
  }
  return company;
};

// Every company starts with its "Non défini" placeholder client (see
// client.types.ts) and its "Standard" template (modules/templates) - created
// together, so none ever exists without them.
export const addCompanyServ = async (companyData: Omit<Company, "id">) => {
  return await withTransaction(async () => {
    const company = await createCompanyInDB(normalizeCompanyData(companyData));
    await createPlaceholderClientInDB(company.id);
    await createStarterTemplateServ(company.id);
    return company;
  });
};

// Each text column's own VARCHAR length (000_base.sql, 009) - a longer
// value is a clear 400 here rather than Postgres' "value too long" as a 500.
// The postcode and town are held to the QR-bill's own (16 and 35): every
// invoice prints them as its creditor's address.
const MAX_LENGTHS: Partial<Record<keyof Company, number>> = {
  name: 100,
  email: 255,
  phone: 50,
  iban: 22,
  street: 100,
  postal_code: 16,
  city: 35,
  country: 100,
  vat_number: 20,
  website: 255,
  bank_name: 100,
  bank_account: 50,
};

// A QR-IBAN or nothing - stored without spaces, uppercase. An ordinary IBAN
// typed there would make every invoice's QR-bill invalid (a QR reference
// needs a QR-IBAN): a 400.
const normalizeQrIban = (value: unknown): string | null => {
  if (value !== null && value !== undefined && typeof value !== "string") {
    throw new AppError("qr_iban must be a QR-IBAN", 400);
  }
  const iban = value?.replace(/\s+/g, "").toUpperCase() || null;
  if (iban !== null && !(isQrIban(iban) && isValidIban(iban))) {
    throw new AppError("qr_iban must be a valid QR-IBAN (CH or LI, institution id 30000-31999)", 400, "QR_IBAN_INVALID");
  }
  return iban;
};

// The company's IBAN - the one its QR-bills are paid to: a Swiss or
// Liechtenstein one whose check digits are right, or nothing. Stored without
// spaces, uppercase - typed with its spaces ("CH93 0076 2011 ...", 26
// characters) it would otherwise overflow the column's 22.
const normalizeIban = (value: unknown): string | null => {
  if (value !== null && value !== undefined && typeof value !== "string") {
    throw new AppError("iban must be an IBAN", 400, "IBAN_INVALID");
  }
  const iban = value?.replace(/\s+/g, "").toUpperCase() || null;
  if (iban !== null && !isValidSwissIban(iban)) {
    throw new AppError("iban must be a valid Swiss or Liechtenstein IBAN (21 characters)", 400, "IBAN_INVALID");
  }
  return iban;
};

const normalizeCompanyData = (companyData: Omit<Company, "id">): Omit<Company, "id"> => {
  // A QR-IBAN goes in its own field. In the ordinary one, every invoice sent
  // with a creditor reference or none (paid to that IBAN) would stop being
  // printable - those can only go to an ordinary IBAN.
  if (typeof companyData.iban === "string" && isQrIban(companyData.iban.replace(/\s+/g, "").toUpperCase())) {
    throw new AppError("iban is a QR-IBAN - it goes in qr_iban", 400, "IBAN_IS_QR_IBAN");
  }
  companyData = { ...companyData, iban: normalizeIban(companyData.iban) };

  for (const [field, max] of Object.entries(MAX_LENGTHS)) {
    const value = companyData[field as keyof Omit<Company, "id">];
    if (typeof value === "string" && value.length > max) {
      throw new AppError(`${field} must be ${max} characters or fewer`, 400);
    }
  }

  return {
    ...companyData,
    qr_iban: normalizeQrIban(companyData.qr_iban),
    // Anything but "NONE" is the default, a creditor reference.
    payment_reference_type: companyData.payment_reference_type === "NONE" ? "NONE" : "SCOR",
  };
};

// A field the request leaves out keeps its current value - only one sent
// (null included) changes. A page still on an older version (cached by the
// PWA right after a release) doesn't know a column added since, and would
// otherwise wipe it (a QR-IBAN) on every save of the profile.
export const updateCompanyServ = async (id: number, companyData: Omit<Company, "id">): Promise<Company> => {
  const current = await getCompanyByIdFromDB(id);
  if (!current) {
    throw new NotFoundError("Company not found");
  }
  const sent = Object.fromEntries(Object.entries(companyData ?? {}).filter(([, value]) => value !== undefined));
  const company = await updateCompanyInDB(id, normalizeCompanyData({ ...current, ...sent }));
  if (!company) {
    throw new NotFoundError("Company not found");
  }
  return company;
};

export const updateCompanyLogoServ = async (id: number, logo: string | null): Promise<Company> => {
  const company = await updateCompanyLogoInDB(id, logo);
  if (!company) {
    throw new NotFoundError("Company not found");
  }
  return company;
};

// Deletes a company for good - every client, document, chantier, resource,
// template, setting and account of it, then its stored files (logo, header
// image, attachments). The platform admin only (company.routes.ts), and
// never a company holding a platform admin's account. Not "archive instead
// of delete": this is for a trial nobody kept, a test, or a company asking
// for its data to be erased.
// The public demo company (zz_migrations/001_data.sql's company 2): the
// login page's "Essayer la démo" logs into it, and the weekly reset
// (scripts/reset-demo-company.sql) re-fills it under that id - never deleted.
export const DEMO_COMPANY_ID = 2;

export const deleteCompanyServ = async (id: number) => {
  if (!(await getCompanyByIdFromDB(id))) {
    throw new NotFoundError("Company not found");
  }
  if (id === DEMO_COMPANY_ID) {
    throw new ConflictError("The demo company can't be deleted", "COMPANY_IS_DEMO");
  }
  if (await companyHasPlatformAdminInDB(id)) {
    throw new ConflictError("A company holding a platform admin's account can't be deleted", "COMPANY_HAS_PLATFORM_ADMIN");
  }
  await withTransaction(() => deleteCompanyAndDataInDB(id));
  // Once the rows are gone - a failure here leaves orphan files, never a
  // half-deleted company. Recorded (Paramètres > Erreurs, Discord), not
  // thrown: the deletion itself is done.
  deleteFilesWithPrefixServ(`companies/${id}/`)
    .catch(err => void recordServerErrorServ(err, { location: `company ${id} deletion: its files`, company_id: null, user_id: null }));
};
