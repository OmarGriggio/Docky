# Docky's legal texts

The texts a customer accepts or reads before using Docky - in French first (the app's and the site's first language), Markdown so the app and the website (Astro, later) show them as pages and a PDF can be generated from them when one is needed. The Roadmap's "Legal framework" item.

**The texts live in [frontend/public/legal/](../../frontend/public/legal/)** - served as static files, shown by the app at `/legal/conditions-generales`... (`features/legal/legal-page.ts`, public), linked from the signup form's checkbox and under every logged-out page. This README stays here: it's about the texts, not one of them.

| File | What it is | Where it's shown |
|---|---|---|
| [mentions-legales.md](../../frontend/public/legal/mentions-legales.md) | Impressum - who sells Docky, how to reach them (art. 3 al. 1 let. s LCD, required for selling online in Switzerland) | Under every logged-out page |
| [conditions-generales.md](../../frontend/public/legal/conditions-generales.md) | Terms of service - the subscription, the trial, prices, termination, availability, liability | Under every logged-out page, accepted at signup |
| [politique-de-confidentialite.md](../../frontend/public/legal/politique-de-confidentialite.md) | Privacy policy (nLPD) - the data Docky itself collects about its users, who processes it, how long it's kept, their rights | Under every logged-out page, accepted at signup |
| [contrat-de-sous-traitance.md](../../frontend/public/legal/contrat-de-sous-traitance.md) | Data processing agreement (art. 9 nLPD) - Docky processing a customer's own clients' data on their behalf; an annex of the terms | Linked from the terms |

## Status

- **Drafts, not legal advice** - written by Claude from what Docky actually does (checked in the code and in [Deployment.md](../Deployment.md) on 2026-12-03). To be reviewed by a lawyer before Docky is sold.
- **Every unknown is a `[PLACEHOLDER]`**, as on the website: nothing made up. Search for `[` before publishing.
- **The seller**: Omar, as a sole proprietorship (raison individuelle) to be registered - its name, address and, if any, IDE/UID number are placeholders until it exists.

## Open points (to decide before publishing)

- **VAT**: a sole proprietorship under CHF 100'000 of yearly turnover isn't liable to VAT - prices are then simply "TVA non applicable". The terms say so as an assumption.
- **Termination**: monthly or yearly, cancellable at the end of each period, no refund of a period started - assumed, matching the site's "sans engagement, résiliable chaque mois".
- **After a paid subscription ends**: the terms say 90 days, then deleted - nothing does it yet, a subscription has no end date until payments are online. (An abandoned trial is: warned 76 days after its end, deleted at 90 - `modules/retention`, see [subscription.md](../features/subscription.md).)
- **Data export** for a customer leaving: only a PDF at a time today. The terms promise an export "dans un format courant" - the Roadmap's export item.
- **A new version of the texts**: bump `LEGAL_TEXTS_VERSION` (`backend/src/shared/legal/legal.ts`) with the version at the top of each text. Companies record the version they accepted at signup (`companies.terms_accepted_version`/`_at`), but nothing asks existing ones to accept a newer one yet - the terms' article 10 (announced 30 days before, accepted unless they cancel) covers it meanwhile.
- **Only in French**: the app says so above the text to an English or German user.
- **Backups of the files** (logos, attachments) and an off-server copy - the texts say they aren't there yet.
- **Contact address**: `contact@docky-app.ch` assumed - the mailbox doesn't exist yet. It's also `CONTACT_EMAIL` in `backend/.env`, where a reply to an abandoned trial's warning goes.
- **Court**: the seller's domicile, [PLACEHOLDER].

## Keeping them true

These texts describe the app - a new third party receiving data (an analytics tool, a payment provider, the AI document scanner switched back on, sending documents by e-mail through another service) changes the privacy policy and the processing agreement's list of subprocessors. Update them in the same pass, bump their date and version at the top, and record the change below.

## History

- **2026-12-03** - first drafts. Then moved to `frontend/public/legal/`, shown in the app and accepted at signup (version 1.0); the retention periods enforced (logins and errors 12 months, links a day past expiry, signups never confirmed after 7 days, abandoned trials) and the texts updated to say so.
- **2026-12-04** - sending documents by e-mail: the privacy policy and the processing agreement say the quotes, invoices and reminders a company e-mails go out through Infomaniak's mail service, and that the recipient, subject and date are kept as proof while the document exists. Still version 1.0 - nobody has accepted it yet.
