import { randomUUID } from "crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { db } from "../shared/config/database";
import { api, auth, createCompany, createCompanyWithAdmin, createUser, login, PASSWORD } from "./helpers";

// Paramètres > Utilisateurs: the platform admin sees, creates and deletes the
// accounts of every company - no one else.
describe("managing every company's accounts", () => {
  let platformToken: string;
  let platformCompanyId: number;
  let platformUserId: number;

  beforeAll(async () => {
    platformCompanyId = await createCompany();
    const email = await createUser(platformCompanyId, "PLATFORM_ADMIN");
    platformToken = await login(email);
    platformUserId = (await db().query("SELECT id FROM users WHERE email = $1", [email])).rows[0].id;
  });

  const newAccount = (body: Record<string, unknown>) => api().post("/user").set(auth(platformToken)).send({
    email: `account-${randomUUID()}@test.docky.ch`, passwordHash: PASSWORD, firstname: "Anna", lastname: "Muster", ...body,
  });

  it("lists every company's accounts with their company's name", async () => {
    const a = await createCompanyWithAdmin();
    const b = await createCompanyWithAdmin();
    const users = (await api().get("/user").set(auth(platformToken)).expect(200)).body;
    const names = (await db().query("SELECT id, name FROM companies WHERE id = ANY($1)", [[a.companyId, b.companyId]])).rows;
    for (const { email, companyId } of [a, b]) {
      const listed = users.find((user: { email: string }) => user.email === email);
      expect(listed.company_name).toBe(names.find(row => row.id === companyId).name);
      expect(listed.password_hash).toBeUndefined();
    }
  });

  it("creates an account in the company picked, logging in at once", async () => {
    const { companyId } = await createCompanyWithAdmin();
    const created = (await newAccount({ company_id: companyId, role: "ADMIN" }).expect(200)).body;
    expect(created).toMatchObject({ company_id: companyId, role: "ADMIN" });
    await login(created.email);

    const own = (await newAccount({}).expect(200)).body;
    expect(own.company_id).toBe(platformCompanyId);
    await newAccount({ company_id: 999_999 }).expect(404);
    expect((await newAccount({ company_id: companyId, role: "PLATFORM_ADMIN" }).expect(200)).body.role).toBe("USER");
  });

  it("deletes any company's account, never a platform admin's", async () => {
    const { companyId } = await createCompanyWithAdmin();
    const employee = (await newAccount({ company_id: companyId }).expect(200)).body;
    await api().delete(`/user/${employee.id}`).set(auth(platformToken)).expect(200);
    await api().post("/auth/login").send({ email: employee.email, passwordHash: PASSWORD }).expect(401);

    const refused = await api().delete(`/user/${platformUserId}`).set(auth(platformToken)).expect(409);
    expect(refused.body.code).toBe("USER_IS_PLATFORM_ADMIN");
    await api().delete("/user/999999").set(auth(platformToken)).expect(404);
  });

  it("is the platform admin's alone", async () => {
    const { companyId, token } = await createCompanyWithAdmin();
    await api().get("/user").set(auth(token)).expect(403);
    const employee = (await newAccount({ company_id: companyId }).expect(200)).body;
    await api().delete(`/user/${employee.id}`).set(auth(token)).expect(403);
    await api().post("/user").set(auth(token)).send({
      email: `x-${randomUUID()}@test.docky.ch`, passwordHash: PASSWORD, firstname: "A", lastname: "B", company_id: companyId,
    }).expect(403);
  });
});
