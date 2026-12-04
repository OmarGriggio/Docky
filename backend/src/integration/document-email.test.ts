import { beforeAll, describe, expect, it } from "vitest";
import { api, auth, createClient, createCompanyWithAdmin, createDocument, createUser, login, saveContent, sectionOf } from "./helpers";
import { outbox } from "../shared/email/email";
import { db } from "../shared/config/database";

// Sending a quote or an invoice to its client by e-mail (no SMTP_HOST here -
// the e-mails land in `outbox`): the company's admin only, a draft becoming
// SENT, nothing kept when it can't be sent, at most 5 a day on a trial and
// 15 once paying, never from the public demo company.
describe("document e-mails", () => {
  let companyId: number;
  let token: string;
  let adminEmail: string;
  let client: { id: number; email: string };

  beforeAll(async () => {
    ({ companyId, token, email: adminEmail } = await createCompanyWithAdmin());
    client = await createClient(token);
    // What an invoice's QR-bill needs, and the e-mail replies go to.
    await api().put(`/company/${companyId}`).set(auth(token)).send({
      name: "Envoi Sàrl", email: "Contact@Envoi.ch", vat_rate: 8.1, iban: "CH9300762011623852957",
      postal_code: "1950", city: "Sion", country: "Suisse",
    }).expect(200);
  });

  const draftOf = (id: number, as = token) => api().get(`/document/${id}/email`).set(auth(as));
  const send = (id: number, body: Record<string, unknown> = {}, as = token) =>
    api().post(`/document/${id}/email`).set(auth(as)).send({ to: client.email, subject: "Votre facture", message: "Bonjour,\n\nCi-joint.", ...body });
  const invoice = async (status = "DRAFT", as = token, clientId = client.id) => {
    const created = await createDocument(as, "INVOICE", clientId);
    await saveContent(as, created.id, [sectionOf("Travaux", [{ quantity: 1, unit_price: 100 }])]).expect(200);
    if (status !== "DRAFT") {
      await api().patch(`/document/${created.id}/status`).set(auth(as)).send({ status }).expect(200);
    }
    return created;
  };
  const statusOf = async (id: number) => (await api().get(`/document/${id}`).set(auth(token)).expect(200)).body.status;

  it("prefills the dialog in the client's language, and sends a draft as SENT with its PDF", async () => {
    const created = await invoice();
    const draft = (await draftOf(created.id).expect(200)).body;
    expect(draft).toMatchObject({
      to: client.email,
      subject: `Facture ${created.number}`,
      attachmentName: `Facture ${created.number}.pdf`,
      marksAsSent: true,
      dailyLimit: 15,
      trial: false,
      history: [],
    });
    expect(draft.message).toContain("108.10 CHF");
    expect(draft.message).toContain("Envoi Sàrl");

    const result = (await send(created.id, { copyToMe: true }).expect(200)).body;
    expect(result.status).toBe("SENT");
    expect(result.history).toHaveLength(1);
    expect(result.history[0]).toMatchObject({ recipient: client.email, subject: "Votre facture", sent_by_email: adminEmail });
    expect(await statusOf(created.id)).toBe("SENT");

    const sent = outbox.filter(email => email.to === client.email).at(-1)!;
    expect(sent).toMatchObject({ subject: "Votre facture", text: "Bonjour,\n\nCi-joint.", fromName: "Envoi Sàrl via Docky", replyTo: "contact@envoi.ch", bcc: adminEmail });
    expect(sent.html).toContain("Bonjour,<br><br>Ci-joint.");
    expect(sent.attachments).toHaveLength(1);
    expect(sent.attachments![0].filename).toBe(`Facture ${created.number}.pdf`);
    expect(sent.attachments![0].content.subarray(0, 5).toString()).toBe("%PDF-");
  });

  it("sends a quote again without changing its status, never a cancelled invoice", async () => {
    const quote = await createDocument(token, "QUOTE", client.id);
    await api().patch(`/document/${quote.id}/status`).set(auth(token)).send({ status: "SENT" }).expect(200);
    expect((await draftOf(quote.id).expect(200)).body).toMatchObject({ subject: `Offre ${quote.number}`, marksAsSent: false });
    expect((await send(quote.id).expect(200)).body.status).toBe("SENT");

    const cancelled = await invoice("CANCELLED");
    expect((await send(cancelled.id).expect(409)).body.code).toBe("DOCUMENT_NOT_EMAILABLE");
  });

  it("refuses a recipient that isn't one address, an empty subject or message", async () => {
    const created = await invoice();
    for (const to of ["", "a@x.ch, b@y.ch", "not-an-address", null]) {
      expect((await send(created.id, { to }).expect(400)).body.code).toBe("EMAIL_RECIPIENT_INVALID");
    }
    expect((await send(created.id, { subject: " " }).expect(400)).body.code).toBe("EMAIL_CONTENT_REQUIRED");
    expect((await send(created.id, { message: "" }).expect(400)).body.code).toBe("EMAIL_CONTENT_REQUIRED");
    expect(await statusOf(created.id)).toBe("DRAFT");
  });

  it("keeps the draft a draft when its PDF can't be made", async () => {
    const other = await createCompanyWithAdmin();
    const otherClient = await createClient(other.token);
    // No IBAN: no QR-bill, so no invoice PDF.
    const created = await invoice("DRAFT", other.token, otherClient.id);
    const before = outbox.length;
    await api().post(`/document/${created.id}/email`).set(auth(other.token))
      .send({ to: otherClient.email, subject: "Facture", message: "Bonjour" }).expect(422);
    expect(outbox.length).toBe(before);
    expect((await api().get(`/document/${created.id}`).set(auth(other.token)).expect(200)).body.status).toBe("DRAFT");
    expect((await api().get(`/document/${created.id}/email`).set(auth(other.token)).expect(200)).body.history).toEqual([]);
  });

  it("is the admin's only, and another company's document is a 404", async () => {
    const created = await invoice();
    const employee = await login(await createUser(companyId, "USER"));
    await draftOf(created.id, employee).expect(403);
    await send(created.id, {}, employee).expect(403);

    const other = await createCompanyWithAdmin();
    await draftOf(created.id, other.token).expect(404);
    await send(created.id, {}, other.token).expect(404);
  });

  it("sends at most 5 a day on a trial, 15 once paying", async () => {
    const trial = await createCompanyWithAdmin();
    await db().query("UPDATE companies SET subscription_status = 'TRIAL', trial_ends_at = now() + interval '10 days' WHERE id = $1", [trial.companyId]);
    const trialClient = await createClient(trial.token);
    const quote = await createDocument(trial.token, "QUOTE", trialClient.id);
    const sendTrial = () => api().post(`/document/${quote.id}/email`).set(auth(trial.token))
      .send({ to: trialClient.email, subject: "Offre", message: "Bonjour" });
    // Four sent yesterday-ish (inside the 24 hours), one more than a day ago.
    await db().query(
      `INSERT INTO document_emails (company_id, document_id, recipient, subject, sent_at)
       SELECT $1::int, $2::int, 'x@y.ch', 'Offre', now() - (n || ' hours')::interval FROM generate_series(1, 4) n
       UNION ALL SELECT $1::int, $2::int, 'x@y.ch', 'Offre', now() - interval '25 hours'`,
      [trial.companyId, quote.id]
    );
    expect((await api().get(`/document/${quote.id}/email`).set(auth(trial.token)).expect(200)).body)
      .toMatchObject({ sentInWindow: 4, dailyLimit: 5, trial: true });
    await sendTrial().expect(200);
    expect((await sendTrial().expect(429)).body.code).toBe("EMAIL_TRIAL_LIMIT");

    await db().query("UPDATE companies SET subscription_status = 'ACTIVE', trial_ends_at = NULL WHERE id = $1", [trial.companyId]);
    await db().query(
      "INSERT INTO document_emails (company_id, document_id, recipient, subject) SELECT $1::int, $2::int, 'x@y.ch', 'Offre' FROM generate_series(1, 9)",
      [trial.companyId, quote.id]
    );
    await sendTrial().expect(200);
    expect((await sendTrial().expect(429)).body.code).toBe("EMAIL_DAILY_LIMIT");
  });

  it("never sends from the public demo company", async () => {
    const demo = await login(await createUser(2, "ADMIN"));
    const demoClient = await createClient(demo);
    const quote = await createDocument(demo, "QUOTE", demoClient.id);
    await api().post(`/document/${quote.id}/email`).set(auth(demo))
      .send({ to: demoClient.email, subject: "Offre", message: "Bonjour" }).expect(403);
  });
});
