import { describe, expect, it } from 'vitest';
import { formatIban, ibanProblem } from './iban';

describe('formatIban', () => {

  it('writes it in groups of four, 26 characters for a Swiss one', () => {
    expect(formatIban('ch9300762011623852957')).toBe('CH93 0076 2011 6238 5295 7');
    expect(formatIban('CH93 00762011 6238  52957')).toBe('CH93 0076 2011 6238 5295 7');
    expect(formatIban('CH93 0076 2011 6238 5295 7')).toHaveLength(26);
    expect(formatIban('')).toBe('');
    expect(formatIban(null)).toBe('');
  });

});

describe('ibanProblem', () => {

  it('takes a Swiss or Liechtenstein IBAN, spaces and case aside', () => {
    expect(ibanProblem('CH93 0076 2011 6238 5295 7')).toBeNull();
    expect(ibanProblem('ch9300762011623852957')).toBeNull();
    expect(ibanProblem('CH44 3199 9123 0008 8901 2')).toBeNull();
  });

  it('is nothing for an empty one - the field is optional', () => {
    expect(ibanProblem('')).toBeNull();
    expect(ibanProblem('   ')).toBeNull();
    expect(ibanProblem(null)).toBeNull();
  });

  it('says what is wrong', () => {
    expect(ibanProblem('CH12 1234 1234 1234 1')).toBe('length');
    expect(ibanProblem('FR7630006000011234567890189')).toBe('country');
    expect(ibanProblem('CH9300762011623852958')).toBe('checksum');
  });

});
