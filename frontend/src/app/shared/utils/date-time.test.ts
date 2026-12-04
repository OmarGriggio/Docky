import { describe, expect, it } from 'vitest';
import { formatDateTime } from './date-time';

describe('formatDateTime', () => {

  it('gives the day and the time, two digits each, in local time', () => {
    expect(formatDateTime(new Date(2026, 0, 5, 9, 7))).toBe('05.01.2026 09:07');
    expect(formatDateTime(new Date(2026, 11, 24, 18, 30).toISOString())).toBe('24.12.2026 18:30');
  });

});
