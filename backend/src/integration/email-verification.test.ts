import { randomUUID } from "crypto";
import { describe, expect, it } from "vitest";
import { db } from "../shared/config/database";
import { outbox } from "../shared/email/email";
import { api, auth, createCompany, createUser, login, PASSWORD } from "./helpers";

// A company signing up on its own confirms its e-mail before it can log in
// (no SMTP_HOST here - the e-mails land in `outbox`).
describe("confirming a new account's e-mail", () => {
  let ipCount = 0;
  const fromNewIp = () => ({ "X-Forwarded-For": `10.1.0.${++ipCount}` });

  const PASSWORD_NEW = "signup-password-123";
  const register = async (language?: string) => {
    const email = `signup-${randomUUID()}@test.docky.ch`;
    await api().post("/user").set(fromNewIp())
      .send({ email, passwordHash: PASSWORD_NEW, acceptTerms: true, companyName: "Signup Sàrl", language }).expect(200);
    return email;
  };
  const emailsTo = (email: string) => outbox.filter(sent => sent.to === email);
  const lastTokenTo = (email: string) =>
    decodeURIComponent(/verify-email\?token=([^\s"&]+)/.exec(emailsTo(email).at(-1)!.text)![1]);
  const verify = (token: string) => api().post("/auth/verify-email").set(fromNewIp()).send({ token });
  const resend = (email: string) => api().post("/auth/resend-verification").set(fromNewIp()).send({ email });
  const loginAs = (email: string, password = PASSWORD_NEW) =>
    api().post("/auth/login").set(fromNewIp()).send({ email, passwordHash: password });

  it("can't log in before, can once the link is followed - once", async () => {
    const email = await register("EN");
    expect(emailsTo(email)).toHaveLength(1);
    expect(emailsTo(email)[0].subject).toContain("confirm your e-mail");

    const refused = await loginAs(email).expect(403);
    expect(refused.body.code).toBe("EMAIL_NOT_VERIFIED");
    await loginAs(email, "wrong-password").expect(401);

    const token = lastTokenTo(email);
    await verify(token).expect(204);
    await loginAs(email).expect(200);
    const again = await verify(token).expect(400);
    expect(again.body.code).toBe("VERIFY_LINK_INVALID");
  });

  it("sends the e-mail again on request, only the latest link working", async () => {
    const email = await register();
    const first = lastTokenTo(email);
    await resend(email).expect(204);
    expect(emailsTo(email)).toHaveLength(2);
    expect(emailsTo(email)[1].subject).toContain("confirme");

    await verify(first).expect(400);
    await verify(lastTokenTo(email)).expect(204);
    await loginAs(email).expect(200);
  });

  it("answers the same for an unknown or confirmed e-mail, and sends nothing", async () => {
    const unknown = `nobody-${randomUUID()}@test.docky.ch`;
    await resend(unknown).expect(204);
    expect(emailsTo(unknown)).toHaveLength(0);

    const confirmed = await createUser(await createCompany(), "ADMIN");
    await resend(confirmed).expect(204);
    expect(emailsTo(confirmed)).toHaveLength(0);
  });

  it("refuses an expired link, or one that isn't one", async () => {
    const email = await register();
    await db().query(
      "UPDATE email_verification_tokens SET expires_at = NOW() - INTERVAL '1 minute' WHERE user_id = (SELECT id FROM users WHERE email = $1)",
      [email]
    );
    await verify(lastTokenTo(email)).expect(400);
    await verify("made-up-token").expect(400);
    await loginAs(email).expect(403);
  });

  it("is confirmed by a password reset too - the link came to that mailbox", async () => {
    const email = await register();
    await api().post("/auth/forgot-password").set(fromNewIp()).send({ email }).expect(204);
    const resetToken = decodeURIComponent(/reset-password\?token=([^\s"&]+)/.exec(emailsTo(email).at(-1)!.text)![1]);
    await api().post("/auth/reset-password").set(fromNewIp()).send({ token: resetToken, password: "reset-password-123" }).expect(204);
    await loginAs(email, "reset-password-123").expect(200);
  });

  it("sends one account at most three links an hour, the registration's included", async () => {
    const email = await register();
    for (let i = 0; i < 3; i++) {
      await resend(email).expect(204);
    }
    expect(emailsTo(email)).toHaveLength(3);
  });

  it("takes one address only, never a list its e-mail would go to", async () => {
    for (const email of ["v1@test.docky.ch,v2@test.docky.ch", "v1@test.docky.ch; v2@test.docky.ch", "\"Evil\" <v3@test.docky.ch>", "not-an-address"]) {
      const refused = await api().post("/user").set(fromNewIp())
        .send({ email, passwordHash: PASSWORD_NEW, acceptTerms: true, companyName: "Spam Sàrl" }).expect(400);
      expect(refused.body.code).toBe("EMAIL_INVALID");
    }
    expect(outbox.some(sent => sent.to.includes(",") || sent.to.includes(";") || sent.to.includes("<"))).toBe(false);
  });

  it("is one account per mailbox, whatever the case", async () => {
    const local = `case-${randomUUID()}`;
    await api().post("/user").set(fromNewIp())
      .send({ email: `  ${local.toUpperCase()}@Test.Docky.CH `, passwordHash: PASSWORD_NEW, acceptTerms: true, companyName: "Case Sàrl" }).expect(200);
    const email = `${local}@test.docky.ch`;
    expect(emailsTo(email)).toHaveLength(1);
    await api().post("/user").set(fromNewIp())
      .send({ email, passwordHash: PASSWORD_NEW, acceptTerms: true, companyName: "Case again Sàrl" }).expect(409);
    await verify(lastTokenTo(email)).expect(204);
    await loginAs(`${local.toUpperCase()}@TEST.docky.ch`).expect(200);
  });

  it("never asks it of an account the platform admin creates, or of one that already existed", async () => {
    const companyId = await createCompany();
    const admin = await login(await createUser(companyId, "PLATFORM_ADMIN"));
    const email = `employee-${randomUUID()}@test.docky.ch`;
    await api().post("/user").set(auth(admin)).send({ email, passwordHash: PASSWORD, firstname: "A", lastname: "B", role: "USER" }).expect(200);
    await loginAs(email, PASSWORD).expect(200);
    expect(emailsTo(email)).toHaveLength(0);
  });
});
