import { describe, expect, it } from "vitest";
import { addDays, starterSamples, workingDayAfter, zurichTimeAsUtc } from "./starter-samples";
import { starterCatalog } from "../catalog/starter-catalog";

describe("addDays", () => {
  it("counts calendar days, across months and years", () => {
    expect(addDays("2026-12-02", 30)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(addDays("2026-03-29", 1)).toBe("2026-03-30");
  });
});

describe("zurichTimeAsUtc", () => {
  it("is Swiss time written in UTC, as the calendar stores it", () => {
    expect(zurichTimeAsUtc("2026-12-07", "08:00")).toBe("2026-12-07T07:00:00");
    expect(zurichTimeAsUtc("2026-07-06", "08:00")).toBe("2026-07-06T06:00:00");
    expect(zurichTimeAsUtc("2026-03-30", "17:00")).toBe("2026-03-30T15:00:00");
  });
});

describe("workingDayAfter", () => {
  it("skips Saturday and Sunday", () => {
    // 2026-12-02 is a Wednesday: +3 is Saturday, so Monday.
    expect(workingDayAfter("2026-12-02", 3)).toBe("2026-12-07");
    expect(workingDayAfter("2026-12-02", 1)).toBe("2026-12-03");
  });
});

describe("starterSamples", () => {
  const today = "2026-12-02";
  const samples = starterSamples("FR", today);

  it("dates everything from the signup day", () => {
    expect(samples.sentInvoice).toMatchObject({ date: today, due_date: "2027-01-01" });
    expect(samples.paidInvoice).toMatchObject({ date: "2026-11-02", due_date: today, paid_date: "2026-11-27" });
    expect(samples.openQuote).toMatchObject({ date: "2026-11-30", due_date: "2026-12-30" });
    // 08:00 in Zurich - 07:00 UTC in winter.
    expect(samples.chantierDays[0].start).toBe("2026-12-07T07:00:00");
    expect(samples.chantierDays[1].start).toBe("2026-12-08T07:00:00");
    expect(samples.chantierQuote.sections).toHaveLength(samples.chantierDays.length);
  });

  it("only points at clients and starter resources that exist, in every language", () => {
    for (const language of ["FR", "EN", "DE"] as const) {
      const { clients, chantierQuote, openQuote, sentInvoice, paidInvoice } = starterSamples(language, today);
      const resources = starterCatalog(language).resources;
      for (const document of [chantierQuote, openQuote, sentInvoice, paidInvoice]) {
        expect(clients[document.client]).toBeDefined();
        for (const line of document.sections.flatMap(section => section.lines)) {
          expect(resources[line.resource]).toBeDefined();
        }
      }
    }
  });

  it("is in the signup's language, French for one it doesn't know", () => {
    expect(starterSamples("DE", today).clients[1].company_name).toBe("Horizon Immobilien AG");
    expect(starterSamples("IT" as never, today)).toEqual(samples);
  });
});
