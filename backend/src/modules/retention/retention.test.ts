import { describe, expect, it } from "vitest";
import { deletionDateFor, monthsBefore, swissDate, warnTrialsEndedBefore } from "./retention";

describe("retention rules", () => {
  it("counts months back by the calendar", () => {
    expect(monthsBefore(new Date("2026-12-03T10:00:00Z"), 12).toISOString()).toBe("2025-12-03T10:00:00.000Z");
  });

  it("warns a trial 76 days after it ended - 14 days before its deletion", () => {
    expect(warnTrialsEndedBefore(new Date("2026-12-03T10:00:00Z")).toISOString()).toBe("2026-09-18T10:00:00.000Z");
  });

  it("deletes a trial 90 days after its end", () => {
    const end = new Date("2026-09-01T10:00:00Z");
    expect(deletionDateFor(end, new Date("2026-11-16T10:00:00Z")).toISOString()).toBe("2026-11-30T10:00:00.000Z");
  });

  it("still gives 14 days' notice when the warning went out late", () => {
    const end = new Date("2026-09-01T10:00:00Z");
    expect(deletionDateFor(end, new Date("2026-12-03T10:00:00Z")).toISOString()).toBe("2026-12-17T10:00:00.000Z");
  });

  it("writes a date the Swiss way, by Swiss time", () => {
    expect(swissDate(new Date("2026-12-03T23:30:00Z"))).toBe("04.12.2026");
  });
});
