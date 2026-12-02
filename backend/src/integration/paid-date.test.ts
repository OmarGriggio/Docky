import { beforeAll, describe, expect, it } from "vitest";
import { api, auth, createClient, createCompanyWithAdmin, createDocument } from "./helpers";
import { swissToday } from "../modules/documents/paid-date";

// An invoice's payment date: given when it goes to PAID (today unless the
// user picks a day), corrected afterwards while it's PAID, the company's own.
describe("an invoice's payment date", () => {
  let token: string;
  let clientId: number;

  beforeAll(async () => {
    ({ token } = await createCompanyWithAdmin());
    clientId = (await createClient(token)).id;
  });

  // A DATE comes back as midnight in the server's time zone - read its day there.
  const dayOf = (value: string | null) => {
    if (!value) {
      return null;
    }
    const date = new Date(value);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  };
  const paidDateOf = async (id: number) =>
    dayOf((await api().get(`/document/${id}`).set(auth(token)).expect(200)).body.paid_date);
  const setStatus = (id: number, body: Record<string, unknown>) =>
    api().patch(`/document/${id}/status`).set(auth(token)).send(body);

  it("is the day picked when the invoice is paid, today when none is", async () => {
    const picked = await createDocument(token, "INVOICE", clientId);
    await setStatus(picked.id, { status: "SENT" }).expect(200);
    await setStatus(picked.id, { status: "PAID", paid_date: "2026-11-20" }).expect(200);
    expect(await paidDateOf(picked.id)).toBe("2026-11-20");

    const today = await createDocument(token, "INVOICE", clientId);
    await setStatus(today.id, { status: "PAID" }).expect(200);
    expect(await paidDateOf(today.id)).toBe(swissToday());
  });

  it("is only an invoice's, once paid", async () => {
    const sent = await createDocument(token, "INVOICE", clientId);
    await setStatus(sent.id, { status: "SENT", paid_date: "2026-11-20" }).expect(200);
    expect(await paidDateOf(sent.id)).toBeNull();
    await api().patch(`/document/${sent.id}/paid-date`).set(auth(token)).send({ paid_date: "2026-11-20" }).expect(409);

    const cancelled = await createDocument(token, "INVOICE", clientId);
    await setStatus(cancelled.id, { status: "CANCELLED", paid_date: "2026-11-20" }).expect(200);
    expect(await paidDateOf(cancelled.id)).toBeNull();
  });

  it("refuses a day in the future or what isn't a date, and leaves the invoice unpaid", async () => {
    const invoice = await createDocument(token, "INVOICE", clientId);
    const future = await setStatus(invoice.id, { status: "PAID", paid_date: "2999-01-01" }).expect(400);
    expect(future.body.code).toBe("PAID_DATE_INVALID");
    await setStatus(invoice.id, { status: "PAID", paid_date: "20.11.2026" }).expect(400);
    expect((await api().get(`/document/${invoice.id}`).set(auth(token)).expect(200)).body.status).toBe("DRAFT");
  });

  it("can be corrected while the invoice is paid", async () => {
    const invoice = await createDocument(token, "INVOICE", clientId);
    await setStatus(invoice.id, { status: "PAID", paid_date: "2026-11-20" }).expect(200);
    await api().patch(`/document/${invoice.id}/paid-date`).set(auth(token)).send({ paid_date: "2026-11-18" }).expect(200);
    expect(await paidDateOf(invoice.id)).toBe("2026-11-18");

    const missing = await api().patch(`/document/${invoice.id}/paid-date`).set(auth(token)).send({}).expect(400);
    expect(missing.body.code).toBe("PAID_DATE_INVALID");
    await api().patch(`/document/${invoice.id}/paid-date`).set(auth(token)).send({ paid_date: "2999-01-01" }).expect(400);
    expect(await paidDateOf(invoice.id)).toBe("2026-11-18");
  });

  it("can't be corrected once the invoice is archived", async () => {
    const invoice = await createDocument(token, "INVOICE", clientId);
    await setStatus(invoice.id, { status: "PAID", paid_date: "2026-11-20" }).expect(200);
    await api().patch(`/document/${invoice.id}/archive`).set(auth(token)).expect(200);
    await api().patch(`/document/${invoice.id}/paid-date`).set(auth(token)).send({ paid_date: "2026-11-18" }).expect(409);
    expect(await paidDateOf(invoice.id)).toBe("2026-11-20");
  });

  it("is another company's invoice: not found", async () => {
    const invoice = await createDocument(token, "INVOICE", clientId);
    await setStatus(invoice.id, { status: "PAID", paid_date: "2026-11-20" }).expect(200);
    const { token: otherToken } = await createCompanyWithAdmin();
    await api().patch(`/document/${invoice.id}/paid-date`).set(auth(otherToken)).send({ paid_date: "2026-11-01" }).expect(404);
    expect(await paidDateOf(invoice.id)).toBe("2026-11-20");
  });
});
