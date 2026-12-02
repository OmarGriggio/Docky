import { describe, expect, it } from "vitest";
import { starterCatalog } from "./starter-catalog";

describe("starterCatalog", () => {
  it("is in the signup's language, every resource on one of its own units", () => {
    for (const language of ["FR", "EN", "DE"] as const) {
      const { units, resources } = starterCatalog(language);
      expect(resources.length).toBeGreaterThan(0);
      for (const resource of resources) {
        expect(units).toContain(resource.unit);
        expect(resource.selling_price).toBeGreaterThan(0);
      }
    }
    expect(starterCatalog("FR").units).toContain("Heure");
    expect(starterCatalog("EN").units).toContain("Hour");
    expect(starterCatalog("DE").units).toContain("Stunde");
  });

  it("has services and a material, a purchase price only where one makes sense", () => {
    const { resources } = starterCatalog("FR");
    expect(resources.some(resource => resource.type === "SERVICE")).toBe(true);
    expect(resources.some(resource => resource.type === "MATERIAL")).toBe(true);
    expect(resources.filter(resource => resource.type === "SERVICE").every(resource => resource.purchase_price === null)).toBe(true);
  });

  it("falls back on French for a language it doesn't know", () => {
    expect(starterCatalog("IT" as never)).toEqual(starterCatalog("FR"));
  });
});
