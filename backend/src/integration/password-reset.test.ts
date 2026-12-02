import { randomUUID } from "crypto";
import { describe, expect, it } from "vitest";
import { db } from "../shared/config/database";
import { outbox } from "../shared/email/email";
import { api, createCompany, createUser, PASSWORD } from "./helpers";

// "Mot de passe oublié": a one-time link by e-mail (no SMTP_HOST here - the
// e-mail lands in `outbox`), the new password through it.
describe("forgotten password", () => {
  // Each test from its own address - the per-IP rate limit is tested apart.
  let ipCount = 0;
  const fromNewIp = () => ({ "X-Forwarded-For": `10.0.0.${++ipCount}` });

  const forgot = (email: string, headers = fromNewIp()) =>
    api().post("/auth/forgot-password").set(headers).send({ email });
  const reset = (token: string, password: string) =>
    api().post("/auth/reset-password").set(fromNewIp()).send({ token, password });
  const emailsTo = (email: string) => outbox.filter(sent => sent.to === email);
  const tokenOf = (text: string) => decodeURIComponent(/reset-password\?token=([^\s"&]+)/.exec(text)![1]);
  const lastTokenTo = (email: string) => tokenOf(emailsTo(email).at(-1)!.text);
  const loginStatus = async (email: string, password: string) =>
    (await api().post("/auth/login").set(fromNewIp()).send({ email, passwordHash: password })).status;

  const newAdmin = async () => createUser(await createCompany(), "ADMIN");

  it("answers the same for an unknown e-mail, and sends nothing", async () => {
    const email = `nobody-${randomUUID()}@test.docky.ch`;
    await forgot(email).expect(204);
    expect(emailsTo(email)).toHaveLength(0);
  });

  it("e-mails a link that sets a new password once, ends the old one and every session", async () => {
    const email = await newAdmin();
    const loggedIn = await api().post("/auth/login").set(fromNewIp()).send({ email, passwordHash: PASSWORD }).expect(200);
    const sessionCookie = loggedIn.headers["set-cookie"];

    await forgot(email).expect(204);
    expect(emailsTo(email)).toHaveLength(1);
    const token = lastTokenTo(email);

    await reset(token, "brand-new-password").expect(204);
    expect(await loginStatus(email, PASSWORD)).toBe(401);
    expect(await loginStatus(email, "brand-new-password")).toBe(200);
    await api().post("/auth/refresh").set("Cookie", sessionCookie).expect(401);

    const again = await reset(token, "another-password").expect(400);
    expect(again.body.code).toBe("RESET_LINK_INVALID");
  });

  it("only the latest link works", async () => {
    const email = await newAdmin();
    await forgot(email).expect(204);
    const first = lastTokenTo(email);
    await forgot(email).expect(204);
    const second = lastTokenTo(email);

    await reset(first, "brand-new-password").expect(400);
    await reset(second, "brand-new-password").expect(204);
  });

  it("refuses a too short password and keeps the link usable", async () => {
    const email = await newAdmin();
    await forgot(email).expect(204);
    const token = lastTokenTo(email);
    await reset(token, "short").expect(400);
    await reset(token, "long-enough-password").expect(204);
  });

  it("refuses an expired link, or one that isn't one", async () => {
    const email = await newAdmin();
    await forgot(email).expect(204);
    const token = lastTokenTo(email);
    await db().query(
      "UPDATE password_reset_tokens SET expires_at = NOW() - INTERVAL '1 minute' WHERE user_id = (SELECT id FROM users WHERE email = $1)",
      [email]
    );
    await reset(token, "brand-new-password").expect(400);
    await reset("made-up-token", "brand-new-password").expect(400);
    expect(await loginStatus(email, PASSWORD)).toBe(200);
  });

  it("sends nothing to a deactivated account", async () => {
    const email = await createUser(await createCompany(), "USER", false);
    await forgot(email).expect(204);
    expect(emailsTo(email)).toHaveLength(0);
  });

  it("sends one account at most three links an hour, whoever asks", async () => {
    const email = await newAdmin();
    for (let i = 0; i < 4; i++) {
      await forgot(email).expect(204);
    }
    expect(emailsTo(email)).toHaveLength(3);
  });

  it("slows down one address asking again and again", async () => {
    const sameIp = { "X-Forwarded-For": "10.0.1.1" };
    for (let i = 0; i < 10; i++) {
      await forgot(`nobody-${randomUUID()}@test.docky.ch`, sameIp).expect(204);
    }
    await forgot(`nobody-${randomUUID()}@test.docky.ch`, sameIp).expect(429);
  });
});
