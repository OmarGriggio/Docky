# Changelog

Every release of Docky, newest first. One version for the whole app (backend and frontend ship together from `main`), numbered `MAJOR.MINOR.PATCH` - see CLAUDE.md's Workflow for when each part goes up and how a release is made. Each release is tagged `vX.Y.Z` on `main`.

## [1.11.1] - 2026-12-04

### Added
- Select several rows at once in the clients, quotes, invoices, chantiers and resources lists - the ☑ button beside the search shows a checkbox column, then archive or restore every row ticked in one go.

### Changed
- A quote's form has its own discount and payment terms, like an invoice's, printed on its PDF.
- "Facturer" starts a chantier's final invoice with its quote's discount, still editable.

## [1.11.0] - 2026-12-02

### Added
- Forgotten password: "Mot de passe oublié ?" on the login page e-mails a one-time link (valid one hour) to choose a new password - in the account's language, every other session logged out.
- Sign-up e-mail confirmation: a company that signs up on its own confirms its e-mail address through an e-mailed link (valid 24 hours) before its first login, with a button to send it again on the sign-up and login pages.
- A new company starts with something to look at: five generic resources (labour, apprentice, travel, waste disposal, small materials) and sample clients, quotes, a chantier planned in the coming days and invoices, all dated from the sign-up day - and a banner on the dashboard to delete the samples in one click, the numbering then starting again from 001.
- Platform admin: delete a company and all its data (its name typed to confirm - never the demo company), and one Users page listing every company's accounts with their company, a new account created from a dialog under the list.
- A QR-bill or PDF error caused by the company's own details (IBAN, address) links straight to "Mon entreprise".

### Changed
- "Mon entreprise" redone: the logo beside the contact details, then the address, VAT, and bank and QR-bill details in their own sections, the save button pinned to the bottom right, confirmations and errors as notifications.
- The IBAN is checked as it's typed (Swiss or Liechtenstein, 21 characters, its check digits) and written in groups of four - a wrong one shows right away, not only when a QR-bill fails.
- Every page shown logged out (login, sign-up, forgotten password) has the same look, and the login page links to the 30-day free trial.
- The free trial's days left show discreetly under your e-mail in the menu instead of a banner over every page.
- An e-mail address is one per account, whatever its capitals.

## [1.10.0] - 2026-12-02

### Added
- Payment date: marking an invoice as paid asks for the day it was paid (today by default), shown under the "Payée" status in the list and correctable afterwards from the list's menu or the invoice form - invoices paid before this show "Date de paiement à renseigner" until it's set.
- Free trial: a company that signs up on its own gets 30 days with every feature, a banner counting down the days left. Once over, Docky is read-only - everything stays readable, printable and downloadable, nothing is deleted, and any change says the trial is over.
- Paramètres > Entreprises (platform admin): each company's subscription, and "Activer" / "+30 jours" on a trial.

### Changed
- Docky has its own address: https://app.docky-app.ch - the old address redirects there (log in again once).
- German: the QR-bill is called "QR-Rechnung" everywhere, the default reminder texts included.
- An error alert's link opens Paramètres > Erreurs directly.

## [1.9.0] - 2026-12-01

