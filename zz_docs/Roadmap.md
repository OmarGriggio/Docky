# Roadmap to a sellable product

Written 2026-11-13 (version 1.2.3), from an honest review of what Docky lacks to be sold. Worked through one item at a time, roughly in this order - tick an item once it's shipped, with its version.

**Where it stands**: technically above an average MVP (server-side business rules, audited tenant isolation, exact amounts, integration tests, CI/CD, verified backups, compliant QR-bills). What's missing is mostly what lets a customer use it **on their own** and what covers them **legally**.

**Rough distance**, solo and part-time:
- a few **pilot companies** (French-speaking, onboarded by hand): **2-3 months** - phases 1 and 2;
- a **self-service product** (found, paid for and used without the developer): **9-12+ months** - phase 3 too.

## Phase 1 - Before the first paying customer

- [ ] **Email sending** - the base the next items need (SMTP/transactional provider, sender domain, templates FR/EN). The base done (2026-12-02): Infomaniak's SMTP, `shared/email/email.ts`.
  - [x] **Forgot password** - today a customer who forgets it is stuck until someone edits the database. Done 2026-12-02, see [features/auth-and-roles.md](features/auth-and-roles.md).
  - [x] Email verification on registration. Done 2026-12-02 - an account signing up on its own can't log in before following the e-mailed link, see [features/auth-and-roles.md](features/auth-and-roles.md).
  - [x] Sending quotes, invoices and reminders from the app, PDF attached (was already on the roadmap). Done 2026-12-04 (on `develop`, next release) - the admin only, a quote or invoice while it's a draft (it becomes SENT), a reminder by hand once sent (never automatic), the texts in the templates, 5 a day on a trial and 15 once paying, see [features/document-emails.md](features/document-emails.md).
- [ ] **Configurable modules** (decided 2026-11-18 - until then, only documents had settings: colors, template, font, texts). The three worth the most, in this order:
  - [x] **Document numbering** - the company's own format and the number it continues from, so a company moving to Docky keeps its series - quotes and invoices, then clients and resources too (Paramètres > Numérotation - on `develop`, next release).
  - [x] **Reminder levels** (on `develop`, next release) - 1st, 2nd reminder and formal notice, each with its delay after the due date, its own text and optional fees; the dashboard lists the invoices to remind. Cash collection is a small company's real problem. *(Moved up from phase 2.)*
  - [x] **Permissions by role** - what an employee (USER) may see and do per module, e.g. the calendar and job sites without prices or invoicing; until then a USER saw every amount, so an owner wouldn't give Docky to their workers.
    - [x] **Step A** - per module, hidden / read / edit, set by the company's admin (Paramètres > Droits des employés), enforced on every route and followed by the screens (on `develop`, next release).
    - [x] **Step B - "Voir les prix"** - without it, no price, total or amount anywhere (removed server-side; quotes, invoices and the dashboard hidden), and an employee saving a chantier's resources keeps the stored prices instead of wiping them (lines matched to the ones they replace; a new catalog line at the catalog's price, a typed one at 0 for the admin to price) (on `develop`, next release).
  - Later: job site types per company (a known gap - `project_types` is global), several VAT rates, the calendar's working hours.
- [ ] **A company admin manages its own users** - adding, deactivating, resetting employees is `PLATFORM_ADMIN`-only today (see [features/auth-and-roles.md](features/auth-and-roles.md)); a customer can't do it themselves.
- [ ] **Credit notes ("notes de crédit")** - only cancelling exists; a discount granted afterwards or a partial refund needs one.
- [ ] **Export for the accountant ("fiduciaire")** - invoices, payments (and credit notes) over a period, as CSV/Excel at least; ideally a format Bexio/Abacus/Banana import. Often the deciding point for a Swiss SME.
- [x] **Date or period of the service on invoices** - required by art. 26 LTVA (VAT): "Prestation du / au" on the invoice, prefilled from the chantier's planned dates, printed under the reference (on `develop`, next release). Check the exact wording with an accountant.
- [ ] **Legal framework** - first drafts of the four texts in [legal/](legal/) (2026-12-03), with what is still open; a lawyer to review them, the seller (a sole proprietorship) to register:
  - [x] Terms of service and a privacy policy (nLPD), linked from the app - drafted, shown at `/legal/:doc`, accepted at signup with their version recorded (2026-12-03); the lawyer's review still to do.
  - [x] What's kept how long, enforced: logins and errors 12 months, abandoned trials warned then deleted 90 days after their end (2026-12-03).
  - [ ] A data processing agreement with each customer (Docky holds their own clients' data).
  - [ ] Disclose that the AI document scanner sends documents to Infomaniak - if it's ever switched back on (the privacy policy doesn't mention it).
  - [ ] Export / deletion of a company's data on request. Deletion done (2026-12-02, by the platform admin - Paramètres > Entreprises); export still to do.
  - [ ] Ten-year retention of invoices (art. 958f CO) - largely in place (archive instead of delete, sent invoices frozen), to be guaranteed and documented.
