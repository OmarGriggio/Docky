# Docky's legal texts

The texts a customer accepts or reads before using Docky - in French first (the app's and the site's first language), Markdown so the website (Astro) shows them as pages and a PDF can be generated from them when one is needed. The Roadmap's "Legal framework" item.

| File | What it is | Where it's shown |
|---|---|---|
| [mentions-legales.md](mentions-legales.md) | Impressum - who sells Docky, how to reach them (art. 3 al. 1 let. s LCD, required for selling online in Switzerland) | The site's footer |
| [conditions-generales.md](conditions-generales.md) | Terms of service - the subscription, the trial, prices, termination, availability, liability | The site's footer, accepted at signup |
| [politique-de-confidentialite.md](politique-de-confidentialite.md) | Privacy policy (nLPD) - the data Docky itself collects about its users, who processes it, how long it's kept, their rights | The site's footer, the app's login page, accepted at signup |
| [contrat-de-sous-traitance.md](contrat-de-sous-traitance.md) | Data processing agreement (art. 9 nLPD) - Docky processing a customer's own clients' data on their behalf; an annex of the terms | Linked from the terms |

## Status

- **Drafts, not legal advice** - written by Claude from what Docky actually does (checked in the code and in [Deployment.md](../Deployment.md) on 2026-12-03). To be reviewed by a lawyer before Docky is sold.
- **Every unknown is a `[PLACEHOLDER]`**, as on the website: nothing made up. Search for `[` before publishing.
- **The seller**: Omar, as a sole proprietorship (raison individuelle) to be registered - its name, address and, if any, IDE/UID number are placeholders until it exists.

## Open points (to decide before publishing)

- **VAT**: a sole proprietorship under CHF 100'000 of yearly turnover isn't liable to VAT - prices are then simply "TVA non applicable". The terms say so as an assumption.
- **Termination**: monthly or yearly, cancellable at the end of each period, no refund of a period started - assumed, matching the site's "sans engagement, résiliable chaque mois".
- **After the subscription or trial ends**: how long the data is kept before deletion. Today nothing is ever deleted automatically (an expired trial stays read-only). The texts propose: a trial never subscribed deleted [90] days after it ended, an ended subscription [90] days after its end, after an e-mail warning - **not implemented yet** (the Roadmap's abandoned-trials rule).
- **`login_history`** (e-mail, IP address, browser of every login attempt) is kept forever today. The privacy policy proposes 12 months - **needs a cleanup job**.
- **Data export** for a customer leaving: only a PDF at a time today. The terms promise an export "dans un format courant" - the Roadmap's export item.
- **Acceptance in the app**: a checkbox at signup ("J'accepte les conditions générales et la politique de confidentialité"), the accepted version and date recorded per company - **not implemented yet**.
- **Contact address**: `contact@docky-app.ch` assumed - the mailbox doesn't exist yet.
- **Court**: the seller's domicile, [PLACEHOLDER].

## Keeping them true

These texts describe the app - a new third party receiving data (an analytics tool, a payment provider, the AI document scanner switched back on, sending documents by e-mail through another service) changes the privacy policy and the processing agreement's list of subprocessors. Update them in the same pass, bump their date and version at the top, and record the change below.

## History

- **2026-12-03** - first drafts.
