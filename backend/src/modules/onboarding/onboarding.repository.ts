import { db } from "../../shared/config/database";

// The sample clients a self-registered company starts with
// (045_add_client_is_sample.sql) - everything tied to them is sample data.

export const markSampleClientsInDB = async (company_id: number, client_ids: number[]) => {
  await db().query(
    `UPDATE clients SET is_sample = true WHERE company_id = $1 AND id = ANY($2::int[])`,
    [company_id, client_ids]
  );
};

export const hasSampleDataInDB = async (company_id: number): Promise<boolean> => {
  const result = await db().query(
    `SELECT EXISTS (SELECT 1 FROM clients WHERE company_id = $1 AND is_sample) AS found`,
    [company_id]
  );
  return result.rows[0].found;
};

// The sample clients and everything made for them - their chantiers (their
// attachments cascade), their quotes, invoices and chantier documents (with
// their sections, lines and reminders, cascading), their addresses - in the
// foreign keys' order. Returns the chantiers deleted, whose stored files go
// next (onboarding.service.ts). Run inside a transaction.
export const deleteSampleDataInDB = async (company_id: number): Promise<number[]> => {
  const samples = "(SELECT id FROM clients WHERE company_id = $1 AND is_sample)";
  const projects = await db().query(
    `DELETE FROM projects WHERE company_id = $1 AND client_id IN ${samples} RETURNING id`,
    [company_id]
  );
  await db().query(`DELETE FROM documents WHERE company_id = $1 AND client_id IN ${samples}`, [company_id]);
  await db().query(`DELETE FROM addresses WHERE company_id = $1 AND client_id IN ${samples}`, [company_id]);
  await db().query(`DELETE FROM clients WHERE company_id = $1 AND is_sample`, [company_id]);
  return projects.rows.map(row => row.id);
};
