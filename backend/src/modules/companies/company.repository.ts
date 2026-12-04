import { db } from "../../shared/config/database";
import { Company } from "./company.types";
import { Subscription, SubscriptionStatus } from "../../shared/subscription/subscription";

export const getCompaniesFromDB = async () => {
  const result = await db().query("SELECT * FROM companies");
  return result.rows;
};

export const getCompanyByIdFromDB = async (id: number) => {
  const result = await db().query("SELECT * FROM companies where id = $1", [id]);
  return result.rows[0] ?? null;
};

// Only its subscription - read on every write request (auth.middleware.ts).
export const getCompanySubscriptionFromDB = async (id: number): Promise<Subscription | null> => {
  const result = await db().query("SELECT subscription_status, trial_ends_at FROM companies WHERE id = $1", [id]);
  return result.rows[0] ?? null;
};

// A trial (until `trial_ends_at`) or a paying company (no end).
export const setCompanySubscriptionInDB = async (id: number, status: SubscriptionStatus, trial_ends_at: Date | null): Promise<Company | null> => {
  const result = await db().query(
    "UPDATE companies SET subscription_status = $1, trial_ends_at = $2 WHERE id = $3 RETURNING *",
    [status, status === "TRIAL" ? trial_ends_at : null, id]
  );
  return result.rows[0] ?? null;
};

// The columns a request may write - logo never is: a storage key, set only by
// its own upload route with a key it builds (a key sent by hand could point
// at another company's file - a private project attachment embedded in this
// company's PDFs). A new company starts without one. How its documents look
// is its templates' (modules/templates).
const COLUMNS = [
  "name", "email", "phone", "iban", "street", "postal_code", "city", "country", "vat_rate", "vat_number",
  "website", "bank_name", "bank_account", "qr_iban", "payment_reference_type",
] as const;

const valuesOf = (company: Omit<Company, "id">) => [
  company.name, company.email, company.phone, company.iban, company.street, company.postal_code, company.city,
  company.country, company.vat_rate, company.vat_number, company.website ?? null, company.bank_name ?? null,
  company.bank_account ?? null, company.qr_iban ?? null, company.payment_reference_type ?? "SCOR",
];

export const createCompanyInDB = async (company: Omit<Company, "id">): Promise<Company> => {
    const result = await db().query(
      `INSERT INTO companies (${COLUMNS.join(", ")}) VALUES (${COLUMNS.map((_, i) => "$" + (i + 1)).join(", ")}) RETURNING *`,
      valuesOf(company)
    );
    return result.rows[0];
};

export const updateCompanyInDB = async (id: number, company: Omit<Company, "id">): Promise<Company> => {
    const result = await db().query(
      `UPDATE companies SET ${COLUMNS.map((column, i) => column + " = $" + (i + 2)).join(", ")} WHERE id = $1 RETURNING *`,
      [id, ...valuesOf(company)]
    );
    return result.rows[0] ?? null;
};

export const updateCompanyLogoInDB = async (id: number, logo: string | null) => {
    const result = await db().query(
        "UPDATE companies SET logo = $1 WHERE id = $2 RETURNING *",
        [logo, id]
    );
    return result.rows[0] ?? null;
};

// True when one of the company's accounts is a platform admin's - such a
// company is never deleted (deleteCompanyServ): it would take the platform
// admin's own login with it.
export const companyHasPlatformAdminInDB = async (company_id: number): Promise<boolean> => {
  const result = await db().query(
    `SELECT EXISTS (SELECT 1 FROM users WHERE company_id = $1 AND role = 'PLATFORM_ADMIN') AS found`,
    [company_id]
  );
  return result.rows[0].found;
};

// Everything one company owns, the company itself last - in the order the
// foreign keys need (a chantier before its quote, documents before the
// clients, addresses, resources and templates they point at). A document's
// sections, lines and reminders go with it (ON DELETE CASCADE), and so do a
// user's sessions and e-mailed links. Its users' login history goes too:
// it holds their e-mail addresses. Run inside a transaction
// (deleteCompanyServ). Its stored files are deleted apart (MinIO).
export const deleteCompanyAndDataInDB = async (company_id: number): Promise<boolean> => {
  const statements = [
    "DELETE FROM project_attachments WHERE company_id = $1",
    "DELETE FROM projects WHERE company_id = $1",
    "DELETE FROM document_emails WHERE company_id = $1",
    "DELETE FROM documents WHERE company_id = $1",
    "DELETE FROM addresses WHERE company_id = $1",
    "DELETE FROM clients WHERE company_id = $1",
    "DELETE FROM resources WHERE company_id = $1",
    "DELETE FROM resource_units WHERE company_id = $1",
    "DELETE FROM templates WHERE company_id = $1",
    "DELETE FROM calendar_notes WHERE company_id = $1",
    "DELETE FROM numbering WHERE company_id = $1",
    "DELETE FROM employee_permissions WHERE company_id = $1",
    "DELETE FROM reminder_settings WHERE company_id = $1",
    "DELETE FROM login_history WHERE user_id IN (SELECT id FROM users WHERE company_id = $1)",
    "DELETE FROM users WHERE company_id = $1",
  ];
  for (const statement of statements) {
    await db().query(statement, [company_id]);
  }
  const result = await db().query("DELETE FROM companies WHERE id = $1", [company_id]);
  return (result.rowCount ?? 0) > 0;
};
