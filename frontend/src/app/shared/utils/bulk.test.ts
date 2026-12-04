import { describe, expect, it } from 'vitest';
import { firstValueFrom, of, throwError } from 'rxjs';
import { runBulk } from './bulk';

describe('runBulk', () => {
  it('runs every item and counts what went through', async () => {
    const seen: number[] = [];
    const result = await firstValueFrom(runBulk([1, 2, 3], id => { seen.push(id); return of(id); }));
    expect(result).toEqual({ done: 3, failed: 0, lastError: null });
    expect(seen.sort()).toEqual([1, 2, 3]);
  });

  it('never stops at a refusal - counts it and keeps the last error', async () => {
    const result = await firstValueFrom(runBulk([1, 2, 3], id => id === 2 ? throwError(() => 'refused') : of(id)));
    expect(result).toEqual({ done: 2, failed: 1, lastError: 'refused' });
  });

  it('answers at once for nothing selected', async () => {
    expect(await firstValueFrom(runBulk([], () => of(null)))).toEqual({ done: 0, failed: 0, lastError: null });
  });
});
