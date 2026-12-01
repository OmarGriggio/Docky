import { PDF_LABELS, PdfLanguage } from "./pdf-labels";

// A client's title and the greeting of a letter to them, in the language the
// PDF is printed in. clients.title holds whatever the form stored - in the
// UI's language when it was created ("Monsieur", "Mr", "Herr") - so a title
// is read back as male/female and printed in the client's own language; one
// that isn't (a "Dr", a "Maître") stays as typed. Pure - client-title.test.ts.

const fold = (value: string) => value.trim().toLowerCase().replace(/\.$/, "");
const MALE = new Set(["monsieur", "m", "mr", "herr", "signor"]);
const FEMALE = new Set(["madame", "mme", "mrs", "ms", "frau", "signora"]);

const genderOf = (title: string | null | undefined): "male" | "female" | null => {
    if (!title?.trim()) {
        return null;
    }
    const folded = fold(title);
    return MALE.has(folded) ? "male" : FEMALE.has(folded) ? "female" : null;
};

/** The title above an individual's name: the language's own for Monsieur/Madame and their kind, as typed otherwise. */
export const titleIn = (title: string | null | undefined, language: PdfLanguage): string | null => {
    const labels = PDF_LABELS[language];
    const gender = genderOf(title);
    if (gender) {
        return gender === "male" ? labels.titleMale : labels.titleFemale;
    }
    return title?.trim() || null;
};

/**
 * How a letter greets the client ({{titre_client}}, a reminder's first line,
 * without the comma): its title in the client's language - in German the
 * whole formula, "Sehr geehrter Herr Müller" / "Sehr geehrte Frau Meier",
 * with the last name - else the language's "Madame, Monsieur".
 */
export const greetingOf = (title: string | null | undefined, lastName: string | null | undefined, language: PdfLanguage): string => {
    const labels = PDF_LABELS[language];
    if (language === "DE") {
        const gender = genderOf(title);
        const name = lastName?.trim();
        if (gender && name) {
            return gender === "male" ? `Sehr geehrter Herr ${name}` : `Sehr geehrte Frau ${name}`;
        }
        return labels.defaultClientTitle;
    }
    return titleIn(title, language) ?? labels.defaultClientTitle;
};
