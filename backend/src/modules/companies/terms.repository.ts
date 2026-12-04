import { db } from "../../shared/config/database";

// A company signing up accepted this version of the legal texts, now
// (046_add_company_terms_acceptance.sql).
export const recordTermsAcceptanceInDB = async (companyId: number, version: string): Promise<void> => {
  await db().query(
    "UPDATE companies SET terms_accepted_version = $1, terms_accepted_at = now() WHERE id = $2",
    [version, companyId]
  );
};
