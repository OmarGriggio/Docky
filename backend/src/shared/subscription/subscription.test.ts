import { describe, expect, it } from "vitest";
import { isTrialExpired, isWriteRequest, trialDaysLeft, trialEndFrom, TRIAL_DAYS } from "./subscription";

const now = new Date("2026-12-01T10:00:00Z");
const trial = (endsAt: string) => ({ subscription_status: "TRIAL" as const, trial_ends_at: endsAt });
const active = { subscription_status: "ACTIVE" as const, trial_ends_at: null };

describe("a trial", () => {
  it("lasts TRIAL_DAYS from its start", () => {
    expect(trialEndFrom(now).toISOString()).toBe("2026-12-31T10:00:00.000Z");
    expect(TRIAL_DAYS).toBe(30);
  });

  it("is expired once its end has passed, never for a paying company", () => {
    expect(isTrialExpired(trial("2026-12-02T10:00:00Z"), now)).toBe(false);
    expect(isTrialExpired(trial("2026-12-01T10:00:00Z"), now)).toBe(true);
    expect(isTrialExpired(trial("2026-11-15T00:00:00Z"), now)).toBe(true);
    expect(isTrialExpired(active, now)).toBe(false);
    expect(isTrialExpired({ ...active, trial_ends_at: "2026-11-15T00:00:00Z" }, now)).toBe(false);
  });

  it("counts its days left, the current one included", () => {
    expect(trialDaysLeft(trial("2026-12-31T10:00:00Z"), now)).toBe(30);
    expect(trialDaysLeft(trial("2026-12-01T18:00:00Z"), now)).toBe(1);
    expect(trialDaysLeft(trial("2026-11-20T10:00:00Z"), now)).toBe(0);
    expect(trialDaysLeft(active, now)).toBeNull();
  });
});

describe("isWriteRequest", () => {
  it("never counts a read", () => {
    for (const method of ["GET", "HEAD", "OPTIONS", "get"]) {
      expect(isWriteRequest(method, "/document/12")).toBe(false);
    }
  });

  it("counts every change to the company's data", () => {
    expect(isWriteRequest("POST", "/document")).toBe(true);
    expect(isWriteRequest("PUT", "/client/3")).toBe(true);
    expect(isWriteRequest("PATCH", "/document/12/status")).toBe(true);
    expect(isWriteRequest("DELETE", "/company/1/logo")).toBe(true);
    expect(isWriteRequest("POST", "/template/4/duplicate")).toBe(true);
  });

  it("lets through what changes nothing of it: the UI language, error reports, previews, a QR-bill slip", () => {
    expect(isWriteRequest("PATCH", "/user/language")).toBe(false);
    expect(isWriteRequest("POST", "/error-log/client")).toBe(false);
    expect(isWriteRequest("POST", "/template/4/preview")).toBe(false);
    expect(isWriteRequest("POST", "/numbering/INVOICE/preview")).toBe(false);
    expect(isWriteRequest("POST", "/pdf/qr-bill-slip")).toBe(false);
    expect(isWriteRequest("PUT", "/user/language")).toBe(true);
    expect(isWriteRequest("POST", "/template/4/preview/extra")).toBe(true);
  });
});
