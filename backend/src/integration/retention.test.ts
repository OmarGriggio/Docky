import { randomUUID } from "crypto";
import { describe, expect, it } from "vitest";
import { db } from "../shared/config/database";
import { outbox } from "../shared/email/email";
import { runRetentionServ } from "../modules/retention/retention.service";
import { createCompany, createUser } from "./helpers";

const DAY = 24 * 60 * 60 * 1000;
const daysAgo = (days: number) => new Date(Date.now() - days * DAY);
const companyExists = async (id: number) => (await db().query("SELECT 1 FROM companies WHERE id = $1", [id])).rowCount === 1;
const trialEndedDaysAgo = async (days: number) => {
  const id = await createCompany();
  const email = await createUser(id, "ADMIN");
  await db().query("UPDATE companies SET subscription_status = 'TRIAL', trial_ends_at = $1 WHERE id = $2", [daysAgo(days), id]);
  return { id, email };
};

// The daily job keeping the privacy policy's promises (modules/retention).
describe("what Docky keeps, and for how long", () => {
  it("deletes logins and errors older than a year, and links expired more than a day ago", async () => {
    const email = `old-${randomUUID()}@test.docky.ch`;
    await db().query("INSERT INTO login_history (email, success, created_at) VALUES ($1, true, $2), ($1, true, $3)", [email, daysAgo(400), daysAgo(300)]);
    const fingerprint = randomUUID();
    await db().query(
      "INSERT INTO error_groups (fingerprint, source, name, message, last_seen_at) VALUES ($1, 'BACKEND', 'Error', 'old', $2), ($3, 'BACKEND', 'Error', 'recent', $4)",
      [`old-${fingerprint}`, daysAgo(400), `recent-${fingerprint}`, daysAgo(300)]
    );
    const companyId = await createCompany();
    await createUser(companyId);
    const userId = (await db().query("SELECT id FROM users WHERE company_id = $1", [companyId])).rows[0].id;
    await db().query(
      "INSERT INTO password_reset_tokens (user_id, token_hash, expires_at) VALUES ($1, $2, $3), ($1, $4, $5)",
      [userId, `expired-${randomUUID()}`, daysAgo(2), `valid-${randomUUID()}`, new Date(Date.now() + DAY)]
    );

    await runRetentionServ();

    expect((await db().query("SELECT created_at FROM login_history WHERE email = $1", [email])).rowCount).toBe(1);
    expect((await db().query("SELECT fingerprint FROM error_groups WHERE fingerprint LIKE $1", [`%-${fingerprint}`])).rows)
      .toEqual([{ fingerprint: `recent-${fingerprint}` }]);
    expect((await db().query("SELECT token_hash FROM password_reset_tokens WHERE user_id = $1", [userId])).rows)
      .toEqual([{ token_hash: expect.stringMatching(/^valid-/) }]);
  });

  it("warns a trial nobody subscribed to 76 days after it ended, then deletes it 14 days later", async () => {
    const { id: warned, email } = await trialEndedDaysAgo(80);
    const { id: tooRecent } = await trialEndedDaysAgo(70);

    await runRetentionServ();
    expect(outbox.filter(sent => sent.to === email)).toHaveLength(1);
    expect(outbox.filter(sent => sent.to === email)[0].subject).toContain("supprimé le");
    expect(outbox.some(sent => sent.to === email && sent.text.includes("Test "))).toBe(true);
    expect((await db().query("SELECT deletion_warned_at FROM companies WHERE id = $1", [tooRecent])).rows[0].deletion_warned_at).toBeNull();

    // Run again the same day: not warned twice, not deleted.
    await runRetentionServ();
    expect(outbox.filter(sent => sent.to === email)).toHaveLength(1);
    expect(await companyExists(warned)).toBe(true);

    // 14 days on (the warning moved back instead of the clock).
    await db().query("UPDATE companies SET trial_ends_at = $1, deletion_warned_at = $2 WHERE id = $3", [daysAgo(94), daysAgo(14), warned]);
    await runRetentionServ();
    expect(await companyExists(warned)).toBe(false);
    expect(await companyExists(tooRecent)).toBe(true);
  });

  it("never deletes a trial that wasn't warned, nor one extended or subscribed since its warning", async () => {
    const { id: neverWarned } = await trialEndedDaysAgo(200);

    const { id: extended } = await trialEndedDaysAgo(100);
    await db().query("UPDATE companies SET deletion_warned_at = $1 WHERE id = $2", [daysAgo(20), extended]);
    // The platform admin extends it: a new end, after the warning.
    await db().query("UPDATE companies SET trial_ends_at = $1 WHERE id = $2", [new Date(Date.now() + 10 * DAY), extended]);

    const { id: subscribed } = await trialEndedDaysAgo(100);
    await db().query("UPDATE companies SET deletion_warned_at = $1 WHERE id = $2", [daysAgo(20), subscribed]);
    await db().query("UPDATE companies SET subscription_status = 'ACTIVE', trial_ends_at = NULL WHERE id = $1", [subscribed]);

    await runRetentionServ();
    // The one never warned is warned now - deleted 14 days from now at the earliest.
    expect(await companyExists(neverWarned)).toBe(true);
    expect((await db().query("SELECT deletion_warned_at FROM companies WHERE id = $1", [neverWarned])).rows[0].deletion_warned_at).not.toBeNull();
    expect(await companyExists(extended)).toBe(true);
    expect(await companyExists(subscribed)).toBe(true);
  });

  it("never marks a trial with no active admin as warned - nobody was told, it's never deleted", async () => {
    const { id, email } = await trialEndedDaysAgo(80);
    await db().query("UPDATE users SET is_active = false WHERE company_id = $1", [id]);

    await runRetentionServ();
    expect(outbox.filter(sent => sent.to === email)).toHaveLength(0);
    expect((await db().query("SELECT deletion_warned_at FROM companies WHERE id = $1", [id])).rows[0].deletion_warned_at).toBeNull();
    expect(await companyExists(id)).toBe(true);
  });

  it("deletes a signup never confirmed within 7 days, freeing its address", async () => {
    const signup = async (daysOld: number, { confirmed = false, status = "TRIAL" } = {}) => {
      const id = await createCompany();
      const email = await createUser(id, "ADMIN");
      await db().query("UPDATE companies SET subscription_status = $1, trial_ends_at = $2 WHERE id = $3",
        [status, status === "TRIAL" ? new Date(Date.now() + 20 * DAY) : null, id]);
      await db().query("UPDATE users SET created_at = $1, email_verified_at = $2 WHERE email = $3",
        [daysAgo(daysOld), confirmed ? daysAgo(daysOld) : null, email]);
      return { id, email };
    };
    const stale = await signup(8);
    const recent = await signup(3);
    const confirmed = await signup(8, { confirmed: true });
    const paying = await signup(8, { status: "ACTIVE" });

    await runRetentionServ();

    expect(await companyExists(stale.id)).toBe(false);
    expect((await db().query("SELECT 1 FROM users WHERE email = $1", [stale.email])).rowCount).toBe(0);
    expect(await companyExists(recent.id)).toBe(true);
    expect(await companyExists(confirmed.id)).toBe(true);
    expect(await companyExists(paying.id)).toBe(true);
  });

  it("never touches the demo company", async () => {
    const before = (await db().query("SELECT subscription_status, trial_ends_at FROM companies WHERE id = 2")).rows[0];
    await db().query("UPDATE companies SET subscription_status = 'TRIAL', trial_ends_at = $1, deletion_warned_at = $2 WHERE id = 2", [daysAgo(200), daysAgo(30)]);
    try {
      await runRetentionServ();
      expect(await companyExists(2)).toBe(true);
    } finally {
      await db().query("UPDATE companies SET subscription_status = $1, trial_ends_at = $2, deletion_warned_at = NULL WHERE id = 2", [before.subscription_status, before.trial_ends_at]);
    }
  });
});
