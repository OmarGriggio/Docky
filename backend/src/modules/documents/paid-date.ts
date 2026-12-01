import { AppError } from "../../shared/types/errors";

// The day an invoice was paid (documents.paid_date). Pure - see
// paid-date.test.ts.

// Today in Switzerland, as "YYYY-MM-DD" - not the server's own time zone
// (UTC in a container: just after midnight in Switzerland it's still
// yesterday there).
export const swissToday = (now = new Date()): string =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Zurich", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);

const invalid = () => new AppError("A payment date must be a YYYY-MM-DD date, not in the future", 400, "PAID_DATE_INVALID");

/**
 * What a request's payment date becomes: today when none is given, else the
 * day given - a real one ("2026-02-31" isn't), not after today (a payment
 * can't have happened yet). `today` as swissToday() gives it.
 */
export const paidDateOf = (value: unknown, today: string): string => {
  if (value === undefined || value === null || value === "") {
    return today;
  }
  const text = typeof value === "string" ? value : "";
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!match) {
    throw invalid();
  }
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day || text > today) {
    throw invalid();
  }
  return text;
};
