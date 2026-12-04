import { formatLongDateIn, greetingOf, letterLanguageOf } from '../../../shared/utils/client-greeting';
import { PageTitleService } from '../../../shared/services/page-title.service';
import { InvoiceRemindersDialog } from '../../reminders/invoice-reminders/invoice-reminders';
import { DocumentEmailDialog } from '../document-email-dialog/document-email-dialog';
import { DocumentEmail } from '../../../shared/models/document-email';
import { formatDateTime } from '../../../shared/utils/date-time';
import { Component, HostListener, OnInit, computed, inject, signal } from '@angular/core';
import { PricePipe } from '../../../shared/pipes/price.pipe';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom, of } from 'rxjs';
import { PermissionService } from '../../../shared/services/permission.service';
import { HasUnsavedChanges, LeaveConfirmation } from '../../../shared/guards/unsaved-changes.guard';
import { ConfirmDialogComponent } from '../../../shared/components/confirm-dialog/confirm-dialog';
import { PaidDateDialog } from '../paid-date-dialog/paid-date-dialog';
import { AppDatePipe } from '../../../shared/pipes/app-date.pipe';
import { HttpErrorResponse } from '@angular/common/http';
import { InputNumber } from 'primeng/inputnumber';
import { FloatLabel } from 'primeng/floatlabel';
import { Button } from 'primeng/button';
import { Card } from 'primeng/card';
import { Dialog } from 'primeng/dialog';
import { Popover } from 'primeng/popover';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { DocumentService } from '../document.service';
import { DocumentCompleteService } from '../document-complete.service';
import { TemplateService } from '../../settings/templates/template.service';
import { LAYOUT_LABELS, Template } from '../../../shared/models/template';
import { DocumentScannerService, ExtractedDocumentData } from '../../document-scanner/document-scanner.service';
import { ClientService } from '../../clients/client.service';
import { ProjectService } from '../../projects/project.service';
import { CompanyService } from '../../profile/company.service';
import { AuthService } from '../../auth/auth.service';
import { Client } from '../../../shared/models/client';
import { Address } from '../../../shared/models/address';
import { Project } from '../../../shared/models/project';
import { Company } from '../../../shared/models/company';
import { DocumentColors } from '../../../shared/components/rich-text-view/rich-text-view';
import { DocumentContentSection, DocumentRecipient, DocumentStatus, DocumentType, BilledAddress } from '../../../shared/models/document';
import { DocumentComplete } from '../../../shared/models/document-complete';
import { addDays, clientDisplayName, fromDateOnly, toDateOnly, fillPlaceholders, DEFAULT_CLIENT_TITLE } from '../../../shared/utils/display';
import { servicePeriodOfSections } from '../../../shared/utils/service-period';
import { DocumentHeader } from './document-header/document-header';
import { DocumentTextBlock } from './document-text-block/document-text-block';
import { DocumentSections } from './document-sections/document-sections';
import { DraftSection, blankSection, isBlankSection, nextDraftId, round2, sectionTotal } from './document-draft';
import { matchClientByName } from './document-scan-match';
import { needsCompanyProfile, qrBillErrorKey } from '../../../shared/utils/api-error';
import { CompanyProfileLink } from '../../../shared/components/company-profile-link/company-profile-link';
import { POSTAL_CODE_CITY_PATTERN, splitPostalCodeCity } from '../../../shared/utils/postal-code-search';
import { NotificationService } from '../../../shared/services/notification.service';
import { DepositDeduction } from '../../../shared/models/billing';
import { httpErrorKey } from '../../../shared/utils/api-error';
import { nextStatuses } from '../../../shared/utils/document-status';
import { GuidedTour, TourStep } from '../../../shared/components/guided-tour/guided-tour';
import { BreakpointService } from '../../../shared/services/breakpoint.service';
import { settingsLink } from '../../settings/settings-link';

const GUIDE_SEEN_KEY = 'docky_document_guide_seen';

const guideStep = (key: string, icon: string, target?: string | string[]): TourStep =>
  ({ target, icon, titleKey: `documents.guide.${key}Title`, textKey: `documents.guide.${key}` });

// Matches document.service.ts's own isOpenForEditing on the backend -
// duplicated here purely so the form can hide/disable itself instead of
// letting the user fill it out only to hit a 409 on save. A quote stays
// editable until the client answers; an invoice only while it's a draft -
// once sent it's cancelled and duplicated rather than rewritten.
const isOpenForEditing = (type: DocumentType, status: DocumentStatus | null): boolean =>
  type === 'INVOICE' ? status === 'DRAFT' : status === 'DRAFT' || status === 'SENT';

// A full page rather than a small dialog - the whole point is to look like a
// simplified live preview of the document being built. Sections/lines are
// built up as pure local state while editing, but "Valider"/"Enregistrer"
// actually persists everything server-side: POST/PUT /document, then POST
// /document-section per section, then POST /document-line per line under it
// (sequentially - each line needs its real section_id, which only exists
// once that section's own create resolves).
//
// Three entry points share this one page (no more separate detail/edit
// pages - see zz_docs/Project Definition.md's lifecycle):
//  - documents/new[?type=...]                    - blank draft.
//  - documents/new?type=QUOTE|INVOICE&duplicateFrom=<id>
//                                                  - pre-filled copy of an
//                                                    existing quote/invoice,
//                                                    saved as a brand new one.
//  - documents/:id                                - editing that exact
//                                                    document in place
//                                                    (see loadForEdit).
@Component({
  selector: 'app-document-form',
  standalone: true,
  imports: [FormsModule, RouterLink, PricePipe, InputNumber, FloatLabel, Button, Card, Dialog, DocumentHeader, DocumentTextBlock, DocumentSections, ConfirmDialogComponent, GuidedTour, Popover, InvoiceRemindersDialog, PaidDateDialog, DocumentEmailDialog, AppDatePipe, TranslocoPipe, CompanyProfileLink],
  templateUrl: './document-form.html',
  styleUrl: './document-form.css',
})
export class DocumentForm implements OnInit, HasUnsavedChanges {
  readonly settingsLink = settingsLink;

  // "Comment remplir ?" - a guided tour of this form, top to bottom, started
  // by itself the first time a browser opens a new document (remembered in
  // localStorage), then from its button. Desktop only. The targets are the
  // data-tour marks of this form and its header/sections; the lines and the
  // catalog only exist once there's a section, the sections' title until then.
  guideVisible = signal(false);
  guideSteps = computed<TourStep[]>(() => {
    const kind = this.type() === 'INVOICE' ? 'Invoice' : 'Quote';
    return [
      guideStep(`welcome${kind}`, 'pi-file-edit'),
      guideStep('recipient', 'pi-user', '[data-tour="recipient"]'),
      guideStep(`dates${kind}`, 'pi-calendar', '[data-tour="dates"]'),
      guideStep('introduction', 'pi-align-left', '[data-tour="introduction"]'),
      guideStep('sections', 'pi-list', '[data-tour="sections"]'),
      guideStep('lines', 'pi-pencil', ['[data-tour="add-line"]', '[data-tour="sections"]']),
      guideStep('catalog', 'pi-box', ['[data-tour="catalog"]', '[data-tour="sections"]']),
      guideStep(`totals${kind}`, 'pi-calculator', '[data-tour="totals"]'),
      guideStep('conclusion', 'pi-align-right', '[data-tour="conclusion"]'),
      guideStep(`actions${kind}`, 'pi-save', '[data-tour="actions"]'),
      // The "Modèle" button - not on a document that can't change any more.
      ...(!this.locked() ? [guideStep('style', 'pi-palette', '[data-tour="style"] button')] : []),
      guideStep(`status${kind}`, 'pi-flag', '[data-tour="status"]'),
      guideStep('help', 'pi-question-circle', '[data-tour="help"] button'),
    ];
  });
  private isMobile = inject(BreakpointService).isMobile;

