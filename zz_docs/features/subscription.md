# Subscription and free trial

A company that signs up on its own gets a free trial in a real company of its own - not the shared demo - and keeps everything it built when it subscribes: converting is a status changing, nothing copied or moved. Since 2026-12-01 (`040_add_company_subscription.sql`). Steps still to come: a public signup page, an email check, online payment, a rule for abandoned trials - see [Website.md](../Website.md) and the Roadmap.

## Backend

- **`companies.subscription_status`** `TRIAL | ACTIVE` (default `ACTIVE` - every company that existed before is paying) and **`trial_ends_at`** (`TIMESTAMPTZ`, required for a `TRIAL`, null for `ACTIVE` - both checked by constraints). "Expired" isn't stored: a `TRIAL` whose `trial_ends_at` has passed, so nothing has to run when a trial ends. Never written through `PUT /company/:id` (not in the repository's `COLUMNS`).
- **Rules** - `shared/subscription/subscription.ts`, pure, tested: `TRIAL_DAYS` (30), `trialEndFrom`, `isTrialExpired`, `trialDaysLeft` (whole days, today counting, 0 once over), `withSubscriptionState` (adds `trial_expired`/`trial_days_left` by the server's clock - what `GET /company` and `GET /company/:id` send), `isWriteRequest`.
- **A trial starts at registration**: `POST /user`'s public path (`createUserService`) sets `TRIAL` until 30 days later, in the same transaction as the company and its admin. A company made by the platform admin (`POST /company`) is `ACTIVE`.
- **Read-only once over**, enforced in `authenticate` itself (`auth.middleware.ts` - so no route can forget it): a request that writes (`isWriteRequest`: anything but GET/HEAD/OPTIONS) from an expired trial's user is a **402 `TRIAL_EXPIRED`**, one primary-key read of the company per write request. Still allowed, since none changes the company's data: `PATCH /user/language`, `POST /error-log/client`, `POST /template/:id/preview`, `POST /numbering/:type/preview`, `POST /pdf/qr-bill-slip`. Every read works - lists, documents, PDFs. Nothing is ever deleted when a trial ends. The platform admin is never bound (impersonating keeps its role). A new read-like POST route must be added to `ALWAYS_ALLOWED`, or an expired trial can't use it.
- **`PATCH /company/:id/subscription`** (`PLATFORM_ADMIN` only): `{ status: "ACTIVE" }` (paid - by hand until payments are online) or `{ status: "TRIAL", trial_ends_at }` (extend), anything else a 400 `SUBSCRIPTION_INVALID`, an unknown company a 404.

## Frontend

- `shared/services/subscription.service.ts`'s `SubscriptionService.state` - `{ trial, expired, daysLeft }` from `GET /company/:id`, loaded when someone logs in or switches company, refreshed when a change comes back as a 402 (`trialExpiredInterceptor` - a trial can end mid-session).
- `shared/subscription-banner` (in `app.html`, above every page, plain markup - the shell is in the initial bundle): "Essai gratuit : encore N jours." during a trial, "Ton essai gratuit est terminé." once over (everything kept, readable and printable, subscribe to change anything). Nothing for a paying company.
- A refused change shows `notifications.codes.TRIAL_EXPIRED`, whatever page sent it: `shared/interceptors/trial-expired.interceptor.ts` catches every 402, refreshes the banner and calls `NotificationService.trialExpired()` (once for a burst of refused requests) - a form showing its own inline error (a client, a resource, the company profile...) says why too. `NotificationService.error` then stays quiet on a 402, as on a 401. Buttons aren't hidden: the banner and the message say why.
- Paramètres > Entreprises (platform admin): each company's subscription ("Abonnée", "Essai - N j", "Essai terminé"), "Activer" and "+30 jours" (from the trial's end while it runs, else from today) on a trial.

## Tested

`subscription.test.ts` (the rules, which requests write), `trial.test.ts` (a registration starts a 30-day trial, existing companies paying, an expired trial reads but every write is a 402 changing nothing - employees too, the UI language still switches, the platform admin activates or extends, invalid bodies, a company's own admin can't).
