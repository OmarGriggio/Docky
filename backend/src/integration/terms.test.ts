import { randomUUID } from "crypto";
import { describe, expect, it } from "vitest";
import { db } from "../shared/config/database";
import { LEGAL_TEXTS_VERSION } from "../shared/legal/legal";
import { api } from "./helpers";

// Signing up means accepting the terms, the privacy policy and the data
// processing agreement - the version and the moment recorded with the company.
describe("the legal texts accepted at signup", () => {
  let ip = 0;
  const register = (fields: Record<string, unknown>) => api().post("/user").set("X-Forwarded-For", `10.3.0.${++ip}`)
    .send({ email: `terms-${randomUUID()}@test.docky.ch`, passwordHash: "terms-password-123", companyName: "Terms Sàrl", ...fields });

  it("refuses a signup that didn't accept them, creating nothing", async () => {
    // Its own name - other files create companies meanwhile.
    const companyName = `Refused ${randomUUID()}`;
    for (const acceptTerms of [undefined, false, "true", 1]) {
      const refused = await register({ acceptTerms, companyName }).expect(400);
      expect(refused.body.code).toBe("TERMS_NOT_ACCEPTED");
    }
    expect((await db().query("SELECT 1 FROM companies WHERE name = $1", [companyName])).rowCount).toBe(0);
  });

  it("records which version was accepted, and when", async () => {
    const created = await register({ acceptTerms: true }).expect(200);
    const company = (await db().query("SELECT terms_accepted_version, terms_accepted_at FROM companies WHERE id = $1", [created.body.company_id])).rows[0];
    expect(company.terms_accepted_version).toBe(LEGAL_TEXTS_VERSION);
    expect(Date.now() - new Date(company.terms_accepted_at).getTime()).toBeLessThan(60_000);
  });
});