- [ ] **Infrastructure**:
  - [ ] A real domain name and a professional email address (instead of `sslip.io`) - the domain done (`docky-app.ch`, the app on `app.docky-app.ch` since 2026-12-02), the email address still to set up.
  - [ ] An off-server backup copy - losing the VPS loses the database and its backups together today.
  - [ ] Close the known security gaps: Content-Security-Policy, CORS restricted to the app's origin, refresh token rotation (see CLAUDE.md's Known gaps).
  - [ ] Two-factor authentication, at least for admins.

## Phase 2 - Real use, then pilots

- [ ] **Company 1 runs on Docky for real** for 2-3 months - the best test there is; note every friction.
- [ ] **Payment matching from a bank file** - import a camt.054/camt.053, match payments by their reference (in place since 1.2.3), propose a match for those without one, mark invoices paid once confirmed. Needs a real, anonymized camt file from a bank.
- [ ] **QR reference with a bank customer id (BESR-ID)** - some banks require one at the start of a QR reference with a QR-IBAN; a field to add if a pilot's bank does.
- [ ] **Deposits' ergonomics** - to be reworked (noted when they shipped in 1.2.0).
- [ ] **A website for Docky** - before looking for pilots (nothing to send them otherwise). A marketing site apart from the app (`docky.ch` / `app.docky.ch`): home, features (quotes, QR invoices, reminders, chantiers, planning), pricing, the demo account, contact, the legal pages; help, blog and German later. Leaning towards Astro + Tailwind (fast, good for search engines, texts in Markdown, static hosting) over Angular (heavy for a showcase) or a no-code builder (monthly fee, less control). In order: positioning and the one-sentence promise, the texts first, a wireframe, the design (logo, `#037a3f`, real screenshots), the build, then local SEO and privacy-friendly analytics (Plausible/Umami, nLPD). Needs the real domain name, a first pricing and the legal texts. **Started 2026-12-01**: a mockup and the decisions so far (pricing CHF 29.90/month or 300.-/year) in [Website.md](Website.md).
- [ ] **2-3 pilot companies** in French-speaking Switzerland, at a reduced price in exchange for feedback.

## Phase 3 - Selling beyond a few pilots

- [ ] **German** - UI and PDFs; two thirds of Switzerland. Without it, the market is Romandie only.
  - [x] **The app in German** (Paramètres > Langue: Deutsch - every screen, Swiss German wording; on `develop`, next release).
  - [x] **The PDFs in German** for a DE client (labels, the QR-bill's official German texts, dates, greetings, the default reminder texts; on `develop`, next release). The introduction and conclusion stay the template's own text (a "Standard DE" template for German clients).
- [ ] **Billing the SaaS itself** - plans, trial period, payment (Stripe or a QR invoice), suspension when unpaid.
- [ ] **Support** - online help, a contact channel, a response time, and a plan for when the only developer is away.
- [ ] Stock module and long-term purchase tracking (README's earlier roadmap).

## Positioning

Competitors: Bexio, AbaNinja (free), Cashctrl, Banana for general invoicing; Sorba, Messerli for construction trades. Docky won't win on "quotes and invoices" in general - its angle is **the trade**: quote → chantier → invoice, deposits, site planning, simple and in French. Keep to that rather than becoming one more general invoicing tool.