  private showGuideOnFirstVisit(): void {
    if (this.isMobile()) {
      return;
    }
    try {
      if (!localStorage.getItem(GUIDE_SEEN_KEY)) {
        localStorage.setItem(GUIDE_SEEN_KEY, 'true');
        this.guideVisible.set(true);
      }
    } catch {
      // No storage (a private window): no tour by itself, its button stays.
    }
  }

  private notifications = inject(NotificationService);
  private permissions = inject(PermissionService);

  // Whether this user may change a document of this type (an employee's
  // permissions - an admin always).
  private canWriteType(type: DocumentType): boolean {
    return this.permissions.can(type === 'QUOTE' ? 'quotes' : type === 'INVOICE' ? 'invoices' : 'projects', 'WRITE');
  }
  private router = inject(Router);
  // Its tab in the header named after the document's number, once loaded.
  private setTabTitle = inject(PageTitleService).forCurrentPage();
  private route = inject(ActivatedRoute);
  private documentService = inject(DocumentService);
  private documentCompleteService = inject(DocumentCompleteService);
  private templateService = inject(TemplateService);
  private clientService = inject(ClientService);
  private projectService = inject(ProjectService);
  private companyService = inject(CompanyService);
  private authService = inject(AuthService);
  private transloco = inject(TranslocoService);
  private scannerService = inject(DocumentScannerService);

  company = signal<Company | null>(null);

  // The document's template ("Modèle" - Paramètres > Modèles): its look, and
  // the texts, due date and payment terms a new document starts from. The
  // company's templates, archived ones too - a document keeps the one it was
  // given; only active ones are offered.
  templates = signal<Template[]>([]);
  templateId = signal<number | null>(null);
  selectedTemplate = computed(() =>
    this.templates().find(template => template.id === this.templateId()) ?? this.templates().find(template => template.is_default) ?? null);
  pickableTemplates = computed(() => this.templates().filter(template => template.is_active || template.id === this.templateId()));
  // Templates are made and changed by the company's admin (Paramètres > Modèles).
  canManageTemplates = computed(() => this.authService.isAdmin() || this.authService.isPlatformAdmin());

  // A text block saved its draft into the template - the copy here follows.
  onTemplateSaved(saved: Template): void {
    this.templates.update(templates => templates.map(template => template.id === saved.id ? saved : template));
  }

  // Another template picked: the introduction, conclusion and payment terms
  // still as the previous template wrote them follow the new one - one
  // changed by hand stays - and so does the due date while it's the default
  // one. Its look and an invoice's early payment discount come with it on save.
  pickTemplate(id: number): void {
    const previous = this.selectedTemplate();
    const next = this.templates().find(template => template.id === id);
    if (!next || this.locked() || next.id === previous?.id) {
      return;
    }
    const quote = this.type() === 'QUOTE';
    const texts = (template: Template) => ({
      introduction: (quote ? template.quote_introduction : template.invoice_introduction) ?? '',
      conclusion: (quote ? template.quote_conclusion : template.invoice_conclusion) ?? '',
      paymentTerms: template.payment_terms ?? '',
    });
    const before = previous ? texts(previous) : null;
    const after = texts(next);
    if (!before || this.introduction() === before.introduction) this.introduction.set(after.introduction);
    if (!before || this.conclusion() === before.conclusion) this.conclusion.set(after.conclusion);
    if (!before || this.paymentTerms() === before.paymentTerms) this.paymentTerms.set(after.paymentTerms);
    this.dueDays = quote ? next.quote_due_days : next.invoice_due_days;
    this.applyDefaultDueDate();
    this.templateId.set(next.id);
  }
  companyLogoUrl = computed(() => this.companyService.getFileUrl(this.company()?.logo ?? null));
  // What the introduction's and conclusion's [c1]/[f2]... passages print in - its template's colors.
  documentColors = computed<DocumentColors>(() => this.selectedTemplate()?.palette ?? []);

  clients = signal<Client[]>([]);

  // The company's "Non défini" client - what a document whose recipient is
  // typed by hand ("Saisie manuelle") is made out to. Never offered in the
  // client picker itself (pickableClients).
  placeholderClient = computed(() => this.clients().find(client => client.is_placeholder) ?? null);
  pickableClients = computed(() => this.clients().filter(client => !client.is_placeholder));

  // Manual mode is simply "the selected client is the placeholder" - no
  // separate flag to keep in sync with selectedClientId.
  manualRecipient = computed(() => {
    const placeholder = this.placeholderClient();
    return placeholder !== null && this.selectedClientId() === placeholder.id;
  });
  recipientName = signal('');
  recipientComplement = signal('');
  recipientStreet = signal('');
  // "1950 Sion" - one field, stored as the document's own NPA and town
  // (joined on load, split on save).
  recipientPostalCodeCity = signal('');
  // What a sent document is frozen with (see shared/models/document.ts) -
  // shown in the header instead of the client's current address.
  billedAddress = signal<BilledAddress | null>(null);

  // Switching between a picked client and a typed-in recipient keeps the
  // chantier this invoice bills ("Facturer") and the lines imported from it:
  // it's still the same work being invoiced, only who it's addressed to
  // changes. Dropping the link would let the chantier be invoiced twice.
  onManualRecipientChange(manual: boolean): void {
    this.onClientChange(manual ? this.placeholderClient()?.id ?? null : null, null, true);
  }

  // From a document being edited, duplicated or invoiced from its chantier -
  // only meaningful when it's made out to the placeholder.
  private applyRecipient(source: DocumentRecipient): void {
    this.recipientName.set(source.recipient_name ?? '');
    this.recipientComplement.set(source.recipient_complement ?? '');
    this.recipientStreet.set(source.recipient_street ?? '');
    this.recipientPostalCodeCity.set(`${source.recipient_postal_code ?? ''} ${source.recipient_city ?? ''}`.trim());
  }

  // Null across the board for a real client - the backend drops them anyway
  // (see document.service.ts's resolveRecipient).
  private recipientForApi(): DocumentRecipient {
    const manual = this.manualRecipient();
    const value = (text: string) => (manual ? text.trim() || null : null);
    const { postalCode, city } = splitPostalCodeCity(this.recipientPostalCodeCity());
    return {
      recipient_name: value(this.recipientName()),
      recipient_complement: value(this.recipientComplement()),
      recipient_street: value(this.recipientStreet()),
      recipient_postal_code: value(postalCode),
      recipient_city: value(city),
    };
  }

  // Creating a client from the header's "Ajouter un client" dialog: it's
  // added to the list and selected right away, same as picking an existing
  // one by hand.
  onClientCreated(client: Client): void {
    this.clients.update(clients => [...clients, client]);
    this.onClientChange(client.id);
  }

  projects = signal<Project[]>([]);

  selectedClientId = signal<number | null>(null);
  // The selected client's own saved addresses (loaded by onClientChange) -
  // handed to the header, which shows the primary one as the billing address
  // and offers all of them for "Lieu/Bâtiment" (addressId).
  clientAddresses = signal<Address[]>([]);
  // The selected client's own civility ("Monsieur"/"Madame") - what
  // {{titre_client}} stands for in the read-only introduction/conclusion
  // preview (see resolvePlaceholders). Derived from the already-loaded
  // `clients` list rather than a separate fetch.
  selectedClientTitle = computed(() => {
    const clientId = this.selectedClientId();
    return this.clients().find(client => client.id === clientId)?.title ?? null;
  });

