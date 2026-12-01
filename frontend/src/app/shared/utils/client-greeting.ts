// Mirror of the backend's pdf/templates/client-title.ts (keep both in sync):
// how a letter greets the client, in the language its PDF is printed in -
// the client's own (French for any language without labels). Used by the
// document form's preview of {{titre_client}} and the dates.

export type LetterLanguage = 'FR' | 'EN' | 'DE';

export const letterLanguageOf = (language: string | null | undefined): LetterLanguage =>
  language === 'EN' || language === 'DE' ? language : 'FR';

const WORDS: Record<LetterLanguage, { male: string; female: string; none: string; locale: string }> = {
  FR: { male: 'Monsieur', female: 'Madame', none: 'Madame, Monsieur', locale: 'fr-CH' },
  EN: { male: 'Mr', female: 'Ms', none: 'Dear Sir or Madam', locale: 'en-GB' },
  DE: { male: 'Herr', female: 'Frau', none: 'Sehr geehrte Damen und Herren', locale: 'de-CH' },
};

const fold = (value: string) => value.trim().toLowerCase().replace(/\.$/, '');
const MALE = new Set(['monsieur', 'm', 'mr', 'herr', 'signor']);
const FEMALE = new Set(['madame', 'mme', 'mrs', 'ms', 'frau', 'signora']);

const genderOf = (title: string | null | undefined): 'male' | 'female' | null => {
  if (!title?.trim()) {
    return null;
  }
  const folded = fold(title);
  return MALE.has(folded) ? 'male' : FEMALE.has(folded) ? 'female' : null;
};

/** {{titre_client}}: the title in the client's language - in German the whole formula with the last name - else "Madame, Monsieur". */
export const greetingOf = (title: string | null | undefined, lastName: string | null | undefined, language: LetterLanguage): string => {
  const words = WORDS[language];
  const gender = genderOf(title);
  if (language === 'DE') {
    const name = lastName?.trim();
    if (gender && name) {
      return gender === 'male' ? `Sehr geehrter Herr ${name}` : `Sehr geehrte Frau ${name}`;
    }
    return words.none;
  }
  if (gender) {
    return gender === 'male' ? words.male : words.female;
  }
  return title?.trim() || words.none;
};

/** "24 septembre 2026", "24. September 2026" - a date as the PDF prints it in that language. */
export const formatLongDateIn = (date: Date, language: LetterLanguage): string =>
  date.toLocaleDateString(WORDS[language].locale, { day: 'numeric', month: 'long', year: 'numeric' });
