import { describe, expect, it } from "vitest";
import { greetingOf, titleIn } from "./client-title";

describe("titleIn", () => {
    it("prints Monsieur/Madame and their kind in the client's language", () => {
        expect(titleIn("Monsieur", "DE")).toBe("Herr");
        expect(titleIn("Ms", "FR")).toBe("Madame");
        expect(titleIn("Frau", "EN")).toBe("Ms");
        expect(titleIn("Mr.", "FR")).toBe("Monsieur");
    });

    it("keeps any other title as typed, none as none", () => {
        expect(titleIn("Dr", "DE")).toBe("Dr");
        expect(titleIn("  ", "FR")).toBeNull();
        expect(titleIn(null, "EN")).toBeNull();
    });
});

describe("greetingOf", () => {
    it("greets in German with the whole formula and the last name", () => {
        expect(greetingOf("Monsieur", "Müller", "DE")).toBe("Sehr geehrter Herr Müller");
        expect(greetingOf("Frau", "Meier", "DE")).toBe("Sehr geehrte Frau Meier");
    });

    it("falls back to the language's general greeting", () => {
        expect(greetingOf(null, "Müller", "DE")).toBe("Sehr geehrte Damen und Herren");
        expect(greetingOf("Herr", null, "DE")).toBe("Sehr geehrte Damen und Herren");
        expect(greetingOf("Dr", "Keller", "DE")).toBe("Sehr geehrte Damen und Herren");
        expect(greetingOf(null, "Dupont", "FR")).toBe("Madame, Monsieur");
    });

    it("greets in French and English with the title alone, in that language", () => {
        expect(greetingOf("Herr", "Müller", "FR")).toBe("Monsieur");
        expect(greetingOf("Madame", "Dupont", "EN")).toBe("Ms");
    });
});
