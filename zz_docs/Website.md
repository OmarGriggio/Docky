# Docky's website

The marketing site that sells Docky - apart from the app itself. Worked on in a Claude Code conversation of its own, so the app's development sessions stay focused: start it with "on travaille sur le site de Docky, lis `zz_docs/Website.md`". The plan and its order are in [Roadmap.md](Roadmap.md) ("A website for Docky").

## Where it is

- **The mockup**: a Design canvas on claude.ai, private to Omar - https://claude.ai/artifact/9PHMXpBHz4k3XNxoaSzBUd (one artboard, `Main.dc.html`, a fluid landing page). It's the reference for the real site: its sections and texts get carried over, not redone.
- **The real site**: not started. Leaning towards Astro + Tailwind, static hosting (see the Roadmap item).

## Decided (2026-12-01)

- **French first**, addressing the reader as "vous" (the app says "tu" - a site selling to company owners doesn't). German later: the customers' German-speaking clients are an argument, German-speaking customers a market.
- **The demo company is the main call to action** ("Essayer la démo", "Ouvrir la démo") - it's already there and reset every week.
- **Look**: the app's own - `#037a3f` green (the logo's), Poppins, light gray ground with white rounded cards, one dark green band ("Comment ça marche") to break the page.
- **Sections, in order**: header (Fonctionnalités, Comment ça marche, Tarifs, Questions, Se connecter, Essayer la démo) - hero ("Vos devis et factures, prêts avant la fin du chantier.", a drawn mock of "Factures à encaisser", the QR-bill) - trades it's made for - before/with Docky - 6 features - Aperçu (3 screenshots) - how it works in 4 steps (offre → chantier → facture → paiement) - for Switzerland (FR/DE/EN documents, QR-bill, VAT, hosted in Switzerland) - pricing - FAQ - demo call to action - footer.
- **Pricing**: one offer, every feature included, no tiers or paid options - **CHF 29.90 a month or CHF 300.- a year** ("2 mois offerts", 25.- a month). Undercutting competitors is the point. Idea not decided: keep this price for life for the first customers, raise it only for new ones later.
- **Nothing made up**: no invented figures, testimonials or customer logos - every claim is something Docky does. Unknowns stay `[PLACEHOLDERS]` until decided.

## Still open

- Prices including VAT or not; the free trial's length; whether "sans engagement, résiliable chaque mois" is true (written under the monthly price as an assumption).
- The domain name, contact e-mail and address, the legal pages (mentions légales, protection des données).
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
| The demo company | Demo call to action |
| A feature removed or switched off (e.g. the document scanner, 2026-12-01) | Make sure the site never mentions it |
