import { describe, expect, it } from 'vitest';
import { formatLongDateIn, greetingOf, letterLanguageOf } from './client-greeting';

describe('greetingOf', () => {
  it('greets in German with the whole formula and the last name', () => {
    expect(greetingOf('Monsieur', 'Müller', 'DE')).toBe('Sehr geehrter Herr Müller');
    expect(greetingOf('Frau', 'Meier', 'DE')).toBe('Sehr geehrte Frau Meier');
    expect(greetingOf(null, 'Meier', 'DE')).toBe('Sehr geehrte Damen und Herren');
  });

  it('prints the title in French or English, a title it does not know as typed', () => {
    expect(greetingOf('Herr', 'Müller', 'FR')).toBe('Monsieur');
    expect(greetingOf('Madame', null, 'EN')).toBe('Ms');
    expect(greetingOf('Maître', null, 'FR')).toBe('Maître');
    expect(greetingOf(null, null, 'FR')).toBe('Madame, Monsieur');
  });
});

describe('letterLanguageOf and formatLongDateIn', () => {
  it('prints French for a language without labels, dates in each language', () => {
    expect(letterLanguageOf('IT')).toBe('FR');
    expect(letterLanguageOf('DE')).toBe('DE');
    expect(formatLongDateIn(new Date(2026, 2, 5), 'DE')).toBe('5. März 2026');
    expect(formatLongDateIn(new Date(2026, 2, 5), 'FR')).toBe('5 mars 2026');
  });
});