  // {{lieu}}: the address it was sent to's Lieu/Bâtiment once frozen, the
  // picked Lieu/Bâtiment otherwise - as the backend's billed-address.ts
  // formats it ("Attention : street, NPA town").
  private previewLocation(): string {
    const frozen = this.billedAddress()?.location;
    if (frozen) {
      return frozen;
    }
    const address = this.clientAddresses().find(a => a.id === this.addressId());
    if (!address) {
      return '';
    }
    return `${address.attention ? `${address.attention} : ` : ''}${address.street}, ${address.postal_code} ${address.city}`;
  }

  // The introduction/conclusion as the PDF will print it (see the backend's
  // pdf/templates/document.placeholders.ts): {{titre_client}} (Madame,
  // Monsieur if the client has none), {{date}} (the document's), {{montant}}
  // (Total TTC - a final invoice's balance, see amountDue) and {{signature_entreprise}} (the company's name). An arrow
  // property, not a method: the text blocks receive it as an input and
  // call it without this form as `this`.
  // The other variables (DOCUMENT_PLACEHOLDERS) the same way: the document's,
  // the client's (the typed-in recipient's), the company's - empty when not
  // known yet ({{numero_document}} before the first save).
  resolvePlaceholders = (text: string): string => {
    const company = this.company();
    const client = this.manualRecipient() ? null : this.clients().find(item => item.id === this.selectedClientId()) ?? null;
    const chf = (value: number) => `${value.toFixed(2)} CHF`;
    // As the PDF prints them: in the client's language (client-greeting.ts).
    const language = letterLanguageOf(client?.language);
    const formatDate = (date: Date) => formatLongDateIn(date, language);
    return fillPlaceholders(text, {
      titre_client: client
        ? greetingOf(client.title, client.type === 'INDIVIDUAL' ? client.last_name : null, language)
        : DEFAULT_CLIENT_TITLE,
      client: client ? clientDisplayName(client) : this.recipientName().trim(),
      numero_client: client?.client_number ?? '',
      lieu: this.previewLocation(),
      numero_document: this.documentNumber() ?? '',
      date: formatDate(this.date()),
      date_echeance: this.dueDate() ? formatDate(this.dueDate()!) : '',
      reference_client: this.referenceClient().trim(),
      montant: chf(this.amountDue()),
      montant_ht: chf(this.documentTotalAfterDiscount()),
      montant_tva: chf(this.documentTotalInclVat() - this.documentTotalAfterDiscount()),
      conditions_paiement: this.paymentTerms().trim(),
      signature_entreprise: company?.name ?? '',
      adresse_entreprise: [company?.street, `${company?.postal_code ?? ''} ${company?.city ?? ''}`.trim()].filter(Boolean).join(', '),
      telephone_entreprise: company?.phone ?? '',
      email_entreprise: company?.email ?? '',
      site_web: company?.website ?? '',
      iban: company?.iban ?? '',
      banque: company?.bank_name ?? '',
      compte_bancaire: company?.bank_account ?? '',
      numero_tva: company?.vat_number ?? '',
    });
  };

  // No manual "Chantier" picker in the UI (an invoice is always linked to
  // its chantier the other way around - project-list.ts's own "Facturer",
  // see applyFromProject) - selectedProjectId/selectedProjectDocumentId
  // exist purely for that, never surfaced or picked here.
  private selectedProjectId: number | null = null;
  // A chantier is no longer a flat "resource + quantity" list
  // (project_resources is gone) - it's a real PROJECT-type document, whose
  // own document_sections/document_lines ARE its resource ledger. This is
  // that document's id, resolved from the picked Project's own document_id
  // (see onProjectChange) - what loadProjectResources below and submit()'s
  // own parent_document_id actually read from.
  private selectedProjectDocumentId: number | null = null;

  // Ids of sections that came from "Charger chantier" (applyFromProject's
  // own loadProjectResources call, see "Facturer" above) - tracked so
  // re-running it (or clearing the project) replaces exactly these, never a
  // section the user built by hand.
  private importedSectionIds = new Set<number>();

  // Decided by which list (Offres/Factures) "Ajouter" was clicked from - see
  // document-list.ts's createDocument() - not editable here. Defaults to
  // QUOTE if this page is ever reached without a type param. A signal, not a
  // plain field: it's set once the page's data has arrived, after a first
  // render - the app has no zone.js, a plain field changed then is never seen
  // (NG0100 in dev).
  type = signal<DocumentType>('QUOTE');

  // Set by loadForEdit() when this page is reached as documents/:id - null
  // means a fresh/duplicated draft (documents/new), submit() branches on it.
  editingDocumentId = signal<number | null>(null);
  // Only meaningful in edit mode - a fresh draft always says "généré
  // automatiquement" instead (see the template).
  documentNumber = signal<string | null>(null);
  // A document no longer open for editing (see isOpenForEditing above - a
  // quote past SENT, an invoice past DRAFT) - the backend rejects the PUT
  // regardless, this just makes every field read-only so the user doesn't
  // fill out a form that can never actually save.
  locked = signal(false);

  get pageTitle(): string {
    const editing = this.editingDocumentId() !== null;
    if (this.invoiceKind() === 'DEPOSIT') {
      return this.transloco.translate('documents.form.depositInvoice');
    }
    if (this.deductions().length > 0) {
      return this.transloco.translate('documents.form.finalInvoice');
    }
    const key = this.type() === 'QUOTE'
      ? (editing ? 'documents.form.editQuote' : 'documents.form.newQuote')
      : (editing ? 'documents.form.editInvoice' : 'documents.form.newInvoice');
    return this.transloco.translate(key);
  }

  // A chantier's deposit invoice (backend deposit.ts) - titled so here.
  invoiceKind = signal<'STANDARD' | 'DEPOSIT'>('STANDARD');

  // A chantier's final invoice: the deposits it deducts - the backend's own
  // answer for a saved one (GET /document/:id/deductions), its chantier's
  // deductible deposits for a new one from "Facturer" - and so what's left to
  // pay under the totals.
  deductions = signal<DepositDeduction[]>([]);
  amountDue = computed(() =>
    Math.round((this.documentTotalInclVat() - this.deductions().reduce((sum, d) => sum + Number(d.amount_incl_vat), 0)) * 100) / 100
  );

  private loadDeductions(documentId: number): void {
    this.documentService.getDeductions(documentId).subscribe({
      next: ({ deductions }) => this.deductions.set(deductions),
      error: err => this.notifications.error('document-form', err)
    });
  }

  date = signal(new Date());

  // Pre-filled from the type's template (due_days, see loadTemplate) and
  // recomputed from `date` while the user hasn't picked one by hand - once
  // they have (or it came from a saved document), it stays as they set it.
  // A signal: it's set from an HTTP callback (zoneless, see introduction).
  dueDate = signal<Date | null>(null);
  private dueDays: number | null = null;
  private dueDateTouched = false;

  onDateChange(value: Date | null): void {
    if (value) {
      this.date.set(value);
      this.applyDefaultDueDate();
    }
  }

  onDueDateChange(value: Date | null): void {
    this.dueDate.set(value);
    this.dueDateTouched = true;
  }

  private applyDefaultDueDate(): void {
    if (this.dueDays !== null && !this.dueDateTouched) {
      this.dueDate.set(addDays(this.date(), this.dueDays));
    }
  }

  private applyServicePeriod(source: Pick<DocumentComplete, 'service_date_start' | 'service_date_end'>): void {
    this.serviceDateStart.set(source.service_date_start ? fromDateOnly(source.service_date_start) : null);
    this.serviceDateEnd.set(source.service_date_end ? fromDateOnly(source.service_date_end) : null);
  }