### Added
- German: the whole app can be used in German (Paramètres > Langue, Swiss German), and a client whose language is German gets their quotes, invoices, reminders and QR-bill printed in German - labels, greeting ("Sehr geehrter Herr ..."), dates and default reminder texts. Herr/Frau are read as titles in the client import.
- Page tabs instead of the breadcrumb: one tab per page opened, named after what it shows (a document's number, a client's or a chantier's name), closed with its × or a middle click - a page with unsaved work still asks first.
- Paramètres opens as a large window over the current page, its pages listed on the left, closed with × or Escape; its save buttons stay at the bottom right however far the page scrolls.
- Leaving a template with unsaved changes - or closing Paramètres over it - asks first.

### Changed
- Smaller text on a computer (14px base), the whole interface in proportion; phones unchanged.
- The quote and invoice form's top bar: the status on the left with the help button, then the template, cancel and save buttons on the right.
- English PDFs: "INVOICE No." and "Ref.:" (no French spacing), and a client's title printed in the client's own language.
- The document scanner is switched off for now.

### Fixed
- The "Voir les prix" switch in employee permissions was squeezed out of sight by its description.

## [1.8.0] - 2026-11-26

### Added
- A third layout for templates, "Bandeau" (Banner): a colored band across the top with the company's logo, name and address and the document's kind and number, the client's address on the right, every detail of the document (date, client number, reference, due date or validity, service period, location) in a framed grid, each section in a table of its own with its subtotal, the payment conditions beside the totals, and the footer on a band. For quotes, invoices and reminders.
- "Repérer" (spot) in the template editor: an eye next to each element color prints that element alone in bright pink in the live preview - on a quote, an invoice or a reminder, whichever shows it - so you see what each color changes. Nothing is saved.

### Changed
- The template editor's element colors are grouped by zone of the page (header, line table, totals, conditions, footer, text) in the order of the layout picked, each with a line saying where it prints, and only the elements that layout uses.
- The layout cards of the template editor are stacked, so the three fit side by side.

### Fixed
- The "Afficher la monnaie" checkbox sat far from its label in the template editor.

## [1.7.0] - 2026-11-26

### Added
- Payment reminder levels: a 1st reminder, a 2nd reminder and a formal notice ("mise en demeure"), set on Paramètres > Rappels - each one's delay after the previous reminder (the 1st after the invoice's due date) and its fee in CHF, the 2nd and the formal notice can be turned off.
- A "Rappels" window on an invoice (from the documents list, the invoice form and the dashboard): the reminders sent, each one's PDF as it went out, the next one with the day it's due and its fee, a preview, and "Envoyer le 2e rappel" - recorded, then its PDF opened. The latest one can be taken back while the invoice is still unpaid.
- The reminder's PDF is titled by its level ("2E RAPPEL", "MISE EN DEMEURE"), lists the invoice's balance, the fees and the total when there are fees, and its QR-bill asks for the balance plus the fees.
- One reminder text per level in the templates (Modèles > Rappel), with default texts for the 2nd reminder and the formal notice in French and English.
- "Factures à relancer" on the dashboard: the invoices whose next reminder is due. The documents list tags an invoice with the highest level sent.
- The date or period of the service on invoices ("Prestation du / au", required by Swiss VAT law), prefilled from the chantier's planned dates and printed under the reference.

### Changed
- On the PDFs, a rule closes each section under its total, and the column titles sit closer to their rule.

## [1.6.0] - 2026-11-22

### Added
- Paramètres > Modèles: several templates per company, one of them the default, each with its own look (layout, font, header image), its own colors - a palette of up to 5 named colors and the color of each part of the PDF (title, total, footer...) - and its own texts and payment conditions. A quote or invoice picks its template from its form ("Modèle : ..."), and keeps the look it was sent with.
- A live preview of the template beside its editor, on a sample quote, invoice or reminder, refreshed as you type.
- Bold, colored and highlighted passages in an introduction, a conclusion or a reminder's text, with a toolbar above the text.
- Every detail of the document, the client and the company can be inserted in a text (`{{numero_document}}`, `{{iban}}`, `{{lieu}}`...), under a French or an English name.
- "Afficher la monnaie" on a template: "CHF" on the total's line.
- On the quote and invoice form: a button saving a typed line to the resources too (refused when the same one already exists), a discount line in the totals, "Ajouter une introduction/conclusion" links for an empty text, and an invoice's payment terms editable like its other texts.

### Changed
- The PDFs' line tables no longer print "CHF" on every amount, start with each line's type (Matériel/Service), wrap long designations and align the section totals on the right.
- The resources picker of a section only leaves out the resources already in that section.
- A final invoice starts from its quote's template, like its deposits.
- More space between the totals and the payment conditions on a classic invoice.
- A quote keeps the payment conditions it was sent with, even if its template changes afterwards.

