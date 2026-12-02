# Decisions log

This file tracks technical choices that had more than one reasonable option, along with the why — not just "what was done" (already in `CLAUDE.md` and git history), but **what was turned down and why**. Check here before reopening a decision.

## Hosting: a real VM (Infomaniak) over a PaaS, Nginx over Caddy

**Context**: needed somewhere to run backend + Postgres in "prod", free-or-cheap, that doesn't sleep on inactivity, and — since this is a learning project — chosen partly for what it teaches.

**Options compared**: Cloud Run / Railway (easy, but hide the OS/reverse proxy entirely, and Railway lost its free tier) · Oracle Free VM (generous specs, flaky provisioning) · GCP `e2-micro` (free, but 1GB RAM risks OOM during a rebuild) · Hetzner (cheap, reliable, no free tier) · **Infomaniak (chosen)**: same price bracket as Hetzner, but Swiss-hosted — a real differentiator for a SaaS aimed at Swiss construction companies (data sovereignty, CHF billing, French support).

**A real VM over any PaaS, deliberately**: more work (SSH hardening, Docker by hand, firewall, hand-rolled reverse proxy, manual redeploy) — but that work is the point for a CV-driven learning project; a PaaS would teach almost nothing about how a server actually works.

**Nginx over Caddy**: Caddy is simpler (automatic HTTPS, one-line config), but Nginx is the more recognized skill for a CV, and doing the manual certbot step once is itself worth having done. Chosen for résumé value, not technical superiority here.

**Two firewalls**: `ufw` alone wasn't enough — Infomaniak's Cloud panel has its own network firewall too. See [Difficulties.md](Difficulties.md) for how that got found.