  // A quote has none (the backend drops them anyway).
  private servicePeriodForApi(): { service_date_start: string | null; service_date_end: string | null } {
    const start = this.serviceDateStart();
    const end = this.serviceDateEnd();
    return this.type() === 'INVOICE'
      ? { service_date_start: start ? toDateOnly(start) : null, service_date_end: end ? toDateOnly(end) : null }
      : { service_date_start: null, service_date_end: null };
  }

  private dueDateForApi(): string | null {
    const due = this.dueDate();
    return due ? toDateOnly(due) : null;
  }
  // "Lieu/Bâtiment" picker (see addressOptions below) - defaults to the
  // selected client's own primary address (onClientChange), or the
  // chantier's own one when coming from "Facturer" (applyFromProject passes
  // its own preferredAddressId), always still changeable by hand afterwards.
  // Preserved as-is (not reset) when editing an existing document (see
  // loadForEdit).
  addressId = signal<number | null>(null);
  // The client's own reference/PO number - INVOICE only (see the template),
  // a QUOTE has no field for it. Bound directly via ngModel like the other
  // plain text fields below (paymentTerms etc.), so it has to be public.
  referenceClient = signal('');
  // An invoice's service date or period (art. 26 LTVA, printed on its PDF) -
  // prefilled from the chantier's planned sections (loadProjectResources).
  serviceDateStart = signal<Date | null>(null);
  serviceDateEnd = signal<Date | null>(null);
  // Signals, not plain properties - this app is zoneless (no zone.js, see
  // package.json), so a plain property mutated from an HTTP subscribe
  // callback (loadTemplate/loadForEdit/etc. below) never schedules a
  // change-detection tick on its own; the template stayed stale until some
  // unrelated Angular-bound event (any click) happened to trigger one.
  // Same underlying issue as discount/vatRate above, just surfacing as "the
  // default text doesn't show up until I click something" instead of "the
  // total doesn't update".
  introduction = signal('');
  conclusion = signal('');
  paymentTerms = signal('');
  // Signals, not plain properties like the fields above - documentTotalAfterDiscount/
  // documentTotalInclVat below are computed() from these, which only
  // re-evaluates on a tracked *signal* read; a plain property mutated by
  // ngModel wouldn't invalidate that cache, so the total would only catch up
  // whenever something else happened to force a recompute (e.g. on save).
  discount = signal(0);
  // Defaults to the company's own rate once it loads (see ngOnInit) - a
  // fallback here only matters if that fetch fails outright.
  vatRate = signal(8.1);

  sections = signal<DraftSection[]>([]);

  errorMessage = signal<string | null>(null);
  // The error message above, when it's the company's own data (IBAN,
  // address) - a link to "Mon entreprise" shows under it then.
  profileErrorMessage = signal<string | null>(null);
  // Set by a save refused for a missing required field: from then on, every
  // empty required field of the header and the sections is outlined in red.
  showRequired = signal(false);
  submitting = signal(false);
  // "Document enregistré" under the toolbar after a save - the page stays
  // open now instead of going back to the list.
  saveMessage = signal<string | null>(null);
  // Set by submit() when it navigates here right after creating the
  // document - read from the navigation itself (not history.state, which
  // would survive a reload and show the message again).
  private justCreated = this.router.currentNavigation()?.extras.state?.['saved'] === true;

  // The document's own status - DRAFT for a new one, the saved one when
  // editing (loadForEdit). Shown and changed from the status bar in the
  // toolbar (statusSteps, requestStatus), or from the documents list.
  status = signal<DocumentStatus>('DRAFT');
  // A paid invoice's payment date ("YYYY-MM-DD"/ISO) - null otherwise, or
  // for one paid before it existed. Asked when it's marked paid, shown and
  // corrected beside the status bar (PaidDateDialog).
  paidDate = signal<string | null>(null);
  paidDateVisible = signal(false);
  private paidDateMode: 'status' | 'edit' = 'status';
  // Whoever may change this invoice may correct its payment date - not once
  // it's archived (refused server-side, like every other change).
  canEditPaidDate = computed(() => this.canWriteType(this.type()) && this.isActive());
  // The "Rappels" dialog of a sent invoice.
  remindersVisible = signal(false);
  // "Envoyer par e-mail" (DocumentEmailDialog): the company's admin, a saved
  // quote or invoice still a draft (once sent, it's been sent - a quote back
  // to DRAFT can go again).
  emailVisible = signal(false);
  canSendEmail = computed(() =>
    (this.authService.isAdmin() || this.authService.isPlatformAdmin())
    && this.editingDocumentId() !== null
    && this.isActive()
    && this.status() === 'DRAFT');
  // The last time the document itself was e-mailed - shown beside its status.
  lastEmail = signal<DocumentEmail | null>(null);
  readonly formatDateTime = formatDateTime;

  private loadLastEmail(id: number): void {
    this.documentService.getEmails(id).subscribe({
      next: emails => this.lastEmail.set(emails.find(email => email.reminder_level === null) ?? null),
      error: err => this.notifications.error('document-form', err)
    });
  }

  openEmail(): void {
    // The saved version is what's printed and sent.
    if (this.hasUnsavedChanges()) {
      this.notifications.warn('documents.email.saveFirst');
      return;
    }
    this.emailVisible.set(true);
  }

  // A draft sent is SENT now - reloaded whole, like any status change.
  onEmailSent(status: DocumentStatus): void {
    const id = this.editingDocumentId();
    if (id !== null && status !== this.status()) {
      this.loadForEdit(id);
    }
  }
  // An archived document keeps its status - no change offered (refused
  // server-side).
  private isActive = signal(true);

  // Unsaved work (see unsavedChangesGuard, in app.routes.ts): everything a
  // save sends, compared with what it was once the page finished loading or
  // was last saved (markClean). Null until then - nothing to lose yet. A new
  // document prefilled from elsewhere ("Dupliquer", "Facturer") is unsaved
  // work from the start, until it's created.
  private formState = computed(() => JSON.stringify([
    this.selectedClientId(), this.addressId(), this.referenceClient(), this.date(), this.dueDate(),
    this.serviceDateStart(), this.serviceDateEnd(),
    this.discount(), this.vatRate(), this.introduction(), this.conclusion(), this.paymentTerms(), this.templateId(),
    this.recipientName(), this.recipientComplement(), this.recipientStreet(), this.recipientPostalCodeCity(),
    this.sections(),
  ]));
  private cleanState: string | null = null;
  private prefilled = false;

  private markClean(): void {
    this.cleanState = this.formState();
  }

  readonly leave = new LeaveConfirmation();
  readonly layoutLabels = LAYOUT_LABELS;

  confirmLeave(): Promise<boolean> {
    return this.leave.ask();
  }

  hasUnsavedChanges(): boolean {
    if (this.locked() || this.submitting()) {
      return false;
    }
    if (this.prefilled && this.editingDocumentId() === null) {
      return true;
    }
    return this.cleanState !== null && this.formState() !== this.cleanState;
  }

  // A reload or a closed tab - the browser asks with its own message.
  @HostListener('window:beforeunload', ['$event'])
  onBeforeUnload(event: BeforeUnloadEvent): void {
    if (this.hasUnsavedChanges()) {
      event.preventDefault();
    }
  }