### Fixed
- "Charger chantier" no longer leaves out a chantier's lines whose resource is already on the invoice.
- A final invoice's reminder printed a wrong VAT amount in its text.

## [1.5.0] - 2026-11-19

### Added
- Paramètres > Droits des employés: a "Voir les prix" switch. Without it, employees see no price, total or amount anywhere (resources, a chantier's resources, the calendar), quotes, invoices and the dashboard are hidden, and what they save keeps the prices already set - a line they add takes the catalog's price, or 0 for the admin to set. The "Profil ouvrier" preset turns it off.

### Changed
- Deploying no longer builds the app on the server: the images are built by GitHub Actions and pulled from GitHub's registry - quicker deploys, and an earlier version back in seconds.

### Fixed
- A deploy could freeze the whole server (out of memory while building), and the site answered with an error for a few minutes after a deploy.

## [1.4.0] - 2026-11-19

### Added
- Document templates: quotes, invoices and reminders print in a "Classique" or "Moderne" layout and in one of three fonts, picked on the profile or straight from a quote's or invoice's form ("Modèle", with a preview).
- Paramètres > Numérotation: the company's own format for its quote, invoice, client, material and service numbers (`FAC-{YYYY}-{NNNN}`, `F{YY}/{NNN}`...) and the number to continue from - to carry on a previous software's series. The next number is previewed while typing, and a number is never given out twice. Imported clients follow the clients' format.
- Paramètres > Droits des employés: the company's admin decides what employees may do in each module - hidden, read only or editable - with a "Profil ouvrier" preset (job sites and calendar only). The app hides what isn't allowed and shows the rest read only, and the server refuses it anyway.

## [1.3.1] - 2026-11-18

### Added
- The invoices list has "Toutes / Acomptes / Finales" tabs, and searching for "acompte" or "finale" finds those invoices.

### Changed
- Accepting a quote carries every one of its lines into the chantier, typed by hand ones included - the final invoice no longer misses them.
- The profile refuses a QR-IBAN in the ordinary IBAN field - it goes in the QR-IBAN field.
- The demo banner, once closed, stays closed for the rest of the visit.

### Fixed
- Changing a document's status from a searched or filtered list could fail with a conflict, or not be saved although the list showed it.
- Saving the company profile from a page still on an older version no longer erases its QR-IBAN.

## [1.3.0] - 2026-11-18

### Added
- Invoices' QR-bills carry a payment reference built from the invoice number, so a payment can be matched to its invoice: a creditor reference ("RF...") by default, a QR reference with a QR-IBAN, or none - set on the company's profile. An invoice keeps the reference it was sent with.
- A document's status can be changed from its own page: the status bar's next step is a button, plus "Refuser l'offre" / "Annuler la facture".
- Guided tours of the calendar ("Comment planifier ?") and of the quote/invoice form ("Comment remplir ?"): the page dimmed but the part being explained, step by step - started by themselves on a first visit, then from their "?" icon.
- A chantier's resources can have lines typed by hand, without the catalog.
- A chantier can be closed from its own page.
- The company's logo and header image can be removed from the profile.
- Every variable in a document's text has an English name too (`{{amount}}` = `{{montant}}`...), and the app lists them in the user's language.

### Changed
- Accepting a quote opens the chantier it creates.
- Quotes and invoices are listed newest first.
- The payment reminder is laid out like the invoices: header image, colors and footer.
- A new quote or invoice starts with one section.
- The calendar's buttons are outlined, only "+ Note" stays solid green, and the sections to plan stand out as blue cards.
- A resource's reference is for materials only.
- The QR-bill slip page is centered, and the profile shows the logo and header image side by side, then the two colors.

### Fixed
- The "NPA et ville" field is as wide as the fields around it.

## [1.2.2] - 2026-11-13

### Added
- The standalone QR-bill slip has an "À l'attention de" field again, printed under "Informations supplémentaires".

### Fixed
- An invoice's QR-bill prints its additional information ("Facture FAC-...") in the payment part, as the standard requires.
- The QR code on an invoice's PDF fills its exact size, lined up with the payment part, at the error correction level the standard requires.
- The invoice's QR-bill has the same, airier spacing as the standalone slip.

## [1.2.1] - 2026-11-13

### Fixed
- The QR-bill now carries structured addresses (street, postcode and town in fields of their own), the only kind the Swiss QR-bill standard accepts since November 2025 - banks stop processing the old combined ones in November 2026.
- A client whose address can't fit the QR-bill (no postcode or town yet, a town too long for it) gets a blank "Payable by" box to fill in by hand instead of the PDF failing.

### Changed
- The standalone QR-bill slip no longer has an address complement field (a c/o isn't part of a payment slip) and needs both the NPA and the town.
- The company's town is limited to 35 characters and its NPA to 16, what the QR-bill holds.

## [1.2.0] - 2026-11-13

### Added
- Deposit invoices ("factures d'acompte") on a chantier, from its new "Facturation" card: a percentage of the accepted quote's total incl. VAT, or an amount, at any time until the final invoice - an ordinary invoice of its own (numbering, PDF titled "FACTURE D'ACOMPTE", QR-bill, reminder), with a warning when the deposits would pass the quote.
- The chantier's "Facturation" card: the quote, what's been invoiced, received and is left to invoice, and each deposit.
- The final invoice deducts the deposits sent or paid: its PDF is titled "FACTURE FINALE", lists each deposit and the balance to pay, and the QR-bill, early payment discount, `{{montant}}`, payment reminder and dashboard all use that balance.
- Demo company: deposits and a final invoice to look at.

### Changed
- The documents list tags a deposit "Acompte" and a final invoice "Finale", and shows what's still due on it.

## [1.1.1] - 2026-11-13

### Changed
- Leaving a quote, an invoice or a client import with unsaved work asks in the app's own dialog ("Quitter sans enregistrer" / "Rester sur la page") instead of the browser's.
- The "complete your profile" banner also asks for the company's VAT number when it charges VAT.

### Fixed
- Opening a new invoice no longer raised a change detection error in the browser's console.

## [1.1.0] - 2026-11-13

### Added
- Import clients from an Excel (.xlsx) or CSV file (clients list's ⋮ menu): the file's columns are matched to Docky's fields from their headers (every match can be changed), then a preview shows every row as it will be imported - blocking errors in red, warnings in orange, each cell editable, rows can be left out - and the rows kept are created all at once or not at all. Up to 1000 clients per import.
- A client number from the file is kept when it's a number (`867` becomes `C0867`); any other kind goes into the client's note and a number is generated.

## [1.0.1] - 2026-11-12

### Changed
- A payment reminder and its QR-bill go to the client's current address, not the one its invoice was frozen with - a client may have moved since the invoice was sent.
- The app's version is shown under the user's email in the navigation bar, and returned by `GET /health`.

## [1.0.0] - 2026-11-12

First versioned release - everything built since July 2026, tagged as it stood in production:

- Clients (professionals and individuals, generated numbers, addresses with Swiss postcode suggestions), a catalog of materials and services (generated codes, units, reference numbers).
- Quotes and invoices with sections and lines, numbering, VAT, discounts, an early payment discount and its payment scale, lifecycle statuses, the address frozen once sent, Swiss QR-bill PDFs in the client's language and the company's colors, payment reminders.
- Chantiers created from accepted quotes, their resource ledger, attachments, invoicing, a planning calendar.
- Dashboard, a standalone QR-bill slip, an AI document scanner, document templates.
- Multi-company with roles and impersonation, FR/EN interface, installable PWA with a phone layout, error tracking, error toasts and unsaved-changes warnings.
