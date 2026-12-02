import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

// What's wrong with an IBAN a QR-bill would be paid to - the same rule as
// the backend's (payment-reference.ts's isValidSwissIban, checked when the
// company's profile is saved): Swiss or Liechtenstein, 21 characters, its
// modulo 97 check digits right. Null when it's fine, or empty (optional).
export type IbanProblem = 'length' | 'country' | 'checksum';

const compact = (value: string) => value.replace(/\s+/g, '').toUpperCase();

// ISO 13616: the first four characters moved to the end, letters as 10-35,
// the whole number modulo 97 must be 1 - computed piece by piece, it's far
// longer than a JavaScript number holds.
const mod97 = (iban: string): number => {
  const digits = (iban.slice(4) + iban.slice(0, 4))
    .split('')
    .map(char => (/[A-Z]/.test(char) ? String(char.charCodeAt(0) - 55) : char))
    .join('');
  let remainder = 0;
  for (const digit of digits) {
    remainder = (remainder * 10 + Number(digit)) % 97;
  }
  return remainder;
};

export const ibanProblem = (value: string | null | undefined): IbanProblem | null => {
  const iban = compact(value ?? '');
  if (iban === '') {
    return null;
  }
  if (!/^(CH|LI)/.test(iban)) {
    return 'country';
  }
  if (!/^(CH|LI)\d{2}[0-9A-Z]{17}$/.test(iban)) {
    return 'length';
  }
  return mod97(iban) === 1 ? null : 'checksum';
};

// The way an IBAN is written: groups of four, uppercase - 21 characters, 26
// with its 5 spaces ("CH93 0076 2011 6238 5295 7"). What the field shows,
// put back in shape when it's left.
export const formatIban = (value: string | null | undefined): string =>
  compact(value ?? '').replace(/(.{4})(?=.)/g, '$1 ');

// For a reactive form's IBAN field: { iban: 'length' | 'country' | 'checksum' }.
export const swissIbanValidator: ValidatorFn = (control: AbstractControl): ValidationErrors | null => {
  const problem = ibanProblem(control.value);
  return problem ? { iban: problem } : null;
};