  // The toolbar's status bar, Odoo-style: the path a document of this type
  // goes through, its current step highlighted. The last step is whichever
  // way it actually ended (ACCEPTED or REJECTED, PAID or CANCELLED) - or the
  // usual happy ending while it's still open. A method, not a computed:
  // `type` is a plain property, set from the route.
  statusSteps(): DocumentStatus[] {
    const current = this.status();
    if (this.type() === 'INVOICE') {
      return ['DRAFT', 'SENT', current === 'CANCELLED' ? 'CANCELLED' : 'PAID'];
    }
    return ['DRAFT', 'SENT', current === 'REJECTED' ? 'REJECTED' : 'ACCEPTED'];
  }

  // Where a saved document can go from its current status (document-status.ts).
  // The status bar's steps among them are buttons; REJECTED/CANCELLED, off
  // the bar while the document is open, get one of their own.
  nextStatuses(): DocumentStatus[] {
    if (this.editingDocumentId() === null || !this.canWriteType(this.type())) {
      return [];
    }
    // Accepting a quote creates its chantier: the chantiers module too.
    return nextStatuses(this.type(), this.status(), this.isActive())
      .filter(status => status !== 'ACCEPTED' || this.permissions.can('projects', 'WRITE'));
  }

  // The way out that isn't on the status bar: refusing a quote, cancelling
  // an invoice.
  closingStatus(): DocumentStatus | null {
    const closing: DocumentStatus = this.type() === 'INVOICE' ? 'CANCELLED' : 'REJECTED';
    return this.nextStatuses().includes(closing) ? closing : null;
  }

  // The status being confirmed (statusConfirm dialog) - every change but a
  // quote's DRAFT <-> SENT, which undoes itself.
  pendingStatus = signal<DocumentStatus | null>(null);
  statusConfirmVisible = signal(false);

  requestStatus(status: DocumentStatus): void {
    // A status change can freeze the document (a sent invoice) - whatever
    // isn't saved yet would be lost.
    if (this.hasUnsavedChanges()) {
      this.notifications.warn('documents.form.saveBeforeStatus');
      return;
    }
    if (this.type() === 'QUOTE' && (status === 'DRAFT' || status === 'SENT')) {
      this.applyStatus(status);
      return;
    }
    // Paid: on which day - the dialog is its confirmation.
    if (status === 'PAID') {
      this.askPaidDate('status');
      return;
    }
    this.pendingStatus.set(status);
    this.statusConfirmVisible.set(true);
  }

  statusConfirmMessage(): string {
    const status = this.pendingStatus();
    if (!status) {
      return '';
    }
    return status === 'ACCEPTED'
      ? this.transloco.translate('documents.acceptMessage')
      : this.transloco.translate('documents.form.statusConfirm', { status: this.transloco.translate(`documents.status.${status}`) });
  }

  onStatusConfirmed(): void {
    const status = this.pendingStatus();
    this.pendingStatus.set(null);
    if (status) {
      this.applyStatus(status);
    }
  }

  askPaidDate(mode: 'status' | 'edit'): void {
    this.paidDateMode = mode;
    this.paidDateVisible.set(true);
  }

  onPaidDateConfirmed(paidDate: string): void {
    const id = this.editingDocumentId();
    if (id === null) {
      return;
    }
    if (this.paidDateMode === 'status') {
      this.applyStatus('PAID', paidDate);
      return;
    }
    this.documentService.updatePaidDate(id, paidDate).subscribe({
      next: updated => {
        this.paidDate.set(updated.paid_date);
        this.notifications.success('documents.paidDate.saved');
      },
      error: err => this.notifications.error('document-form', err)
    });
  }

  private applyStatus(status: DocumentStatus, paidDate?: string): void {
    const id = this.editingDocumentId();
    if (id === null) {
      return;
    }
    if (status === 'ACCEPTED') {
      // Straight to the chantier it created, like from the documents list.
      this.documentService.acceptQuote(id).subscribe({
        next: accepted => this.router.navigate(['/projects', accepted.project_id]),
        error: err => this.notifications.error('document-form', err)
      });
      return;
    }
    this.documentService.updateStatus(id, status, paidDate).subscribe({
      // Reloaded whole: leaving DRAFT locks the page, freezes the address
      // it's sent to and a final invoice's deductions.
      next: () => this.loadForEdit(id),
      error: err => this.notifications.error('document-form', err)
    });
  }

  documentSubtotal = computed(() =>
    round2(this.sections().reduce((sum, section) => sum + sectionTotal(section), 0))
  );

  documentTotalAfterDiscount = computed(() =>
    round2(this.documentSubtotal() * (1 - this.discount() / 100))
  );

  documentTotalInclVat = computed(() =>
    round2(this.documentTotalAfterDiscount() * (1 + this.vatRate() / 100))
  );

  async ngOnInit(): Promise<void> {
    this.clientService.getClients().subscribe({
      next: data => this.clients.set(data),
      error: err => this.notifications.error('document-form', err)
    });

    // Awaited (not a plain subscribe) so it resolves before the
    // create-vs-edit-vs-duplicate branch below: vatRate/paymentTerms' own
    // defaults here are only ever the *fresh-document* case (a real edit/
    // duplicate overwrites them afterwards with the source document's own
    // values, see loadForEdit/applyDuplicateFrom) - a parallel fetch could
    // otherwise lose that race and leave the fresh default in place instead.
    const companyId = this.authService.currentUser()?.company_id;
    if (companyId) {
      try {
        const company = await firstValueFrom(this.companyService.getCompany(companyId));
        this.company.set(company);
        this.vatRate.set(company.vat_rate);
      } catch (err) {
        console.error('document-form : ' + err);
      }
    }
    // Before the create/edit branch below too: a new document starts from
    // the default one (loadTemplate).
    try {
      this.templates.set(await firstValueFrom(this.templateService.getTemplates(true)));
      this.templateId.set(this.templates().find(template => template.is_default)?.id ?? null);
    } catch (err) {
      this.notifications.error('document-form', err);
    }

    // Loaded before deciding create-vs-edit below (not in parallel with it):
    // editing an INVOICE needs to resolve its parent_document_id back to
    // which Project that is (see loadForEdit), which needs this list
    // already populated - a plain parallel fetch would race it.
    // Without the chantiers module (an employee's permissions), none to pick.
    (this.permissions.can('projects') ? this.projectService.getProjects() : of([])).subscribe({
      next: data => {
        this.projects.set(data);

        // documents/:id (edit) and documents/new (create/duplicate) are two
        // different route configs pointing at this same component, so a
        // snapshot read is enough here - Angular doesn't reuse the instance
        // across them, unlike the ?type= switch below on the create route.
        const idParam = this.route.snapshot.paramMap.get('id');

        if (idParam) {
          this.loadForEdit(Number(idParam));
        } else {
          this.showGuideOnFirstVisit();
          // A queryParamMap subscription, not a one-time snapshot read:
          // this route (documents/new) stays the same whether it's reached
          // with ?type=QUOTE or ?type=INVOICE, so Angular reuses the same
          // component instance across navigations between them - a
          // snapshot taken once here would go stale the second time this
          // page is visited without a full reload.
          this.route.queryParamMap.subscribe(params => {
            const typeParam = params.get('type') as DocumentType | null;
            this.type.set((typeParam === 'QUOTE' || typeParam === 'INVOICE') ? typeParam : 'QUOTE');

            // "Dupliquer" (document-list.ts) - pre-fills this page from an
            // existing quote's own data instead of the type's default
            // template (the two would otherwise race, and the duplicate's
            // own introduction/conclusion should win regardless of which
            // resolves first).
            const duplicateFromParam = params.get('duplicateFrom');
            // "Facturer" (project-list.ts, a COMPLETED chantier only) -
            // unlike "Dupliquer", this one still wants the type's own
            // default introduction/conclusion (a chantier has none of its
            // own) - only the client/project/resource-ledger prefill below
            // is skipped for the type's default handling.
            const fromProjectParam = params.get('fromProject');
            this.prefilled = !!duplicateFromParam || !!fromProjectParam;
            if (duplicateFromParam) {
              this.applyDuplicateFrom(Number(duplicateFromParam));
            } else {
              // From scratch: one section to start from, its lines right
              // there (the tour shows them too). Before loadTemplate, so it
              // counts as the clean state - not unsaved work.
              if (!fromProjectParam && this.sections().length === 0) {
                this.sections.set([blankSection()]);
              }
              this.loadTemplate(this.type());
              if (fromProjectParam) {
                this.applyFromProject(Number(fromProjectParam));
              }
            }
          });
        }
      },
      error: err => this.notifications.error('document-form', err)
    });
  }

