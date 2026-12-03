import { randomUUID } from "crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { db } from "../shared/config/database";
import { outbox } from "../shared/email/email";
import {
  api, auth, createClient, createCompany, createCompanyWithAdmin, createDocument, createResource,
  createUser, login, saveContent, sectionOf,
} from "./helpers";

// The platform admin deletes a company for good: every row it owns, in every
// table, its accounts included - and nothing of any other company.
describe("deleting a company", () => {
  let platformToken: string;

  beforeAll(async () => {
    platformToken = await login(await createUser(await createCompany(), "PLATFORM_ADMIN"));
  });

  const deleteCompany = (id: number, token = platformToken) => api().delete(`/company/${id}`).set(auth(token));

  // Every table with a company_id column, read from the schema itself - a
  // table added later is checked without anyone thinking of it.
  const rowsLeftOf = async (companyId: number) => {
    const { rows: tables } = await db().query(
      `SELECT table_name FROM information_schema.columns
        WHERE table_schema = 'public' AND column_name = 'company_id'`
    );
    const left: Record<string, number> = {};
    for (const { table_name } of tables) {
      const { rows } = await db().query(`SELECT COUNT(*)::int AS count FROM "${table_name}" WHERE company_id = $1`, [companyId]);
      if (rows[0].count > 0) {
        left[table_name] = rows[0].count;
      }
    }
    return left;
  };

  // A company that signed up on its own and used Docky: a client, a
  // resource, a quote accepted into a chantier, an invoice, settings, a note.
  const usedCompany = async () => {
    const email = `delete-${randomUUID()}@test.docky.ch`;
    const created = await api().post("/user").set("X-Forwarded-For", "10.2.0.1")
      .send({ email, passwordHash: "delete-password-123", acceptTerms: true, companyName: "Delete Sàrl" }).expect(200);
    const link = outbox.filter(sent => sent.to === email).at(-1)!.text;
    await api().post("/auth/verify-email").send({ token: decodeURIComponent(/verify-email\?token=([^\s"&]+)/.exec(link)![1]) }).expect(204);
    const token = await login(email, "delete-password-123");
    const companyId: number = created.body.company_id;

    const clientId = (await createClient(token)).id;
    const resourceId = (await createResource(token)).id;
    const quote = await createDocument(token, "QUOTE", clientId);
    await saveContent(token, quote.id, [sectionOf("Façade", [{ label: "Peinture", quantity: 2, unit_price: 50, resource_id: resourceId }])]).expect(200);
    await api().post(`/document/${quote.id}/accept`).set(auth(token)).expect(200);
    await createDocument(token, "INVOICE", clientId);
    await db().query(
      "INSERT INTO calendar_notes (company_id, title, date_start, date_end) VALUES ($1, 'Note', NOW(), NOW())", [companyId]
    );
    await db().query("INSERT INTO employee_permissions (company_id, permissions) VALUES ($1, '{}')", [companyId]);
    await db().query("INSERT INTO reminder_settings (company_id, levels) VALUES ($1, '[]')", [companyId]);
    return { companyId, email, token };
  };

  it("deletes everything it owns, its accounts included", async () => {
    const { companyId, email, token } = await usedCompany();
    expect(Object.keys(await rowsLeftOf(companyId)).length).toBeGreaterThan(5);

    await deleteCompany(companyId).expect(204);

    expect(await rowsLeftOf(companyId)).toEqual({});
    const { rows: users } = await db().query("SELECT 1 FROM users WHERE email = $1", [email]);
    expect(users).toHaveLength(0);
    const { rows: history } = await db().query("SELECT 1 FROM login_history WHERE email = $1", [email]);
    expect(history).toHaveLength(0);
    await api().get(`/company/${companyId}`).set(auth(platformToken)).expect(404);
    await api().post("/auth/login").send({ email, passwordHash: "delete-password-123" }).expect(401);
    // Its access token still verifies until it expires (5h): reading finds
    // nothing left, writing is refused.
    expect((await api().get("/client").set(auth(token)).expect(200)).body).toEqual([]);
    await api().post("/client").set(auth(token)).send({ type: "INDIVIDUAL", last_name: "Muster" }).expect(401);
  });

  it("leaves every other company as it was", async () => {
    const other = await createCompanyWithAdmin();
    await createClient(other.token);
    const before = await rowsLeftOf(other.companyId);

    const { companyId } = await usedCompany();
    await deleteCompany(companyId).expect(204);

    expect(await rowsLeftOf(other.companyId)).toEqual(before);
  });

  it("never deletes the public demo company", async () => {
    const refused = await deleteCompany(2).expect(409);
    expect(refused.body.code).toBe("COMPANY_IS_DEMO");
    await api().get("/company/2").set(auth(platformToken)).expect(200);
  });

  it("never deletes a company holding a platform admin's account", async () => {
    const companyId = await createCompany();
    await createUser(companyId, "PLATFORM_ADMIN");
    const refused = await deleteCompany(companyId).expect(409);
    expect(refused.body.code).toBe("COMPANY_HAS_PLATFORM_ADMIN");
    await api().get(`/company/${companyId}`).set(auth(platformToken)).expect(200);
  });

  it("is the platform admin's alone, and an unknown company is not found", async () => {
    const { companyId, token } = await createCompanyWithAdmin();
    await deleteCompany(companyId, token).expect(403);
    await api().get(`/company/${companyId}`).set(auth(platformToken)).expect(200);
    await deleteCompany(999_999).expect(404);
  });
});
