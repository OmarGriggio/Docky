import { randomUUID } from "crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { outbox } from "../shared/email/email";
import { swissToday } from "../modules/documents/paid-date";
import { addDays } from "../modules/onboarding/starter-samples";
import { api, auth, createClient, createCompany, createDocument, createUser, login } from "./helpers";

// A company signing up on its own starts with a few sample clients and
// documents (modules/onboarding), dated from the signup day, made through
// the app's own flows - numbered, totalled, statuses and planning included.
describe("a new company's starter data", () => {
  let token: string;
  let companyId: number;
  const today = swissToday();

  beforeAll(async () => {
    const email = `starter-${randomUUID()}@test.docky.ch`;
    companyId = (await api().post("/user").send({ email, passwordHash: "starter-password-123", acceptTerms: true, companyName: "Starter Sàrl", language: "EN" }).expect(200)).body.company_id;
    const link = outbox.filter(sent => sent.to === email).at(-1)!.text;
    await api().post("/auth/verify-email").send({ token: decodeURIComponent(/verify-email\?token=([^\s"&]+)/.exec(link)![1]) }).expect(204);
    token = await login(email, "starter-password-123");
  });

  // A DATE comes back as midnight in the server's time zone - read its day there.
  const dayOf = (value: string | null) => {
    if (!value) {
      return null;
    }
    const date = new Date(value);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  };

  it("has two clients, in the signup's language", async () => {
    // Besides the "Non défini" placeholder every company has.
    const clients = (await api().get("/client").set(auth(token)).expect(200)).body
      .filter((client: { is_placeholder: boolean }) => !client.is_placeholder);
    expect(clients).toHaveLength(2);
    expect(clients.map((client: { language: string }) => client.language)).toEqual(["EN", "EN"]);
  });

  it("has a quote waiting and one accepted into a chantier, planned on two working days", async () => {
    const quotes = (await api().get("/document?type=QUOTE").set(auth(token)).expect(200)).body;
    expect(quotes.map((quote: { status: string }) => quote.status).sort()).toEqual(["ACCEPTED", "SENT"]);
    const open = quotes.find((quote: { status: string }) => quote.status === "SENT");
    expect(dayOf(open.date)).toBe(addDays(today, -2));
    expect(Number(open.amount_incl_vat)).toBeGreaterThan(0);

    const projects = (await api().get("/project").set(auth(token)).expect(200)).body;
    expect(projects).toHaveLength(1);
    const planned = (await api().get("/document-section/scheduled").set(auth(token)).expect(200)).body;
    expect(planned).toHaveLength(2);
    for (const section of planned) {
      const day = new Date(section.date_start).getDay();
      expect(day).not.toBe(0);
      expect(day).not.toBe(6);
      expect(new Date(section.date_start).getTime()).toBeGreaterThan(Date.now());
    }
  });

  it("has an invoice sent today, due in 30 days, and one paid five days ago", async () => {
    const invoices = (await api().get("/document?type=INVOICE").set(auth(token)).expect(200)).body;
    const sent = invoices.find((invoice: { status: string }) => invoice.status === "SENT");
    const paid = invoices.find((invoice: { status: string }) => invoice.status === "PAID");
    expect(invoices).toHaveLength(2);
    expect(dayOf(sent.date)).toBe(today);
    expect(dayOf(sent.due_date)).toBe(addDays(today, 30));
    expect(sent.billed_address).not.toBeNull();
    expect(dayOf(paid.paid_date)).toBe(addDays(today, -5));
    expect(dayOf(paid.due_date)).toBe(today);
    expect(Number(paid.amount_incl_vat)).toBeGreaterThan(0);
  });

  // Last: it empties the company of its samples.
  it("deletes the samples for good, the numbering starting again from the first", async () => {
    expect((await api().get(`/company/${companyId}`).set(auth(token)).expect(200)).body.has_sample_data).toBe(true);
    const invoices = (await api().get("/document?type=INVOICE").set(auth(token)).expect(200)).body;
    const firstNumber = invoices.map((invoice: { number: string }) => invoice.number).sort()[0];

    // Not another company's admin, nor an employee.
    const other = await login(await createUser(await createCompany(), "ADMIN"));
    await api().delete(`/company/${companyId}/samples`).set(auth(other)).expect(403);
    const employee = await login(await createUser(companyId, "USER"));
    await api().delete(`/company/${companyId}/samples`).set(auth(employee)).expect(403);

    // A client of the company's own, made meanwhile, stays.
    const own = await createClient(token);
    await api().delete(`/company/${companyId}/samples`).set(auth(token)).expect(204);

    const clients = (await api().get("/client").set(auth(token)).expect(200)).body
      .filter((client: { is_placeholder: boolean }) => !client.is_placeholder);
    expect(clients.map((client: { id: number }) => client.id)).toEqual([own.id]);
    expect((await api().get("/document").set(auth(token)).expect(200)).body).toHaveLength(0);
    expect((await api().get("/project").set(auth(token)).expect(200)).body).toHaveLength(0);
    expect((await api().get("/resource").set(auth(token)).expect(200)).body).toHaveLength(5);
    expect((await api().get(`/company/${companyId}`).set(auth(token)).expect(200)).body.has_sample_data).toBe(false);

    const invoice = await createDocument(token, "INVOICE", own.id);
    expect(invoice.number).toBe(firstNumber);
  });
});
