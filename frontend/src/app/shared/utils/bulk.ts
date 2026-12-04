import { catchError, from, map, mergeMap, Observable, of, toArray } from 'rxjs';

// What a list's "Archiver (n)" / "Restaurer (n)" did: how many went
// through, how many the backend refused, and the last refusal - shown once.
export interface BulkResult {
  done: number;
  failed: number;
  lastError: unknown;
}

const BULK_CONCURRENCY = 4;

/** Runs `action` on every item, a few at a time, never stopping at a refusal - each one counted. */
export const runBulk = <T>(items: T[], action: (item: T) => Observable<unknown>): Observable<BulkResult> =>
  from(items).pipe(
    mergeMap(item => action(item).pipe(
      map(() => ({ ok: true as const })),
      catchError(error => of({ ok: false as const, error })),
    ), BULK_CONCURRENCY),
    toArray(),
    map(results => results.reduce<BulkResult>(
      (result, outcome) => outcome.ok
        ? { ...result, done: result.done + 1 }
        : { ...result, failed: result.failed + 1, lastError: outcome.error },
      { done: 0, failed: 0, lastError: null },
    )),
  );