  // Fills the introduction, conclusion and payment terms from the document's
  // template (the default one for a new document) - for this type - fine to
  // always apply outright since a fresh document starts with them empty
  // either way. And its due date's default. Called from the queryParamMap
  // subscription above, both on first load and on a reused-component
  // navigation to the other type. `applyText` false: a duplicate keeps its
  // source's own texts, only the due date's default is taken.
  private loadTemplate(type: DocumentType, applyText = true): void {
    const template = this.selectedTemplate();
    if (template) {
      const quote = type === 'QUOTE';
      if (applyText) {
        this.introduction.set((quote ? template.quote_introduction : template.invoice_introduction) ?? '');
        this.conclusion.set((quote ? template.quote_conclusion : template.invoice_conclusion) ?? '');
        this.paymentTerms.set(template.payment_terms ?? '');
      }
      this.dueDays = quote ? template.quote_due_days : template.invoice_due_days;
      this.applyDefaultDueDate();
    }
    // A fresh document starts from here - see formState.
    if (this.editingDocumentId() === null) {
      this.markClean();
    }
  }

  // "Facturer" (project-list.ts) - picks this chantier's own client and
  // project (exactly as if the user had picked them by hand, see
  // onClientChange/onProjectChange below) then runs the same "Charger
  // chantier" import loadProjectResources() does, so invoicing a completed
  // chantier is a review-and-submit instead of rebuilding it from scratch.
  private applyFromProject(projectId: number): void {
    const project = this.projects().find(p => p.id === projectId);
    if (!project) {
      return;
    }
    // The final invoice starts from its quote's template, like its deposits
    // (the default one stays when there's no quote or it's archived).
    if (project.quote_template_id != null) {
      this.pickTemplate(project.quote_template_id);
    }

    // The chantier's own address (see project.service.ts's acceptQuoteServ -
    // it lives on the chantier's own backing document, not duplicated on
    // the Project row) - fetched first so it's ready to pass as
    // onClientChange's own preferredAddressId, rather than set separately
    // afterwards and risk losing a race against that method's own default.
    this.documentService.getDocument(project.document_id).subscribe({
      next: chantierDocument => {
        this.onClientChange(project.client_id, chantierDocument.address_id);
        this.applyRecipient(chantierDocument);
        this.onProjectChange(project.id);
        this.loadProjectResources();
      },
      error: err => {
        this.notifications.error('document-form', err);
        this.onClientChange(project.client_id);
        this.onProjectChange(project.id);
        this.loadProjectResources();
      }
    });
  }

  // "Dupliquer" (document-list.ts) - copies a source quote's or invoice's
  // client, intro/conclusion/payment terms/discount/VAT and its full
  // sections+lines into this page's local draft state, as a starting point
  // for a new one. An invoice also keeps its Lieu/Bâtiment, its client
  // reference and the chantier it bills (same as loadForEdit resolves it).
  // Nothing is created server-side here - it's exactly as if the user had
  // built all of this by hand, still fully editable, and `submit()` below
  // creates it from scratch on save (a fresh number, date and due date,
  // DRAFT status, no link back to the source document itself).
  private applyDuplicateFrom(sourceId: number): void {
    // Only for the due date default - the duplicate keeps its source's own
    // introduction/conclusion, and the source's due date would be stale.
    this.loadTemplate(this.type(), false);

    this.documentCompleteService.getDocumentComplete(sourceId).subscribe({
      next: source => {
        this.onClientChange(source.client_id, source.address_id);
        this.applyRecipient(source);

        // Its source's template while it's still offered - the default one otherwise.
        const sourceTemplate = this.templates().find(template => template.id === source.template_id && template.is_active);
        if (sourceTemplate) {
          this.templateId.set(sourceTemplate.id);
        }
        this.introduction.set(source.introduction ?? '');
        this.conclusion.set(source.conclusion ?? '');
        this.paymentTerms.set(source.payment_terms ?? '');
        this.discount.set(source.discount);
        this.vatRate.set(source.vat_rate);

        if (this.type() === 'INVOICE') {
          this.referenceClient.set(source.reference_client ?? '');
          this.applyServicePeriod(source);

          // parent_document_id is the chantier's own PROJECT document -
          // resolved back to which Project that is, same as loadForEdit. Not
          // a deposit's: its copy would be the chantier's final invoice.
          if (source.parent_document_id !== null && source.invoice_kind !== 'DEPOSIT') {
            const project = this.projects().find(p => p.document_id === source.parent_document_id);
            if (project) {
              this.onProjectChange(project.id);
            }
          }
        }

        this.sections.set(this.buildDraftSections(source));
      },
      error: err => this.notifications.error('document-form', err)
    });
  }

  // "Scanner un document" - uploads a PDF to the AI document scanner and
  // fills this invoice's own header fields (reference, due date, a
  // best-effort client guess) from its LLM extraction. Nothing server-side
  // happens here, same as applyFromProject/applyDuplicateFrom above - still
  // fully editable before submit(). Line items aren't attempted (see
  // document-scan-match.ts and the conversation that led to this scope -
  // extracting those reliably is a harder problem, left for later).
  scanDialogVisible = signal(false);
  scanFile = signal<File | null>(null);
  scanning = signal(false);
  scanError = signal<string | null>(null);
  // Shown on the form itself (not the dialog, which closes on success) -
  // the one thing worth flagging even when the scan otherwise succeeded.
  scanTruncatedWarning = signal(false);

  openScanDialog(): void {
    this.scanFile.set(null);
    this.scanError.set(null);
    this.scanDialogVisible.set(true);
  }

  onScanFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.scanFile.set(input.files?.[0] ?? null);
  }

  scanDocument(): void {
    const file = this.scanFile();
    if (!file) {
      return;
    }

    this.scanning.set(true);
    this.scanError.set(null);

    this.scannerService.scan(file).subscribe({
      next: data => {
        this.applyFromScan(data);
        this.scanning.set(false);
        this.scanDialogVisible.set(false);
      },
      error: (err: HttpErrorResponse) => {
        console.error('document-form : ' + err);
        this.scanError.set(
          err.status === 429
            ? this.transloco.translate('documents.form.scanRateLimited')
            : this.transloco.translate('documents.form.scanError')
        );
        this.scanning.set(false);
      }
    });
  }

  private applyFromScan(data: ExtractedDocumentData): void {
    this.referenceClient.set(data.reference_client ?? '');

    if (data.due_date) {
      this.dueDate.set(fromDateOnly(data.due_date));
      this.dueDateTouched = true;
    }

    const match = matchClientByName(this.pickableClients(), data.client_name_guess);
    if (match) {
      this.onClientChange(match.id);
    }

    this.scanTruncatedWarning.set(data.truncated);
  }

  // "Modifier" (document-list.ts) - loads an existing document's own data
  // in place of a blank draft. Unlike "Dupliquer", the type/date/number are
  // the source document's real ones (not reset), and submit() below updates
  // this exact document instead of creating a new one.
  private loadForEdit(id: number): void {
    this.editingDocumentId.set(id);
    this.loadLastEmail(id);
    // Just created by this same form (see submit()) - say so.
    if (this.justCreated) {
      this.saveMessage.set(this.transloco.translate('documents.form.saved'));
      this.justCreated = false;
    }

    this.documentCompleteService.getDocumentComplete(id).subscribe({
      next: source => {
        this.type.set(source.type);
        this.documentNumber.set(source.number);
        this.setTabTitle(source.number);
        // A PROJECT document's own status is always null (see
        // shared/models/document.ts) - never editable through this page
        // either way, though nothing currently routes one here.
        // Also locked for an employee who may only read this type (their
        // permissions) - the backend refuses any change anyway.
        this.locked.set(!isOpenForEditing(source.type, source.status) || !this.canWriteType(source.type));
        this.invoiceKind.set(source.invoice_kind ?? 'STANDARD');
        if (source.type === 'INVOICE' && source.parent_document_id !== null && source.invoice_kind !== 'DEPOSIT') {
          this.loadDeductions(id);
        }
        if (source.status) {
          this.status.set(source.status);
        }
        this.paidDate.set(source.paid_date ?? null);
        this.isActive.set(source.is_active);
        this.date.set(fromDateOnly(source.date));
        this.dueDate.set(source.due_date ? fromDateOnly(source.due_date) : null);
        this.dueDateTouched = true;
        this.referenceClient.set(source.reference_client ?? '');
        this.applyServicePeriod(source);

        this.onClientChange(source.client_id, source.address_id);
        this.applyRecipient(source);
        this.billedAddress.set(source.billed_address ?? null);
        // The one it was given (archived since or not) - the default one for a
        // document from before templates had none.
        if (source.template_id != null) {
          this.templateId.set(source.template_id);
        }

        this.introduction.set(source.introduction ?? '');
        this.conclusion.set(source.conclusion ?? '');
        this.paymentTerms.set(source.payment_terms ?? '');
        this.discount.set(source.discount);
        this.vatRate.set(source.vat_rate);

        // Populates the "ressource du chantier" picker/"Charger chantier"
        // with the already-linked project's data - editing never changes
        // which project an invoice is on (see UpdateDocumentData on the
        // backend), this is purely so more lines can still be added from
        // it. parent_document_id is the chantier's own PROJECT document -
        // resolved back to which Project that is via its document_id
        // (this.projects() is already loaded by the time this runs, see
        // ngOnInit).
        if (this.type() === 'INVOICE' && source.parent_document_id !== null) {
          const project = this.projects().find(p => p.document_id === source.parent_document_id);
          if (project) {
            this.onProjectChange(project.id);
          }
        }

        this.sections.set(this.buildDraftSections(source));
        this.markClean();
      },
      error: err => this.notifications.error('document-form', err)
    });
  }

  // Shared by applyDuplicateFrom and loadForEdit - rebuilds the page's local
  // draft sections/lines from a DocumentComplete's own, with fresh local ids
  // (see the `id` comment on DraftSection/DraftLine - these are
  // never sent to the backend, purely for tracking within this page).
  private buildDraftSections(source: DocumentComplete): DraftSection[] {
    return [...source.sections]
      .sort((a, b) => a.position - b.position)
      .map(section => ({
        id: nextDraftId(),
        title: section.title,
        description: section.description ?? '',
        lines: source.lines
          .filter(line => line.section_id === section.id)
          .sort((a, b) => a.position - b.position)
          .map(line => ({
            id: nextDraftId(),
            type: line.type,
            label: line.label,
            quantity: line.quantity,
            unit: line.unit,
            unit_price: line.unit_price,
            discount: line.discount,
            resource_id: line.resource_id,
          })),
      }));
  }

  // preferredAddressId: no automatic fallback (e.g. the client's own
  // primary address) - a QUOTE always starts at null, an INVOICE only ever
  // defaults to the chantier's own address, and both stay freely clearable
  // by hand afterwards (see the template's [showClear]). "Facturer"
  // (applyFromProject below) already knows which address it wants before
  // this client's addresses have even loaded - passed through here instead
  // of set separately afterwards, since setting it after would race this
  // method's own async call (whichever HTTP call resolved last would win).
  onClientChange(clientId: number | null, preferredAddressId: number | null = null, keepProject = false): void {
    this.selectedClientId.set(clientId);
    // A project picked for a previous client no longer makes sense - and
    // neither does whatever it had imported (onProjectChange(null) already
    // clears both). Except when only the recipient mode switches (see
    // onManualRecipientChange).
    if (!keepProject) {
      this.onProjectChange(null);
    }
    this.addressId.set(preferredAddressId);

    if (clientId === null) {
      this.clientAddresses.set([]);
      return;
    }

    this.clientService.getClient(clientId).subscribe({
      next: client => this.clientAddresses.set(client.addresses),
      error: err => {
        this.notifications.error('document-form', err);
        this.clientAddresses.set([]);
      }
    });
  }

  // Picking a project doesn't prefill any section/line by itself - only
  // invalidates whatever the previous project had bulk-imported (if any),
  // since it no longer applies (see clearImportedSections). Called by
  // onClientChange(null) to reset both, and by applyFromProject ("Facturer"
  // - see below) to set them from a specific chantier; there's no UI
  // control that calls this directly anymore.
  private onProjectChange(projectId: number | null): void {
    this.selectedProjectId = projectId;
    this.clearImportedSections();

    const project = this.projects().find(p => p.id === projectId);
    this.selectedProjectDocumentId = project?.document_id ?? null;

    // A new invoice on a chantier is its final invoice: the deposits it will
    // deduct, as they stand. A saved one gets the backend's own answer
    // (loadDeductions).
    if (this.editingDocumentId() === null) {
      this.deductions.set([]);
      if (projectId !== null && this.type() === 'INVOICE') {
        this.projectService.getBilling(projectId).subscribe({
          next: billing => {
            if (this.selectedProjectId === projectId) {
              this.deductions.set(billing.deductible);
            }
          },
          error: err => this.notifications.error('document-form', err)
        });
      }
    }
  }

  // "Charger chantier" - copies the selected project's own PROJECT document
  // sections+lines wholesale into this document's draft (same
  // buildDraftSections used for "Dupliquer" an offer - a chantier's resource
  // ledger IS a document now, not a flat list, so there's no "Matériel"/
  // "Service" regrouping to do anymore, its own section titles are kept
  // as-is). Every line comes in - a resource already on a section typed by
  // hand still gets billed for the chantier's own quantity (a resource is
  // only kept out of its own section's picker) - an empty section doesn't. Replaces
  // whatever a previous load had imported - never touches a section the
  // user added by hand.
  loadProjectResources(): void {
    if (this.selectedProjectDocumentId === null) {
      return;
    }

    this.clearImportedSections();

    this.documentCompleteService.getDocumentComplete(this.selectedProjectDocumentId).subscribe({
      next: source => {
        const importedSections = this.buildDraftSections(source).filter(section => section.lines.length > 0);

        for (const section of importedSections) {
          this.importedSectionIds.add(section.id);
        }
        this.sections.update(sections => [...sections.filter(section => !isBlankSection(section)), ...importedSections]);
        // When the work was done: the chantier's planned dates, unless the
        // invoice already says.
        if (!this.serviceDateStart() && !this.serviceDateEnd()) {
          const period = servicePeriodOfSections(source.sections);
          this.serviceDateStart.set(period.start);
          this.serviceDateEnd.set(period.end);
        }
      },
      error: err => this.notifications.error('document-form', err)
    });
  }

  private clearImportedSections(): void {
    if (this.importedSectionIds.size === 0) {
      return;
    }
    this.sections.update(sections => sections.filter(s => !this.importedSectionIds.has(s.id)));
    this.importedSectionIds.clear();
  }

  private onSaved(): void {
    this.markClean();
    this.submitting.set(false);
    this.saveMessage.set(this.transloco.translate('documents.form.saved'));
  }

  // "Aperçu" - the saved document's own PDF (what the backend has, so
  // unsaved edits on the page aren't in it), in a new tab. The tab is opened
  // right away, in the click itself: one opened later, once the PDF has
  // arrived, is what popup blockers stop.
  openPreview(): void {
    const id = this.editingDocumentId();
    if (id === null) {
      return;
    }
    this.errorMessage.set(null);
    const tab = window.open('', '_blank');
    const pdf$ = this.type() === 'INVOICE' ? this.documentService.getInvoicePdf(id) : this.documentService.getQuotePdf(id);
    pdf$.subscribe({
      next: blob => {
        const url = URL.createObjectURL(blob);
        if (tab) {
          tab.location.href = url;
        } else {
          window.open(url, '_blank');
        }
      },
      error: async err => {
        console.error('document-form : ' + err);
        tab?.close();
        const key = await qrBillErrorKey(err, 'documents.pdfError');
        const message = this.transloco.translate(key);
        this.profileErrorMessage.set(needsCompanyProfile(key) ? message : null);
        this.errorMessage.set(message);
      }
    });
  }

  cancel(): void {
    this.router.navigate(['/documents'], { queryParams: { type: this.type() } });
  }

  async submit(): Promise<void> {
    if (this.locked()) {
      return;
    }

    const clientId = this.selectedClientId();
    if (clientId === null) {
      this.showRequired.set(true);
      this.errorMessage.set(this.transloco.translate('documents.form.chooseClient'));
      return;
    }

    // Also refused by the backend, but with a generic error.
    if (this.sections().some(section => !section.title.trim())) {
      this.showRequired.set(true);
      this.errorMessage.set(this.transloco.translate('documents.form.sectionTitleRequired'));
      return;
    }

    // Caught here rather than as a 400 from the backend - a line whose
    // quantity or price was emptied (p-inputnumber gives null) can't be saved.
    const incompleteLine = this.sections().some(section =>
      section.lines.some(line => line.quantity === null || line.unit_price === null || !line.label.trim())
    );
    if (incompleteLine) {
      this.showRequired.set(true);
      this.errorMessage.set(this.transloco.translate('documents.form.incompleteLine'));
      return;
    }

    if (this.manualRecipient() && (!this.recipientName().trim() || !POSTAL_CODE_CITY_PATTERN.test(this.recipientPostalCodeCity()))) {
      this.showRequired.set(true);
      this.errorMessage.set(this.transloco.translate('documents.form.recipientRequired'));
      return;
    }
    // Same limit as the backend's resolveRecipient: the QR-bill puts the
    // complement and the street on one 70-character line ("complement, street").
    if (this.manualRecipient() && [this.recipientComplement().trim(), this.recipientStreet().trim()].filter(Boolean).join(', ').length > 70) {
      this.errorMessage.set(this.transloco.translate('documents.form.recipientTooLong'));
      return;
    }
    const serviceStart = this.serviceDateStart();
    const serviceEnd = this.serviceDateEnd();
    if (this.type() === 'INVOICE' && serviceStart && serviceEnd && serviceEnd < serviceStart) {
      this.errorMessage.set(this.transloco.translate('notifications.codes.SERVICE_PERIOD_INVALID'));
      return;
    }

    this.errorMessage.set(null);
    this.saveMessage.set(null);
    this.submitting.set(true);

    try {
      const editingId = this.editingDocumentId();

      if (editingId !== null) {
        await firstValueFrom(this.documentService.updateDocument(editingId, {
          client_id: clientId,
          address_id: this.addressId(),
          reference_client: this.referenceClient().trim() || null,
          date: toDateOnly(this.date()),
          discount: this.discount(),
          vat_rate: this.vatRate(),
          payment_terms: this.paymentTerms(),
          due_date: this.dueDateForApi(),
          ...this.servicePeriodForApi(),
          introduction: this.introduction(),
          conclusion: this.conclusion(),
          // Left out when the templates couldn't load: the backend keeps the
          // document's own (null would switch it to the default one).
          ...(this.templateId() !== null ? { template_id: this.templateId() } : {}),
          ...this.recipientForApi(),
        }));

        await firstValueFrom(this.documentService.replaceContent(editingId, this.contentForApi()));

        this.onSaved();
        return;
      }

      const document = await firstValueFrom(this.documentService.createDocument({
        type: this.type(),
        client_id: clientId,
        address_id: this.addressId(),
        reference_client: this.referenceClient().trim() || null,
        // A QUOTE never has one (forced null server-side regardless); an
        // INVOICE points at the picked chantier's own PROJECT document, not
        // the Project row's id (see selectedProjectDocumentId).
        parent_document_id: this.type() === 'INVOICE' ? this.selectedProjectDocumentId : null,
        date: toDateOnly(this.date()),
        discount: this.discount(),
        vat_rate: this.vatRate(),
        payment_terms: this.paymentTerms(),
        due_date: this.dueDateForApi(),
        ...this.servicePeriodForApi(),
        introduction: this.introduction(),
        conclusion: this.conclusion(),
        template_id: this.templateId(),
        // Every document starts as a draft - status changes happen
        // afterwards, not at creation.
        status: 'DRAFT',
        ...this.recipientForApi(),
      }));

      // The document exists from here on, whatever happens to its content
      // below - a retry after a failed save has to update this one, not
      // create a second one (which, for a chantier's invoice, the backend
      // would refuse: a chantier is invoiced once).
      this.editingDocumentId.set(document.id);
      this.documentNumber.set(document.number);

      await firstValueFrom(this.documentService.replaceContent(document.id, this.contentForApi()));

      // Same page, now editing the document it just created: documents/:id
      // (replacing documents/new in the history, so "back" doesn't lead to a
      // blank form again) - its title, number, breadcrumb and "Aperçu" all
      // follow, and a reload opens this same document. The "saved" flag
      // carries the confirmation over to the page that loads (loadForEdit).
      this.markClean();
      this.router.navigate(['/documents', document.id], { replaceUrl: true, state: { saved: true, replaceTrail: true } });
    } catch (err) {
      console.error('document-form : ' + err);
      this.submitting.set(false);
      // A code the user can act on (a deposit still a draft...), or the generic one.
      const key = httpErrorKey(err);
      this.errorMessage.set(this.transloco.translate(key.startsWith('notifications.codes.') ? key : 'documents.form.saveError'));
    }
  }

  // The whole draft as one payload - sent in a single request (see
  // DocumentService.replaceContent), both for a brand new document and an
  // edited one: the backend archives whatever was there and recreates it all
  // in one transaction, so a failed save never leaves the content half-
  // rewritten (a new document's header is its own request before it, see
  // submit()). No scheduling UI on this page (a QUOTE/INVOICE's own sections
  // don't need one, only a chantier's might, handled separately).
  private contentForApi(): DocumentContentSection[] {
    return this.sections().map(section => ({
      title: section.title,
      description: section.description.trim() || null,
      date_start: null,
      date_end: null,
      note: null,
      lines: section.lines.map(line => ({
        type: line.type,
        label: line.label,
        quantity: line.quantity ?? 0,
        unit: line.unit,
        unit_price: line.unit_price,
        discount: line.discount,
        resource_id: line.resource_id,
      })),
    }));
  }

}
