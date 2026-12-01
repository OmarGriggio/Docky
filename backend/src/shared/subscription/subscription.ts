// A company's subscription (040_add_company_subscription.sql): a free trial
// for a company that signed up on its own, then read-only once it's over
// until it pays. Pure - see subscription.test.ts.

export type SubscriptionStatus = "TRIAL" | "ACTIVE";

export interface Subscription {
  subscription_status: SubscriptionStatus;
  trial_ends_at: Date | string | null;
}

// How long a free trial lasts - long enough for a construction company to
// send a real invoice or two.
export const TRIAL_DAYS = 30;

const DAY = 24 * 60 * 60 * 1000;

export const trialEndFrom = (start: Date, days = TRIAL_DAYS): Date => new Date(start.getTime() + days * DAY);

/** A trial whose end has passed - the company is read-only until it pays. */
export const isTrialExpired = (subscription: Subscription, now: Date): boolean =>
  subscription.subscription_status === "TRIAL"
  && subscription.trial_ends_at !== null
  && new Date(subscription.trial_ends_at).getTime() <= now.getTime();

/** A company as sent to the app: whether its trial is over and how many days it has left, by the server's clock. */
export const withSubscriptionState = <T extends Subscription>(company: T, now: Date) => ({
  ...company,
  trial_expired: isTrialExpired(company, now),
  trial_days_left: trialDaysLeft(company, now),
});

/** Whole days left in a trial, the current one counting (0 once over); null for a paying company. */
export const trialDaysLeft = (subscription: Subscription, now: Date): number | null => {
  if (subscription.subscription_status !== "TRIAL" || subscription.trial_ends_at === null) {
    return null;
  }
  return Math.max(0, Math.ceil((new Date(subscription.trial_ends_at).getTime() - now.getTime()) / DAY));
};

// Writes an expired trial may still make: none of them changes its data.
// Its own UI language, a browser error report, a template's live preview and
// a numbering format's (shown, nothing saved), a standalone QR-bill slip
// (printed, nothing saved).
const ALWAYS_ALLOWED: { method: string; path: RegExp }[] = [
  { method: "PATCH", path: /^\/user\/language\/?$/ },
  { method: "POST", path: /^\/error-log\/client\/?$/ },
  { method: "POST", path: /^\/template\/\d+\/preview\/?$/ },
  { method: "POST", path: /^\/numbering\/[A-Za-z_]+\/preview\/?$/ },
  { method: "POST", path: /^\/pdf\/qr-bill-slip\/?$/ },
];

/**
 * Whether a request changes the company's data - refused once its trial is
 * over. Reads (GET, HEAD, OPTIONS) never do; `path` is the full one
 * (`req.baseUrl + req.path`, "/document/12/status").
 */
export const isWriteRequest = (method: string, path: string): boolean => {
  const verb = method.toUpperCase();
  if (verb === "GET" || verb === "HEAD" || verb === "OPTIONS") {
    return false;
  }
  return !ALWAYS_ALLOWED.some(allowed => allowed.method === verb && allowed.path.test(path));
};
