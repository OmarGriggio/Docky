# Sending documents by e-mail

A quote or an invoice sent to its client from Docky, its PDF attached ("Envoyer par e-mail" - the Roadmap's "Sending quotes, invoices and reminders"; reminders not yet). Since 2026-12-04, on `develop`.

## Who sends what

- **The company's admin only** (`requireRole("ADMIN", "PLATFORM_ADMIN")` on both routes) - decided 2026-12-04, not an employee permission. The form's toolbar button and the documents list's ⋮ item show only to them.
- **What can be sent**: an active quote or invoice, not `CANCELLED` or `REJECTED` (`document-email.ts`'s `isEmailable`, else a 409 `DOCUMENT_NOT_EMAILABLE`) - a draft, or again one already sent, accepted or paid. A chantier's `PROJECT` document never.
- **A draft sent becomes `SENT`** (decided 2026-12-04) - through `updateDocumentStatusServ`, so frozen exactly like any document sent (its address, look, QR-bill reference, a final invoice's deductions). The dialog says so beforehand; the form reloads after, the list updates the row.
- **The form asks for unsaved work to be saved first** (`documents.email.saveFirst`) - the saved version is what's printed.
- **Never from the public demo company** (company 2, its login is public): a 403, the dialog says so and its button is disabled.

## Limits

At most **5 e-mails in 24 hours on a free trial, 15 for a paying company** (`EMAIL_DAILY_LIMITS`, decided 2026-12-04 - low on purpose: a trial is open to anyone, and spam sent through `docky-app.ch` would get its mailbox blocked for every company). A rolling 24 hours (`document_emails.sent_at`), counted with the company's row locked (`SELECT ... FOR UPDATE`) so two sends at once can't both pass. Over it: a 429 `EMAIL_TRIAL_LIMIT` ("Abonne-toi pour en envoyer plus") or `EMAIL_DAILY_LIMIT`. The dialog shows the count ("3 / 15 e-mails envoyés ces dernières 24 heures") and disables sending once reached. A trial that's over is read-only anyway (a 402, like any write).

## The e-mail

- **From** `MAIL_FROM`'s own address under the company's name - `Dupont Sàrl via Docky <noreply@docky-app.ch>` (`senderNameOf`, `email.ts`'s `fromName`/`addressOf`) - never the company's own address: its domain's SPF/DKIM/DMARC don't let us send for it, the e-mail would land in spam. **Reply-To** the company's e-mail (its profile), its admin's when it has none. Sending from a company's own domain (DNS records on its side) is a later option.
- **One recipient**, checked like an account's address (`normalizeEmailAddress` - never a list); "M'envoyer une copie" adds the admin as a hidden copy (`bcc`).
- **Subject and message prefilled** by `GET /document/:id/email` in the **client's language** (FR/EN/DE, IT → FR, like the PDF): `defaultEmailTexts`, the document texts' placeholders filled (`buildDocumentValues` - `{{titre_client}}`, `{{numero_document}}`, `{{montant}}` - a final invoice's balance -, `{{signature_entreprise}}`). The client is addressed formally (vous, Sie), like the reminders. Everything is editable in the dialog before sending. Not in the templates yet - a company can't set its own default texts.
- **Plain text**, the HTML part only the same text escaped with its line breaks (`messageToHtml`) - never markup from the dialog. The subject on one line (`emailContentOf`: required, at most 200 characters, the message 5000 - a 400 `EMAIL_CONTENT_REQUIRED`/`_TOO_LONG`).
- **The PDF attached**, printed as sent (after the status change), named in the client's language: `Facture FAC-2026-0012.pdf`, `Offerte OFF-2026-0003.pdf` (`attachmentNameOf`).

## Sending is all or nothing

`sendDocumentEmailServ` runs in one transaction: the limit counted, the draft marked as sent, the PDF printed, the e-mail sent, then recorded. Anything failing - a QR-bill the company's profile can't make yet (its 422 code, the dialog showing the "Compléter les données de l'entreprise" link), the SMTP server (a 502 `EMAIL_SEND_FAILED`, recorded in Paramètres > Erreurs and Discord) - rolls it all back: the draft stays a draft, nothing is counted. The transaction holds one connection while the SMTP server answers (a few seconds at most, `email.ts`'s timeouts) - acceptable at this volume.

## History

`document_emails` (`048_add_document_emails.sql` - 048 because 046/047 are taken on the `legal-texts` branch): company, document, who sent it (`ON DELETE SET NULL`), the recipient, the subject, when. Not the message nor the PDF. Shown in the dialog under "Déjà envoyé" (latest first, `dd.mm.yyyy hh:mm` in the viewer's time - not Angular's `DatePipe`, its locale data would land in the initial bundle). Deleted with its document (`ON DELETE CASCADE`) and with its company (`deleteCompanyAndDataInDB`). The legal texts (on `legal-texts`) must mention it: the recipient's address is personal data kept as proof of sending.

## Code

- Backend: `modules/documents/document-email.ts` (pure - limits, default texts, attachment name, checks, HTML; tested), `document_email.{service,repository,controller,types}.ts`, the routes in `document.routes.ts` (`GET`/`POST /document/:id/email`), `shared/email/email.ts` (`fromName`, `replyTo`, `bcc`, `attachments`).
- Frontend: `features/documents/document-email-dialog/` (the dialog, and `document-email-error.ts` mapping a refusal to its message - tested), `DocumentService.getEmailDraft`/`sendEmail`, the button in `document-form`, the ⋮ item in `document-list`. i18n `documents.email.*`.
- Tests: `document-email.test.ts` (unit), `integration/document-email.test.ts` (a draft sent as SENT with its PDF, reply-to and copy; a sent quote again; a cancelled invoice refused; bad recipient/subject/message; a PDF that can't be made leaving the draft untouched; admin only and tenants; the trial and paying limits; the demo company).
