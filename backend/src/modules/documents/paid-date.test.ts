import { describe, expect, it } from "vitest";
import { paidDateOf, swissToday } from "./paid-date";

describe("paidDateOf", () => {
  const today = "2026-12-01";

  it("is today when no date is given", () => {
    expect(paidDateOf(undefined, today)).toBe(today);
    expect(paidDateOf(null, today)).toBe(today);
    expect(paidDateOf("", today)).toBe(today);
  });

  it("keeps a day given, today included", () => {
    expect(paidDateOf("2026-11-20", today)).toBe("2026-11-20");
    expect(paidDateOf(today, today)).toBe(today);
  });

  it("refuses a day after today", () => {
    expect(() => paidDateOf("2026-12-02", today)).toThrow(expect.objectContaining({ statusCode: 400, code: "PAID_DATE_INVALID" }));
  });

  it("refuses anything but a real YYYY-MM-DD day", () => {
    for (const value of ["2026-02-31", "01.12.2026", "2026-1-5", 20261201, "2026-11-20T10:00:00Z"]) {
      expect(() => paidDateOf(value, today)).toThrow(expect.objectContaining({ code: "PAID_DATE_INVALID" }));
    }
  });
});

describe("swissToday", () => {
  it("is Switzerland's day, not UTC's", () => {
    // 23:30 UTC on 30 November is already 1 December in Switzerland (UTC+1).
    expect(swissToday(new Date("2026-11-30T23:30:00Z"))).toBe("2026-12-01");
    expect(swissToday(new Date("2026-07-15T21:59:00Z"))).toBe("2026-07-15");
  });
});
