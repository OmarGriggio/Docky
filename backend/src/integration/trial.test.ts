import { randomUUID } from "crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { db } from "../shared/config/database";
import { outbox } from "../shared/email/email";
import { api, auth, createClient, createCompany, createCompanyWithAdmin, createUser, login } from "./helpers";

// A company that signs up on its own gets a free trial; once it's over the
// company is read-only - every read still works, every write is a 402 -
// until the platform admin switches it to paying (or extends the trial).
describe("a company's free trial", () => {
  const endTrial = (companyId: number) =>
    db().query("UPDATE companies SET subscription_status = 'TRIAL', trial_ends_at = now() - interval '1 minute' WHERE id = $1", [companyId]);

  it("starts when a company signs up on its own, 30 days long, with a starter catalog in its language", async () => {
    const email = `trial-${randomUUID()}@test.docky.ch`;
    const created = await api().post("/user").send({ email, passwordHash: "trial-password-123", acceptTerms: true, companyName: "Trial Sàrl", language: "EN" }).expect(200);
    // Its e-mail confirmed first (email-verification.test.ts).
    const link = outbox.filter(sent => sent.to === email).at(-1)!.text;
    const verifyToken = decodeURIComponent(/verify-email\?token=([^\s"&]+)/.exec(link)![1]);
    await api().post("/auth/verify-email").send({ token: verifyToken }).expect(204);
    const token = await login(email, "trial-password-123");
    const company = (await api().get(`/company/${created.body.company_id}`).set(auth(token)).expect(200)).body;
    expect(company).toMatchObject({ subscription_status: "TRIAL", trial_expired: false, trial_days_left: 30 });

    // A few generic lines to start a first quote with (starter-catalog.ts),
    // numbered like any resource, their units in the list.
    const resources = (await api().get("/resource").set(auth(token)).expect(200)).body;
    expect(resources.length).toBe(5);
    expect(resources.map((resource: { name: string }) => resource.name)).toContain("Skilled labour");
    expect(resources.every((resource: { code: string | null }) => resource.code)).toBe(true);
    const units = (await api().get("/resource-unit").set(auth(token)).expect(200)).body;
    expect(units.map((unit: { label: string }) => unit.label).sort()).toEqual(["Flat rate", "Hour"]);
  });

  it("gives no starter catalog to a company the platform admin makes", async () => {
    const { token } = await createCompanyWithAdmin();
    expect((await api().get("/resource").set(auth(token)).expect(200)).body).toHaveLength(0);
  });

  it("leaves every existing or admin-made company paying", async () => {
    const { companyId, token } = await createCompanyWithAdmin();
    const company = (await api().get(`/company/${companyId}`).set(auth(token)).expect(200)).body;
    expect(company).toMatchObject({ subscription_status: "ACTIVE", trial_ends_at: null, trial_expired: false, trial_days_left: null });
  });

  describe("once over", () => {
    let companyId: number;
    let token: string;
    let clientId: number;

    beforeAll(async () => {
      ({ companyId, token } = await createCompanyWithAdmin());
      clientId = (await createClient(token)).id;
      await endTrial(companyId);
    });

    it("still reads everything", async () => {
      await api().get("/client").set(auth(token)).expect(200);
      await api().get(`/client/${clientId}`).set(auth(token)).expect(200);
      expect((await api().get(`/company/${companyId}`).set(auth(token)).expect(200)).body).toMatchObject({ trial_expired: true, trial_days_left: 0 });
    });

    it("refuses every change with a 402, and changes nothing", async () => {
      const created = await api().post("/client").set(auth(token)).send({ type: "INDIVIDUAL", first_name: "Late", last_name: "Client" }).expect(402);
      expect(created.body.code).toBe("TRIAL_EXPIRED");
      await api().patch(`/client/${clientId}/archive`).set(auth(token)).expect(402);
      await api().post("/document").set(auth(token)).send({ type: "QUOTE", client_id: clientId }).expect(402);
      const { rows } = await db().query("SELECT is_active FROM clients WHERE id = $1", [clientId]);
      expect(rows[0].is_active).toBe(true);
    });

    it("still lets its users switch their UI language", async () => {
      await api().patch("/user/language").set(auth(token)).send({ language: "FR" }).expect(200);
    });

    it("binds its employees too", async () => {
      const employee = await login(await createUser(companyId, "USER"));
      await api().post("/client").set(auth(employee)).send({ type: "INDIVIDUAL", first_name: "A", last_name: "B" }).expect(402);
    });
  });

  describe("the platform admin", () => {
    let platformToken: string;

    beforeAll(async () => {
      platformToken = await login(await createUser(await createCompany(), "PLATFORM_ADMIN"));
    });

    it("switches a company to paying - writable again", async () => {
      const { companyId, token } = await createCompanyWithAdmin();
      await endTrial(companyId);
      const updated = await api().patch(`/company/${companyId}/subscription`).set(auth(platformToken)).send({ status: "ACTIVE" }).expect(200);
      expect(updated.body).toMatchObject({ subscription_status: "ACTIVE", trial_ends_at: null, trial_expired: false });
      await createClient(token);
    });

    it("extends a trial", async () => {
      const { companyId, token } = await createCompanyWithAdmin();
      await endTrial(companyId);
      const end = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString();
      const updated = await api().patch(`/company/${companyId}/subscription`).set(auth(platformToken)).send({ status: "TRIAL", trial_ends_at: end }).expect(200);
      expect(updated.body).toMatchObject({ subscription_status: "TRIAL", trial_expired: false, trial_days_left: 10 });
      await createClient(token);
    });

    it("refuses a status it doesn't know or a trial without its end", async () => {
      const { companyId } = await createCompanyWithAdmin();
      const unknown = await api().patch(`/company/${companyId}/subscription`).set(auth(platformToken)).send({ status: "FREE" }).expect(400);
      expect(unknown.body.code).toBe("SUBSCRIPTION_INVALID");
      await api().patch(`/company/${companyId}/subscription`).set(auth(platformToken)).send({ status: "TRIAL" }).expect(400);
      await api().patch(`/company/${companyId}/subscription`).set(auth(platformToken)).send({ status: "ACTIVE" }).expect(200);
      await api().patch("/company/999999/subscription").set(auth(platformToken)).send({ status: "ACTIVE" }).expect(404);
    });

    it("is the only one who can - not a company's own admin", async () => {
      // A trial still running: once over, every write of theirs is already a 402.
      const { companyId, token } = await createCompanyWithAdmin();
      await api().patch(`/company/${companyId}/subscription`).set(auth(token)).send({ status: "ACTIVE" }).expect(403);
    });
  });
});