**HTTPS without buying a domain**: Let's Encrypt won't certify a bare IP. **Chosen**: [sslip.io](https://sslip.io) — a free service that resolves `<ip-with-dashes>.sslip.io` to that IP automatically, no signup, no DNS to manage — good enough for Let's Encrypt to treat as a real hostname and issue a trusted cert against. **Turned down**: buying a real domain (the actual "right" answer eventually, just deferred — costs money and this is a learning/portfolio project first); a self-signed cert (free, but browsers show a hard warning, worse than plain HTTP for a first impression). **Since 2026-12-02** the app has a real domain, `app.docky-app.ch` (`docky-app.ch` itself is for the marketing site, see [Website.md](Website.md)) - the sslip.io address keeps its certificate and only redirects there.

**CI/CD build strategy**: GitHub Actions gates deploy on tests passing, then SSHes in and runs the same `docker compose ... --build` the manual redeploy always used — builds happen on the VPS itself. **Turned down (for now)**: building images in CI and pushing to a registry (ghcr.io) so the VPS only pulls — lighter load on a "Lite" VPS plan, but real added setup (registry auth, compose pointing at image tags instead of build contexts). Revisit if the VPS ever struggles with the build load; not worth the complexity pre-emptively.

## Invoicing schema gaps

Surfaced by comparing Docky against Odoo's invoicing app; worked through schema-first, then matching backend logic.

**1. Document numbering** — was `UNIQUE` globally (would've blocked two companies both using `INVOICE-2026-0001`); changed to `UNIQUE (company_id, number)`. Generated in `document.service.ts` as `{OFF|FAC}-{year}-{4-digit seq}` (French prefixes, matching the seed data/PDF convention — not `INV_YYYY_00001` as first floated). Sequence found via `LIKE 'FAC-2026-%' ORDER BY number DESC LIMIT 1` rather than a counter table — works because the zero-padded suffix keeps lexicographic and numeric order in sync; simpler for this project's write volume, revisit only on a real collision. **Revisited 2026-10-30**: the integration tests produced that collision (two creations at once reading the same last number - see [Difficulties.md](Difficulties.md)). Kept the `LIKE` lookup and added a transaction-scoped advisory lock per company + prefix around read-and-insert, rather than switching to a counter table (a new table, its rows to seed per company/type/year, for the same guarantee) or retrying on the unique violation (works for the number, but not for the "chantier already invoiced" check that raced the same way).

**2. Client address on a document** — considered snapshotting the address (or a `billing_address_id` FK) so a document's printed address can't drift if the client's address is later edited. **Turned down for now**: still resolved dynamically from the client's primary address; simpler, no schema change, revisit if it causes a real problem. **Reversed 2026-11-12**: a client who moves changed the address on invoices already sent. Now the name and address are copied onto the document (`billed_address`) once it leaves DRAFT. The payment reminder is the exception: a new letter, it goes to the current address.

**3. Flexible document lines** — settled on a real `document_sections` table (`id`, `company_id`, `document_id`, `position`, `title`, `is_active`), with `document_lines.section_id NOT NULL` referencing it, `position` on a line scoped to its section, and `document_lines.type` back to `MATERIAL`/`SERVICE` only (both always priced, `quantity`/`unit_price` `NOT NULL`). **Turned down first, then reopened**: a flat `document_lines` list with `SECTION`/`NOTE` as extra `type` values acting as in-list markers, no join — matched how Odoo's own invoice lines work, tried first (2026-09-02), reversed (2026-09-09) once a per-section subtotal turned out to be needed after all; see [Difficulties.md](Difficulties.md) for why the flat version couldn't answer that. The invoice and quote PDFs print sections (a per-section recap on page 1, the itemized lines per section after it).

**4. VAT and payment terms** — added `vat_rate NUMERIC(5,2)` on `documents` (one rate per document, not per line — Switzerland has a single standard rate), applied by `computeDocumentTotals`. Plus `payment_terms TEXT` and `due_date DATE` as two separate, directly-set columns (no parsing one from the other).

**Verified**: fresh-Postgres migration, `tsc`/tests green, live end-to-end (auto-numbering, forced-null section line, VAT math, PDF still renders).

## Refresh tokens: httpOnly cookie + DB-tracked, no rotation, reactive interceptor

**1. Where the token lives** — `httpOnly` cookie (current, `SameSite=Lax`, `Path=/`): frontend JS can never read it, mitigating XSS token theft. Back/front turned out to already be same-site in every real deployment shape (`ng serve`'s proxy in dev, nginx in prod), so the CSRF surface this opens is small and `SameSite=Lax` covers it as a first pass. **Turned down**: `localStorage` — picked first, then revised once XSS mitigation mattered more than the convenience it offered (see [Difficulties.md](Difficulties.md)); in-memory-only (safest, but logs the user out on every refresh without also adding a cookie for silent refresh).

**2. Can the backend revoke it early** — DB-tracked, no rotation (chosen): a `refresh_tokens` table (`user_id`, `token_hash`, `expires_at`, `revoked_at`, only the hash stored) lets `/auth/logout` actually invalidate server-side. **Turned down**: fully stateless (zero new table, but a stolen/logged-out token stays valid its full 7 days); rotation (most secure, detects reuse as a compromise signal, but real added complexity for a solo project with no real client data yet — natural next step if this needs hardening).

**3. How refresh is triggered** — reactive inside `auth.interceptor.ts` (chosen): already catches 401s, extended to retry once after a refresh; concurrent 401s dedupe through one cached in-flight `Observable`. **Turned down**: a proactive timer — avoids ever failing first, but an extra moving part for marginal gain.

## Archive instead of delete (`is_active`)

**Choice**: `is_active BOOLEAN DEFAULT TRUE` on clients/suppliers/projects/documents/resources; `PATCH /:id/archive`/`/:id/unarchive` replace `DELETE`.

- **For**: invoicing data should never truly disappear (accounting traceability); reversible; reuses a pattern that already half-existed.
- **Against**: one more thing to filter everywhere (`WHERE is_active = true`); doesn't address GDPR deletion requests (not urgent, no real client data yet).
- **Turned down**: keeping both `DELETE` and archive — one action per row is simpler to maintain on both sides.

## Identifier for archive/unarchive routes: `:id` everywhere

`PATCH /client/:id/archive` (numeric id in the URL) instead of the old `DELETE /client` taking `client_number` in the body — consistent with `project`/`document`, more RESTful, a single kind of identifier to document. Cost: a real API contract change, not just an addition.

## Rate limiting: 20 attempts / 15 min, in-memory

`express-rate-limit`, in-process counter (not Redis) — zero extra infra, plenty for a single backend instance; 20 rather than the usual 5-10 default so a mistyped password twice doesn't lock someone out. Limit: if several backend instances ever run behind a load balancer, each keeps its own counter (real limit becomes `20 × instances`) — not a problem with a single container.

**Related**: `app.set("trust proxy", 1)` added even without a load balancer of Omar's own, since most hosts already proxy traffic on even a "no infra" plan — without it `req.ip` would always be the proxy's IP and rate limiting would silently become useless.

## Dockerfile: a single multi-stage file (`dev`/`build`/`prod`)

One `Dockerfile` with `dev`/`build`/`prod` stages selected via `target:` — single source of truth for shared steps, dev flow unchanged, prod image stays separate and lighter (269 MB vs 315 MB measured). **Turned down**: two separate files — simpler in isolation, but duplicates shared steps and is easy to let drift.

## API URLs: `environment.ts` (native Angular) rather than a runtime config

`environment.ts`/`environment.prod.ts` swapped at build time via `angular.json`'s `fileReplacements` — standard mechanism, no dependency, no secret involved so both files can be committed. Limit: the prod URL is frozen at build time — a runtime `config.json` would be needed if the same image ever had to serve several environments; not needed now.

## Initial bundle too big: lazy-loading routes, not raising the budget

Every route in `app.routes.ts` uses `loadComponent` — fixed the actual cause (the whole app loading at once) rather than the symptom: 1.21 MB → 485 KB initial. **Turned down**: just raising the `angular.json` budget — would have hidden a real problem instead of fixing it.

## i18n: Transloco (runtime) over `@angular/localize` (compile-time)

Language is a per-user setting (`users.language`), switchable without a reload — Transloco loads `public/i18n/{lang}.json` at runtime via `TranslocoService`, one single build either way. **Turned down**: `@angular/localize` — translates at compile time, so changing language means loading a *different build* (its own bundle per locale), which doesn't fit a setting toggled live in the app, and would need a multi-bundle build/nginx setup this project doesn't have.

## Error handling: an `AppError` hierarchy + a single middleware

`NotFoundError`/`ConflictError`/`UnauthorizedError`/`ForbiddenError` (all `extends AppError`), one error middleware at the end of `app.ts`, no `try/catch` in controllers — Express 5 forwards rejected promises automatically. Depends on Express 5 (4 would've needed a wrapper); not an issue, already on 5.

## Roles: `company_id` stays `NOT NULL`, platform admin created by hand

**Choice**: no nullable column, no separate table — `company_id` stays required even for `PLATFORM_ADMIN` (assigned a real company, unrelated to their permissions which come solely from `role`). No API creates a `PLATFORM_ADMIN`; inserted by hand in the DB.

- **For**: zero type change elsewhere (`company_id: number` stays true everywhere); the `NOT NULL` constraint itself blocks any other creation path; sufficient while there's no need for plural "platform staff".
- **Turned down**: nullable `company_id` (more correct conceptually, but `number | null` threaded through every controller using `req.user.company_id`, for no current need); a separate `platform_admins` table (architecturally cleanest, but doubles auth/login logic — worth it only as a real commercial product with a support team).
- **Cross-company access ("impersonation") — built (2026-09-15)**: `POST /auth/impersonate/:companyId` (`PLATFORM_ADMIN` only) issues a **new access token with that company's `company_id` swapped in, but `role` staying `PLATFORM_ADMIN`** (not switched to `ADMIN`) — every endpoint's own `req.user.company_id` scoping does the rest for free, nothing else needed touching for that part. The frontend keeps the platform admin's real token in a second `localStorage` slot (`AuthService.impersonateCompany`/`returnToPlatformView`) to switch companies or return to the platform view without a backend round-trip. Chosen over a nullable `company_id` + `?company=X` param specifically because every existing endpoint already trusts `req.user.company_id` unconditionally.
  - **Refresh-token question, resolved**: left deliberately unsolved rather than taught to `POST /auth/refresh` — an impersonated session is capped at one access token's lifetime (5h) and isn't renewable through refresh; once it expires the frontend asks the platform admin to pick the company again. Simpler than carrying the borrowed `company_id` through the refresh token too, and avoids a silent, unnoticed drop back to the platform admin's own company mid-session.
  - **User management, centralized rather than widened**: `GET /user`, `DELETE /user/:id` and `createUserService`'s authenticated branch are `PLATFORM_ADMIN`-only, full stop — an ordinary company `ADMIN` no longer manages their own company's users, a `PLATFORM_ADMIN` does it by impersonating that company first (see [Difficulties.md](Difficulties.md) for why widening every `ADMIN` check instead wasn't the pick). **Matters for the demo account** (see README's Live demo): it logs in as a plain `ADMIN`, never `PLATFORM_ADMIN`, so a recruiter poking around it never reaches user management, login history, or the company picker.

## `POST /user`: a single route for two uses (public registration + adding an employee)

Kept one `POST /user`, no `authenticate` at the route level — `createUserService` tells "public registration" and "admin adding an employee" apart by whether a valid token is present (can't be logged in before your account exists). **Hardened twice** (see [Difficulties.md](Difficulties.md)): the unauthenticated path first let anyone add themselves as `ADMIN` on any existing `company_id` by guessing it; then it was limited to a company with zero users yet - which still let anyone claim a company created but not yet given a user. **Now (2026-10-22)**: the public path takes a `companyName` and creates the company and its first `ADMIN` in one transaction, it never takes a `company_id` at all, and `POST /company` is `PLATFORM_ADMIN` only. **Turned down**: keeping the two calls and only rate-limiting them (the claim stays possible, just slower).

## File storage: self-hosted MinIO (S3 API), not local disk

**First version**: `company.upload.ts` wrote logos to the backend container's local disk. Two bugs fixed along the way (a test logo committed to git; a persistence volume line mounted on the wrong service). **The real problem**: the `prod` image had no persistence for `/app/uploads` at all — an upload vanished on the next redeploy.

**Settled**: a MinIO container next to Postgres, in both dev and prod compose files, reached through the AWS S3 SDK (`shared/storage/storage.service.ts`) - logos, invoice header images and project attachments all live there now, in a `minio_data` volume. Same code would work against a real S3/R2 by changing only the `S3_*` env vars. **Why MinIO over a plain volume or a hosted S3/R2**: not recorded when the switch was made - TODO, fill in.

**Public vs private files** (2026-10-22): logos have to be readable by a plain `<img>` (no token), so `GET /uploads/*splat` stays unauthenticated - but it now only serves the logo/header key pattern; attachments, in the same bucket, go through their own authenticated, company-scoped route. **Turned down**: two buckets (cleaner separation, but a second bucket to create and configure for one rule a regex already expresses).

## PDFs in the client's language, labels in a plain dictionary (2026-10-22)

A quote, invoice or reminder is read by the **client**, so it's printed in `clients.language`, not in the logged-in user's UI language. The ~35 fixed strings (headings, table columns, QR-bill labels, the default greeting, the default reminder text) live in one `PDF_LABELS.FR`/`.EN` object (`pdf/templates/pdf-labels.ts`), dates through `toLocaleDateString` with `fr-CH`/`en-GB`. DE/IT clients fall back to French until someone writes those labels. **Turned down**: the user's UI language (wrong reader); a backend i18n library like i18next (a dependency, loaders and key files for a few dozen strings that never change at runtime); reusing the frontend's Transloco JSON (different strings, different reader, and the backend would need to read the frontend's files). This replaced the earlier "QR-bill labels stay French, printed content" rule from the vocabulary migration below.

## A quote's PDF prints its stored totals, VAT included (2026-10-22)

The quote PDF used to add up `quantity × unit_price` on its own and print one "Total", while the app (and the `{{montant}}` placeholder on that same PDF) showed the stored `amount_incl_vat` - with the document's discount and VAT applied. A client could sign one figure and be invoiced another. **Chosen**: the same totals block as the invoice (discount, total excl. VAT, VAT, total incl. VAT), from the stored amounts, and per-line totals through the same `lineTotal` the backend computes with. **Turned down**: declaring that a quote has no VAT or discount (force both to 0 server-side) - the form already computes and shows a VAT-inclusive total for quotes, and a Swiss private client expects prices incl. VAT.

## Saving a document's content: one transactional "replace everything" endpoint (2026-10-22)

The frontend used to save a document's sections/lines by archiving each one and recreating each one, one HTTP request per line - a dropped connection halfway left a document half-empty (and its stored total with it), and a failure right after `POST /document` left an empty draft that had already used up a number. **Chosen**: `PUT /document/:id/content` takes the whole draft and does the archive-all + recreate-all in one database transaction, totals recomputed once; both the document form and a chantier's resource page use it. Kept the archive-and-recreate approach itself (lines get new ids on every save) - the frontend edits a local draft anyway. **Turned down**: per-line diffing with update endpoints (keeps ids stable, but several new endpoints and diff logic on both sides for no current need); keeping one request per line (not atomic, slow on a big document).

**How transactions are passed down**: `withTransaction(work)` + `db()` in `shared/config/database.ts`, with the transaction's connection carried by Node's `AsyncLocalStorage` - repositories call `db().query(...)` and automatically join whatever transaction is running. **Turned down**: an explicit `client` parameter on every repository function (the textbook way, but threaded through every service and every call site for the three flows that need it).

## A sent invoice is frozen: cancel and duplicate to correct it (2026-10-22)

An invoice is editable only as a `DRAFT`; once `SENT` its header, sections and lines are locked server-side, and its status only moves forward (`PAID` or `CANCELLED`, never back to `DRAFT`). To correct one, it's cancelled and duplicated into a new invoice with a new number. The client holds the sent invoice under its number - rewriting it afterwards would leave two different documents with the same number (and a reminder quoting an amount that doesn't match the one the client has), which Swiss bookkeeping (art. 957a CO) doesn't allow. **Turned down**: keeping `SENT` editable (what the app did until then); a dedicated credit note (avoir) document type - the proper accounting answer, but a new type with its own numbering and PDF, more than "cancel + duplicate" is worth for now. A quote, on the other hand, stays editable while `SENT`: nothing is owed yet, and it's routinely adjusted after talking with the client.

## A document without a client: one "Non défini" client + the recipient on the document (2026-10-26)

A quote or invoice sometimes goes to someone who isn't worth adding as a client - the user types the name and address instead. **Chosen**: each company has one fixed **"Non défini"** client (`clients.is_placeholder`) that such a document points at, and the typed-in recipient is stored on the document itself (`recipient_*` columns), printed instead of a client's address. `documents.client_id` stays `NOT NULL`, so the PDF, QR-bill, reminder, dashboard, chantier and every tenant check keep working with almost no change, the clients list stays clean, and the printed address is frozen on the document. **Turned down**: making `client_id` nullable with the recipient on the document (the "purest" model, but every place that reads a document's client - PDF greeting/language, dashboard grouping, a chantier's client - would have needed a no-client branch); auto-creating a hidden one-off client per document (no change elsewhere either, but the clients table fills up with hidden rows). **Limits accepted**: such documents share the placeholder's greeting and language (Madame, Monsieur / FR) and are grouped under "Non défini" in the dashboard; a chantier born from one is named after its recipient so the list still says who it's for.

## One invoice per chantier, unless cancelled (2026-10-22)

`POST /document` refuses a second invoice for a chantier already invoiced (409); a cancelled or archived invoice doesn't count, so a wrong invoice gets cancelled and redone. **Turned down**: several partial invoices per chantier (deposits, progress billing - real in construction, but a feature of its own: what's left to bill, which lines each invoice covers). Revisit if progress billing is ever asked for. **Revisited 2026-11-13** - see "Deposit invoices" below.

## Tests: start with unit tests on pure logic only

First tests ever on this project (2026-09-02), Omar's first on any personal project — goal was understanding, not a green CI for its own sake. **Considered and set aside**: a full integration setup (dedicated test Postgres, `.env.test`, Supertest against the whole Express stack) — not wrong, stays the right target later, but all at once it would have complicated the project faster than it built understanding.

**Choice made**: unit tests on pure functions only (no DB, no network, nothing async) — see `CLAUDE.md`'s Testing section for the pattern. Covers only a small fraction of the code (the real bugs found that day — broken SQL inserts, endpoints missing `authenticate` — are exactly what only an integration test would catch), but each step is small and verifiable, building confidence before adding machinery. Revisit with the same small-steps method once ready.

**Revisited 2026-10-30 - backend integration tests added**, the target set aside above: Vitest + Supertest against the whole Express app, on a real Postgres. **For the database, Testcontainers** (a throwaway Postgres 17 started in Docker for each run, built from the same migration files as production) **over a fixed `docky_test` database** in the dev container: that one starts faster, but has to be reset by hand between runs and set up separately in CI, where Testcontainers needs nothing (the runner has Docker). **Turned down**: an in-memory fake Postgres (`pg-mem`) - it wouldn't run the real SQL, which is exactly what these tests are for. Unit tests stay `npm test`, instant and Docker-free; the integration ones are `npm run test:integration`. Their first run found a real bug (two logins within the same second → a 500, see [Difficulties.md](Difficulties.md)). Browser E2E (Playwright) still set aside: the rules that matter are enforced by the server, so that's where a test pays off most.

## Full vocabulary migration, French → English (2026-09-02)

**Context**: the project started with French business vocabulary (tables, columns, folders, docs) alongside English technical code — decided to move everything to English, including doc content, as the project's one main language.

**What stays French**: the seed data content (`001_data.sql` — names, Swiss addresses, business text — a realistic dataset, translating it would be pointless) and the frontend's user-facing text (labels, buttons, messages — the product as seen by a French-speaking Swiss end user). Only code identifiers move to English.

**Glossary** (reference):

| French | English |
|---|---|
| `entreprise(s)` | `company` / `companies` |
| `utilisateur(s)` | `user(s)` |
| `adresse(s)` | `address(es)` |
| `chantier(s)` / `type_chantier` | `project(s)` / `project_type(s)` *(shorter than "construction site", chosen knowingly)* |
| `fournisseur(s)` | `supplier(s)` |
| `ressource(s)` / `ressources_tarifs_fournisseurs` | `resource(s)` / `resource_supplier_prices` |
| `document_ligne(s)` | `document_line(s)` |
| `id_entreprise` | `company_id` |
| `actif` | `is_active` |
| `nom` / `prenom` | `last_name` / `first_name` |
| `societe` | `company_name` (client) / `name` (supplier) |
| `telephone` | `phone` |
| `rue` / `npa` / `ville` / `pays` | `street` / `postal_code` / `city` / `country` |
| `remarque` / `statut` / `rabais` / `numero` | `note` / `status` / `discount` / `number` |
| `montant_ht` / `montant_ttc` | `amount_excl_vat` / `amount_incl_vat` |
| `principale` / `libelle` | `is_primary` / `label` |
| `quantite` / `prix_unitaire` | `quantity` / `unit_price` |
| `date_creation` / `date_modif` | `created_at` / `updated_at` |
| `motdepasse_hash` / `date_derniere_connexion` | `password_hash` / `last_login_at` |
| Roles `UTILISATEUR`/`ADMIN_PLATEFORME` | `USER`/`PLATFORM_ADMIN` (`ADMIN` unchanged) |
| Client type `PARTICULIER`/`PROFESSIONNEL` | `INDIVIDUAL`/`PROFESSIONAL` |
| Resource type `MATERIEL`/`MAIN-OEUVRE`/`SOUS-TRAITANCE`/`DIVERS` | `MATERIAL`/`LABOR`/`SUBCONTRACTING`/`OTHER` *(later simplified to `MATERIAL`/`SERVICE`)* |
| Document type `OFFRE`/`FACTURE` | `QUOTE`/`INVOICE` |
| Document status `BROUILLON`/`ENVOYE`/`ACCEPTE`/`REFUSE`/`PAYE`/`ANNULE` | `DRAFT`/`SENT`/`ACCEPTED`/`REJECTED`/`PAID`/`CANCELLED` |

**Execution, 4 phases, one at a time with verification in between** — all ✅ done:
1. **Schema** — verified against a fresh Postgres (row counts, enum values, amounts).
2. **Backend** — every module renamed (folders/files/types/fields) and every URL path moved to English; `project_types` turned out to be a global lookup table not covered by the glossary, fixed by reading the real schema. QR-bill error messages moved to English; the payment-slip labels themselves stayed French (printed content, not naming) - since 2026-10-22 they follow the client's language instead, see "PDFs in the client's language" above. Verified via clean `tsc`, green tests, and a full fresh-Postgres end-to-end pass including PDF generation.
3. **Frontend** — every feature module and shared model renamed to match; `app.routes.ts` updated; UI text deliberately stays French (see above). Verified via clean `tsc`, clean `ng build`, and tests (7/8 — the one failure predates the migration, confirmed via `git stash`).
4. **Docs** — `zz_docs/*.md` renamed and translated, `README.md`/`CLAUDE.md` updated. A repo sweep also caught `backend/http_test/*.http` scratch files (missed in phase 2 since they're not type-checked), renamed and updated too.

## Demo company's seed data: English, not French (2026-10-09)

Company 2 (Rénov Alpes, handed to recruiters) got its own English content once the app itself became bilingual (Transloco) — a recruiter is far more likely to read English than French, so the demo should default to the language they'll actually use, not the developer's own company's convention (company 1 stays French). Its admin's `users.language` defaults to `'EN'` to match. **Turned down**: translating company 1 too, or picking a language per visitor - company 1 is the developer's own data (stays French on purpose, see the "English everywhere" bullet's exceptions in CLAUDE.md), and there's no visitor-facing language picker before login to make a per-visitor default meaningful.

## Error tracking on our own server, not Sentry (2026-10-30)

Server and browser errors are grouped in our own database (one row per distinct error), with a Discord alert for a new one. **Turned down**: Sentry - easier, but an error message can quote client data, and it would leave the server. The Discord alert never contains the message, only the type and location.

## Versioning: one version for the whole app (2026-11-12)

One `MAJOR.MINOR.PATCH` for backend and frontend, since they always ship together. A release = a merge into `main`, tagged, with its CHANGELOG section. **Turned down**: a version per side (nothing ships them separately), or no version at all (impossible to say what's in production).

## Client numbers and resource codes generated by the server (2026-11-12)

`C0001`, `MAT0001`, `SER0001`... per company, under a lock like the document numbers. **Turned down**: typed by hand - duplicates, gaps, and one more field to fill in. Codes typed before stay as they are. Since 2026-11-19 in the company's own format (see "Document numbering: a format with tokens").

## Swiss postcodes: a static file from swisstopo (2026-11-01)

The NPA/town suggestions come from a ~90 kB JSON generated from swisstopo's official directory, cached by the browser. **Turned down**: an external API (one more dependency, data sent outside) or a database table (nothing to query server-side).

## Client import: read in the browser, checked by the server, all or none (2026-11-13)

The Excel/CSV file is read in the browser and never uploaded; the rows are sent as JSON. The server checks every row (a dry run for the preview, then again for real) and creates all of them or none. Columns are matched from their headers, every match changeable. **Turned down**: a template to download (people already have their own file), importing the valid rows only (a half-imported file is harder to fix than a refused one), more than 1000 rows at once.

## Deposit invoices: ordinary invoices, deducted from the final one (2026-11-13)

A deposit is a normal invoice (numbering, lifecycle, QR-bill, reminder) marked `DEPOSIT`, a percentage of the quote's total incl. VAT or an amount. The chantier's final invoice is still the whole work, and deducts the deposits sent or paid - **unpaid ones too**, the client owes them on their own invoices. The early payment discount only applies to the final invoice, on its balance. The deductions are frozen once the final invoice is sent. **Turned down**: progress billing line by line (much more complex, not asked for), a retention guarantee, deducting only paid deposits (the balance would change after the invoice is sent).

## Payment references: a company setting, frozen on the invoice when sent (2026-11-13)

To match a bank's payments to invoices automatically, the QR-bill carries a reference built from the invoice number: a QR reference with a QR-IBAN (the standard requires the pair), otherwise a creditor reference "RF..." by default, which works with the ordinary IBAN and needs nothing from the bank. **Turned down**: a choice per invoice (a QR reference without a QR-IBAN is an invalid QR-bill, and nobody thinks "reference type" while invoicing); storing nothing and recomputing it (a company adding a QR-IBAN later would change the reference on an invoice the client already holds - so it's frozen when sent, like the address).

## Guided tours: built in, no library (2026-11-18)

The calendar's and the document form's "?" start a tour over the page itself: everything dimmed but one element (a box-shadow around it), a card beside it. A small shared component (`guided-tour`) taking a list of steps - a CSS selector and two translation keys each. **Turned down**: driver.js / Shepherd (a dependency for a few positions to compute), a modal of text (the first version - nothing shows *where* things are).

## Template colors: a palette, each element picking one (2026-11-20)

A template had two fixed colors, each coloring a set list of elements. It now has a palette of up to 5 named colors, and each element of the PDF (body text, title, section titles, table header, total, early payment line, conditions, payment scale, "Bon pour accord", footer) picks one of them or none; a text's `[c1]`...`[c5]` / `[f1]`...`[f5]` are the same palette. Changing a palette color changes everything using it - a company's brand colors defined once. Bands (the total, the early payment line, the payment scale, a text's `[fN]`) stay a light tint of the color, so the text on them is readable whatever color is picked. **Turned down**: a free color picker per element (no shared brand colors, and the texts' tags would have needed colors of their own); bands in the exact color with the text switching to white or black (unreadable mid-tones, and bold blocks of color on a business letter); coloring the Swiss QR-bill (its guidelines fix it black on white - a bank may refuse a colored one).

## Document templates: several named templates, a sent document's look frozen (2026-11-19)

How a document looks (layout, font, colors, header image), the texts it starts from and its conditions (due days, payment terms, early payment discount) were spread over the company profile, "Modèles de documents" (texts per type) and the form's "Modèle" button (layout and font, company-wide). They're one thing now: a **template**, several per company, one the default, each quote and invoice picking its own. The profile keeps the company's identity only (the logo included - the same company whatever the template). A draft prints its template as it is now; a document sent keeps the look it was sent with (frozen like its address), so editing a template never changes an invoice the client already holds - texts, due date, payment terms and discount were already copied onto each document. **Turned down**: one template per document type (three fixed ones - simpler, but no "Rénovation" vs "Dépannage" look); every document following its template's later changes (like the colors did before - an old invoice reprinted would no longer match the one sent); the logo in the template (identity, not presentation); a counter of header image versions (a new storage key per upload instead, the old file deleted once nothing prints it).

## Styled passages in a document's texts: tags and a toolbar, not a visual editor (2026-11-19)

An introduction, conclusion or reminder text can put a passage in bold, in one of the company's two colors or on a band of it - written as tags around it (`[g]`, `[c1]`, `[f2]`...), like the `{{placeholders}}` next to them, put in by a toolbar over the text (select, click) rather than typed. The text stays plain text in the database, the PDF reads the tags (rich-text.ts), the form's preview shows the result. **Turned down**: a visual (WYSIWYG) editor - HTML stored, to sanitize, then translated into the PDF's own drawing - two to three times the work and more fragile, for a gain mostly of looks while typing; `{{...}}` for the tags (Transloco swallows double braces in the UI, see CLAUDE.md's i18n bullet). A band's text stays black unless also colored - picking a readable pair is the author's call for now.

## Document templates: a company setting, embedded free fonts (2026-11-18)

A company picks a layout (classic or modern) and a font, read when a PDF is printed - like its colors, never frozen per document. Lato and PT Serif are embedded (SIL Open Font License, subset to the characters used); Helvetica stays the default, a PDF standard font. The QR-bill's payment part is always Helvetica, as the standard requires. **Turned down**: a choice per document (not asked for, and one more thing to get wrong while invoicing); a layout editor with movable blocks (far more work than two well-made layouts); standard fonts only (three, Latin-1 only).

## Document numbering: a format with tokens, still no counter (2026-11-18)

A company sets its own format per type - literal text, `{YYYY}`/`{YY}` and one `{N...}` sequence - and a start number to continue its previous software's series. The next number is still found from those already given out (the highest matching the format, plus one, at least the start), under one lock per company: formats being free, two could produce the same number. The yearly reset follows from the format (with the year in it, it restarts every year). **Turned down**: a counter table (it can drift from the numbers really given out and needs care on every cancelled creation); separate "reset yearly" and "padding" settings (the format already says both); letting the quote and invoice formats be the same (the two types would share one series). **Extended 2026-11-19** to client numbers and resource codes (materials and services each their own format, never the same one), same rules - one numbering for everything rather than a second mechanism for codes.

## Employee permissions: one set per company, three levels per module (2026-11-18)

The company's admin sets what every employee (USER) may do, module by module: hidden, read only or editable, plus whether prices are shown. Enforced on every route (a 403), the screens hiding what isn't allowed; admins aren't bound. Without settings, an employee keeps what they could already do (every module but the dashboard and the calendar). **Turned down**: custom roles ("Chef de chantier", "Ouvrier"...) each with their permissions and assigned per user (far more to build - roles to manage, users to assign - for small companies with one or two kinds of employee; the "Profil ouvrier" preset covers the common case); a yes/no per module (no read only - a worker needs to see the planning without changing it). **Prices (2026-11-19)**: without them, quotes, invoices and the dashboard are hidden outright, and every price is taken out of the responses in one place (a wrapper around `res.json`, not route by route - a new route can't forget); a worker's lines keep their stored price, a new one the catalog's or 0. **Turned down**: quotes and invoices readable with their amounts masked (a quote without prices is of little use, and its PDF can't be printed without them).

## Deploying: images built in CI, pulled from GHCR (2026-11-19)

The server used to build its own images on every deploy (`docker compose up --build`), and the 1.4.0 build froze it (see [Difficulties.md](Difficulties.md)). GitHub Actions now builds them and pushes them to GitHub's registry (GHCR), tagged by commit and version; the server only pulls them - a deploy in seconds, nothing compiled where the app runs, any earlier version back in seconds. **Turned down**: keeping the build on the server with a swap file (works - the swap was added anyway - but the server still compiles next to the app it serves); building in CI and sending the image over SSH (`docker save | docker load`, no registry - but the whole image travels every time, and only the versions kept on the server can be rolled back to quickly; rebuilding an old tag takes minutes and doesn't give back the exact same image, its base having moved on). It would be the fallback if the repo goes private and GHCR's private quota gets in the way; Docker Hub (one free private repository, pull limits); a bigger VPS (treats the symptom); a self-hosted PaaS (Coolify, Dokploy - too heavy for 2 GB) or a hosted one (Render, Fly.io - paid, and the server is part of what this project is for learning).
