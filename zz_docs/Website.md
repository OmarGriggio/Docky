# Docky's website

The marketing site that sells Docky - apart from the app itself. Worked on in a Claude Code conversation of its own, so the app's development sessions stay focused: start it with "on travaille sur le site de Docky, lis `zz_docs/Website.md`". The plan and its order are in [Roadmap.md](Roadmap.md) ("A website for Docky").

## Where it is

- **The mockup**: a Design canvas on claude.ai, private to Omar - https://claude.ai/artifact/9PHMXpBHz4k3XNxoaSzBUd (one artboard, `Main.dc.html`, a fluid landing page). It's the reference for the real site: its sections and texts get carried over, not redone.
- **The real site**: not started. Leaning towards Astro + Tailwind, static hosting (see the Roadmap item).

## Decided (2026-12-01)

- **French first**, addressing the reader as "vous" (the app says "tu" - a site selling to company owners doesn't). German later: the customers' German-speaking clients are an argument, German-speaking customers a market.
- **The free trial is the main call to action** (since 2026-12-01: "Essai gratuit", "Commencer l'essai gratuit" - header, hero, pricing, closing band), leading to the **signup page** (the mockup's second artboard, `Signup.dc.html`): company name, e-mail, password - what the app's public registration takes, then a "confirme ton e-mail" step (since 2026-12-02 the account can't log in before following the e-mailed link) - and the trial's promises beside it (your real data, every feature, nothing lost at the end, no credit card). 30 days, read-only once over, nothing deleted - see [features/subscription.md](features/subscription.md). The demo company is the secondary one ("Voir la démo") - a look without signing up.
- **Look**: the app's own - `#037a3f` green (the logo's), Poppins, light gray ground with white rounded cards, one dark green band ("Comment ça marche") to break the page.
- **Sections, in order**: header (Fonctionnalités, Comment ça marche, Tarifs, Questions, Se connecter, Essayer la démo) - hero ("Vos devis et factures, prêts avant la fin du chantier.", a drawn mock of "Factures à encaisser", the QR-bill) - trades it's made for - before/with Docky - 6 features - Aperçu (3 screenshots) - how it works in 4 steps (offre → chantier → facture → paiement) - for Switzerland (FR/DE/EN documents, QR-bill, VAT, hosted in Switzerland) - pricing - FAQ - demo call to action - footer.
- **Pricing**: one offer, every feature included, no tiers or paid options - **CHF 29.90 a month or CHF 300.- a year** ("2 mois offerts", 25.- a month). Undercutting competitors is the point. Idea not decided: keep this price for life for the first customers, raise it only for new ones later.
- **Domain: `docky-app.ch`** (bought 2026-12-02). The app moves there as `app.docky-app.ch` (the old sslip.io address redirects - see [Deployment.md](Deployment.md)); `docky-app.ch` itself and `www` are for the site; a contact address `@docky-app.ch` still to set up.
- **Nothing made up**: no invented figures, testimonials or customer logos - every claim is something Docky does. Unknowns stay `[PLACEHOLDERS]` until decided.

## Still open

- Prices including VAT or not; whether "sans engagement, résiliable chaque mois" is true (written under the monthly price as an assumption); the password rules shown on the signup page; where "abonne-toi" leads (the app's expired-trial banner says it, with no address yet).
- The contact e-mail (which provider) and postal address. The legal pages are drafted in [legal/](legal/) (mentions légales, CG, confidentialité, sous-traitance - Markdown, shown as pages, not PDFs), placeholders for the seller until the sole proprietorship exists.
- The backups and security details for the FAQ.
- The German version; the build tool and hosting.

## Screenshots

- **Three at most** (the Aperçu section: an invoice being filled in, the calendar's week view, the template editor with its live preview) - Docky still changes, every screenshot is one more to redo.
- Taken in the app at 1440 px wide, nav rail collapsed, on clean demo data in French - never test data ("asdf", "test"...), never company 1's real name (DE DONNO STYLE Sàrl, Omar's father's company) on a header or a PDF. Not true yet of the current ones: they show company 1's seed data and its name - a clean French demo company is needed first.
- The hero's product mock is drawn in HTML, not a screenshot - it doesn't go stale.

## Keeping it in step with the app

The site describes what the app does - when the app changes, the site may have to. The `/release` skill checks each release's CHANGELOG against this section and says what the site would need; the changes themselves are made in the website's conversation.

| In the app | On the site |
|---|---|
| Quotes, invoices, deposits, the final invoice, rounding/VAT/discount | Features: "Offres et factures", "Acomptes et facture finale"; screenshot 1 |
| Chantiers, the calendar | Features: "Chantiers et calendrier"; how it works step 2; screenshot 2 |
| Payment reminders | Features: "Rappels de paiement"; how it works step 4; hero mock ("2e rappel") |
| Templates (layouts, colors, texts, live preview) | Features: "Vos documents, votre style"; screenshot 3 |
| Employee accounts and permissions | Features: "Votre équipe, vos règles"; pricing list |
| Languages (UI and PDFs), QR-bill, VAT, hosting | "Pour la Suisse"; pricing list; hero's line under the buttons |
| Client import, numbering | FAQ ("reprendre mes clients existants") |
| PWA (home screen) | FAQ ("installer quelque chose") |
| The demo company | Secondary call to action ("Voir la démo") |
| Free trial (length, read-only at the end, what signup asks) | Every "Essai gratuit" button, the signup page, FAQ ("Comment fonctionne l'essai", "Et à la fin"), pricing note |
| A feature removed or switched off (e.g. the document scanner, 2026-12-01) | Make sure the site never mentions it |
