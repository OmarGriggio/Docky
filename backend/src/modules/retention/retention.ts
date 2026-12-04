// How long Docky keeps what it collects - the promises of the privacy policy
// and the terms (frontend/public/legal/). Pure - see retention.test.ts; the
// daily job applying them is retention.service.ts.

const DAY = 24 * 60 * 60 * 1000;

// Logins (e-mail, IP address, browser) and recorded errors: a year.
export const LOGIN_HISTORY_MONTHS = 12;
export const ERROR_GROUP_MONTHS = 12;

// A one-time link (e-mail confirmation, forgotten password, session) is
// kept a day past its expiry, then deleted - long enough to tell "expired"
// from "made up" right after.
export const SPENT_TOKEN_DAYS = 1;

// A signup whose e-mail was never confirmed is deleted after a week - it
// holds its address (unique) and can't log in anyway; its link lasts a day,
// a new one can be asked for meanwhile.
export const UNCONFIRMED_SIGNUP_DAYS = 7;

// A trial nobody subscribed to is deleted this long after it ended...
export const ABANDONED_TRIAL_DAYS = 90;
// ...once its admins have been warned by e-mail at least this long before.
export const DELETION_NOTICE_DAYS = 14;

export const monthsBefore = (now: Date, months: number): Date => {
  const date = new Date(now);
  date.setUTCMonth(date.getUTCMonth() - months);
  return date;
};

export const daysBefore = (now: Date, days: number): Date => new Date(now.getTime() - days * DAY);

// A trial that ended before this is warned: its deletion is then
// DELETION_NOTICE_DAYS away.
export const warnTrialsEndedBefore = (now: Date): Date => daysBefore(now, ABANDONED_TRIAL_DAYS - DELETION_NOTICE_DAYS);

// The day a warned trial is deleted - ABANDONED_TRIAL_DAYS after its end,
// but never less than DELETION_NOTICE_DAYS after the warning (a warning sent
// late, the job having been down, still gives the full notice).
export const deletionDateFor = (trialEndsAt: Date, warnedAt: Date): Date =>
  new Date(Math.max(trialEndsAt.getTime() + ABANDONED_TRIAL_DAYS * DAY, warnedAt.getTime() + DELETION_NOTICE_DAYS * DAY));

// A date as written in Switzerland, by Swiss time: 03.12.2026.
export const swissDate = (date: Date): string =>
  date.toLocaleDateString("de-CH", { timeZone: "Europe/Zurich", day: "2-digit", month: "2-digit", year: "numeric" });
