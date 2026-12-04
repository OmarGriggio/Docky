import { InvoiceRemindersDialog } from '../../reminders/invoice-reminders/invoice-reminders';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { PermissionService } from '../../../shared/services/permission.service';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { Observable } from 'rxjs';
import { Tabs, TabList, Tab } from 'primeng/tabs';
import { TableModule, TableEditCompleteEvent, TableEditInitEvent } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { Button } from 'primeng/button';
import { Menu } from 'primeng/menu';
import { Select } from 'primeng/select';
import { MenuItem } from 'primeng/api';
import { TranslocoPipe, TranslocoService, translateSignal } from '@jsverse/transloco';
import { DocumentService } from '../document.service';
import { Document, DocumentType, DocumentStatus } from '../../../shared/models/document';
import { documentStatusSeverity, daysOverdue, formatPrice, matchesSearch, invoiceAmountDue, invoiceKind } from '../../../shared/utils/display';
import { nextStatuses } from '../../../shared/utils/document-status';
import { ClientService } from '../../clients/client.service';
import { Client } from '../../../shared/models/client';
import { AddressService } from '../../addresses/address.service';
import { Address } from '../../../shared/models/address';
import { ConfirmDialogComponent } from '../../../shared/components/confirm-dialog/confirm-dialog';
import { ListToolbarComponent } from '../../../shared/components/list-toolbar/list-toolbar';
import { DocumentLedger } from '../../../shared/components/document-ledger/document-ledger';
import { AppDatePipe } from '../../../shared/pipes/app-date.pipe';
import { PricePipe } from '../../../shared/pipes/price.pipe';
import { needsCompanyProfile, qrBillErrorKey } from '../../../shared/utils/api-error';
import { CompanyProfileLink } from '../../../shared/components/company-profile-link/company-profile-link';
import { BreakpointService } from '../../../shared/services/breakpoint.service';
import { NotificationService } from '../../../shared/services/notification.service';
import { PaidDateDialog } from '../paid-date-dialog/paid-date-dialog';
import { DocumentEmailDialog } from '../document-email-dialog/document-email-dialog';
import { AuthService } from '../../auth/auth.service';

@Component({
  selector: 'app-document-list',
  standalone: true,
  imports: [RouterLink, ListToolbarComponent, Tabs, TabList, Tab, TableModule, TagModule, Button, Menu, Select, FormsModule, AppDatePipe, PricePipe, ConfirmDialogComponent, DocumentLedger, InvoiceRemindersDialog, PaidDateDialog, DocumentEmailDialog, TranslocoPipe, CompanyProfileLink],
  templateUrl: './document-list.html'
})
export class DocumentListComponent implements OnInit {

  private notifications = inject(NotificationService);
  private route = inject(ActivatedRoute);
  private permissions = inject(PermissionService);

  // Per the document's type (an employee's permissions): a quote or invoice
  // in read only has no status change, archiving or duplicating.
  canWriteType(type: DocumentType | null): boolean {
    return type === 'QUOTE' ? this.permissions.can('quotes', 'WRITE')
      : type === 'INVOICE' ? this.permissions.can('invoices', 'WRITE')
      : this.permissions.can('quotes', 'WRITE') || this.permissions.can('invoices', 'WRITE');
  }
  isMobile = inject(BreakpointService).isMobile;
  private router = inject(Router);
  private documentService = inject(DocumentService);
  private clientService = inject(ClientService);
  private addressService = inject(AddressService);
  private transloco = inject(TranslocoService);
  private auth = inject(AuthService);

  documents = signal<Document[]>([]);
  clients = signal<Client[]>([]);
  addresses = signal<Address[]>([]);
  currentType = signal<DocumentType | null>(null);
  showArchived = signal(false);

  private documentsLabel = translateSignal('nav.documents');
  private quotesLabel = translateSignal('nav.quotes');
  private invoicesLabel = translateSignal('nav.invoices');
  private projectsLabel = translateSignal('nav.projects');

  // "Documents" alone, or "Documents — Offres"/"— Factures" when filtered by
  // type (see resource-list.ts's own toolbarTitle for the same pattern).
  // PROJECT never actually appears here (this list only ever fetches
  // QUOTE/INVOICE - see loadDocuments below) but DocumentType still includes
  // it, so the switch needs a case for it regardless.
  toolbarTitle = computed(() => {
    const type = this.currentType();
    const suffix = type === 'QUOTE' ? this.quotesLabel()
      : type === 'INVOICE' ? this.invoicesLabel()
      : type === 'PROJECT' ? this.projectsLabel()
      : null;
    return suffix ? `${this.documentsLabel()} — ${suffix}` : this.documentsLabel();
  });

  // The toolbar's search box - matches any column of the table (number,
  // client, location, date, due date, amounts, discount, status), each typed
  // word anywhere among them, on the values as displayed. Done in the
  // browser on the already-loaded list.
  search = signal('');
  // The invoices list's tabs: every invoice, only the deposits, only the
  // final invoices (invoiceKind - what the Acompte/Finale tags show). Back
  // to every one whenever the list's type changes.
  kindFilter = signal<'ALL' | 'DEPOSIT' | 'FINAL'>('ALL');
  filteredDocuments = computed(() => {
    const kind = this.kindFilter();
    return this.documents()
      .filter(document => kind === 'ALL' || invoiceKind(document) === kind)
      .filter(document => matchesSearch(this.searchableText(document), this.search()));
  });

  private searchableText(document: Document): string {
    const appDate = new AppDatePipe();
    return [
      document.number,
      this.clientName(document),
      this.location(document),
      appDate.transform(document.date),
      appDate.transform(document.due_date),
      formatPrice(document.amount_excl_vat),
      formatPrice(document.amount_incl_vat),
      document.discount,
      this.statusLabel(document),
      this.kindLabel(document),
    ].filter(value => value !== null && value !== undefined && value !== '').join(' ');
  }

  // includeArchived on the clients fetch too - an archived client's name
  // should still resolve for a document that references them, same as
  // document-detail.ts's own clientNames.
  private clientNames = computed(() => {
    const names = new Map<number, string>();
    for (const client of this.clients()) {
      names.set(client.id, client.company_name || `${client.first_name ?? ''} ${client.last_name ?? ''}`.trim());
    }
    return names;
  });

  confirmVisible = signal(false);
  confirmMessage = signal('');

  private documentPendingArchive: Document | null = null;

  // Computed once, right when the ⋮ button is clicked - see
  // user-list.ts's own openActionsMenu for why a live
  // [model]="getActions(document)" template expression breaks p-menu (it
  // needs a click, then a second one, to actually fire an action).
  menuItems: MenuItem[] = [];

  openActionsMenu(menu: Menu, event: Event, document: Document): void {
    this.menuItems = this.getActions(document);
    menu.toggle(event);
  }

  acceptConfirmVisible = signal(false);

  // The payment date asked for (PaidDateDialog): an invoice being marked
  // paid (`status`), or a paid one's date corrected (`edit`).
  paidDateDocument = signal<Document | null>(null);
  paidDateVisible = signal(false);
  private paidDateMode: 'status' | 'edit' = 'status';
  private documentPendingAccept: Document | null = null;

  // Expandable rows (see document-list.html) - the row's own expand/collapse
  // state, PrimeNG's usual pattern. The document's own sections/lines
  // themselves are fetched by <app-document-ledger> once the row is
  // expanded (it's only mounted then) - see shared/components/document-ledger.
  expandedRowKeys: Record<number, boolean> = {};

  ngOnInit(): void {
    this.route.queryParamMap.subscribe(params => {
      this.currentType.set(params.get('type') as DocumentType | null);
      this.kindFilter.set('ALL');
      this.loadDocuments();
    });

    this.clientService.getClients(true).subscribe({
      next: data => this.clients.set(data),
      error: err => this.notifications.error('document-list', err)
    });

    this.addressService.getAddresses().subscribe({
      next: data => this.addresses.set(data),
      error: err => this.notifications.error('document-list', err)
    });
  }

  // A document made out to a recipient typed by hand (the "Non défini"
  // client) shows that recipient - "Non défini" itself would say nothing.
  clientName(document: Document): string {
    return document.recipient_name ?? this.clientNames().get(document.client_id) ?? '—';
  }

  // document.status is null for a PROJECT document only (see
  // shared/models/document.ts) - never seen here (this list is always
  // filtered to QUOTE/INVOICE), but the type still allows it. Own
  // translated labels (documents.status.*), not the untranslated
  // documentStatusLabel from shared/utils/display.ts - see commit notes for
  // why that shared one isn't touched yet.
  statusLabel(document: Document): string {
    return document.status ? this.transloco.translate(`documents.status.${document.status}`) : '—';
  }

  // "Acompte" for a chantier's deposit invoice, "Finale" for its final
  // invoice once sent with deposits deducted (backend deposit.ts).
  kindLabel(document: Document): string | null {
    const kind = invoiceKind(document);
    return kind === 'DEPOSIT' ? this.transloco.translate('documents.kind.deposit')
      : kind === 'FINAL' ? this.transloco.translate('documents.kind.final')
      : null;
  }

  // What's left to pay - a final invoice's deposits are invoices of their own.
  amountDue(document: Document): number {
    return invoiceAmountDue(document);
  }

  statusSeverity(document: Document): 'secondary' | 'info' | 'success' | 'danger' {
    return document.status ? documentStatusSeverity(document.status) : 'secondary';
  }

  overdueDays(document: Document): number | null {
    return daysOverdue(document);
  }

  // Same resolution as project-detail.ts's own: the document's own picked
  // address (address_id) if it has one, else its client's primary address,
  // else whichever address of that client comes first.
  location(document: Document): string {
    if (document.recipient_name) {
      return document.recipient_street ?? document.recipient_city ?? '—';
    }
    const clientAddresses = this.addresses().filter(a => a.client_id === document.client_id);
    const address = clientAddresses.find(a => a.id === document.address_id)
      ?? clientAddresses.find(a => a.is_primary)
      ?? clientAddresses[0];
    return address?.street ?? '—';
  }

  // Which type gets created is decided by which filtered list you're on
  // (Offres or Factures) - there's no type picker in the form itself
  // anymore. Falls back to the form's own default (QUOTE) if this list
  // somehow isn't type-filtered.
  createDocument(): void {
    this.router.navigate(['/documents/new'], this.currentType() ? { queryParams: { type: this.currentType() } } : {});
  }

  loadDocuments(): void {
    this.documentService.getDocuments(this.currentType() ?? undefined, this.showArchived()).subscribe({
      next: data => {
        this.documents.set(data);
      },
      error: err => {
        this.notifications.error('document-list', err);
      }
    });
  }

  onShowArchivedChange(value: boolean): void {
    this.showArchived.set(value);
    this.loadDocuments();
  }

  // Whether the Statut cell can still be changed from the list: an active document
  // past DRAFT/SENT has reached a final status (see document.service.ts's
  // SETTABLE_STATUSES - a SENT invoice still moves on to PAID/CANCELLED, even
  // though its content is frozen). Public for the template.
  isEditable(document: Document): boolean {
    return this.canWriteType(document.type) && this.reachableStatuses(document, document.status).length > 0;
  }

  // Where a document can go from there - accepting a quote creates its
  // chantier, so only with the chantiers module too.
  private reachableStatuses(document: Document, current: DocumentStatus | null): DocumentStatus[] {
    return nextStatuses(document.type, current, document.is_active)
      .filter(status => status !== 'ACCEPTED' || this.permissions.can('projects', 'WRITE'));
  }

  // Picking ACCEPTED goes through the confirm dialog below
  // (onStatusEditComplete/onAcceptConfirmed) rather than saving right away -
  // it creates a chantier and carries resources over, not a plain status
  // write.
  private statusOption(status: DocumentStatus): { label: string; value: DocumentStatus } {
    return { label: this.transloco.translate(`documents.status.${status}`), value: status };
  }

  // The current status, then where it can go (document-status.ts). Built
  // fresh on every call (not cached) so each one picks up whatever language
  // is active right now - see statusLabel's own reasoning above.
  statusOptionsFor(document: Document): { label: string; value: DocumentStatus }[] {
    const current = document.status ?? 'DRAFT';
    return [current, ...this.reachableStatuses(document, current)].map(status => this.statusOption(status));
  }

  // Snapshotted right as a cell enters edit mode (before the select's own
  // ngModel can touch document.status) - onStatusEditComplete needs it to
  // tell an actual change into ACCEPTED apart from picking it again, and
  // onAcceptCancelled needs it to put the select back where it was.
  private statusBeforeEdit: DocumentStatus | null = null;
  // The row whose cell is open, kept as the document itself: event.index is
  // its position among the rows shown (filteredDocuments - a search or a
  // kind tab leaves some out), and those can change while the cell is open
  // (a tab clicked) - an index into another list once picked another
  // document, and sent it its own status (a 409) or never saved the change.
  private editedDocument: Document | null = null;

  onStatusEditInit(event: TableEditInitEvent): void {
    this.editedDocument = event.index !== undefined ? this.filteredDocuments()[event.index] ?? null : null;
    this.statusBeforeEdit = this.editedDocument?.status ?? null;
  }

  // The document kept by onStatusEditInit, not event.data: [pEditableColumn]
  // is bound to document.status itself, matching PrimeNG's own docs/
  // internal cancel-path logic - see client-list.ts's own (former)
  // onCellEditComplete for the same reasoning.
  onStatusEditComplete(event: TableEditCompleteEvent): void {
    const document = this.editedDocument;
    this.editedDocument = null;
    if (!document || document.status === null) {
      return;
    }
    // The cell was opened and closed again without picking anything else -
    // nothing to save (the backend refuses a "change" to the same status).
    if (document.status === this.statusBeforeEdit) {
      return;
    }
    this.saveStatus(document, document.status);
  }

  // The phone's own status select (document-list.html's cards - no table
  // cell to edit there): same save path as the table's cell editor above,
  // with the status before the change snapshotted the same way.
  changeStatus(document: Document, status: DocumentStatus): void {
    if (status === document.status) {
      return;
    }
    this.statusBeforeEdit = document.status;
    document.status = status;
    this.saveStatus(document, status);
  }

  private saveStatus(document: Document, status: DocumentStatus): void {
    if (status === 'ACCEPTED' && this.statusBeforeEdit !== 'ACCEPTED') {
      this.confirmAcceptQuote(document);
      return;
    }
    // Paid: on which day first (today unless another is picked).
    if (status === 'PAID') {
      this.askPaidDate(document, 'status');
      return;
    }
    this.sendStatus(document, status);
  }

  private sendStatus(document: Document, status: DocumentStatus, paidDate?: string): void {
    this.documentService.updateStatus(document.id, status, paidDate).subscribe({
      // Mutate the *same* document object in place with the server's
      // canonical value, rather than swapping in a new object - same
      // reasoning as every other list's own row-identity fix this session.
      next: updated => {
        Object.assign(document, updated);
        this.documents.update(documents => [...documents]);
      },
      error: err => {
        this.notifications.error('document-list', err);
        this.loadDocuments();
      }
    });
  }

  getActions(document: Document): MenuItem[] {
    const canWrite = this.canWriteType(document.type);
    return [
      ...(canWrite ? [document.is_active
        ? { label: this.transloco.translate('common.archive'), command: () => this.archiveDocument(document) }
        : { label: this.transloco.translate('common.unarchive'), command: () => this.unarchiveDocument(document) }] : []),
      {
        label: this.transloco.translate('documents.modify'),
        command: () => this.router.navigate(['/documents', document.id])
      },
      ...(this.canSendEmail(document)
        ? [{ label: this.transloco.translate('documents.email.title'), command: () => this.openEmail(document) }]
        : []),
      // An overdue invoice gets payment reminders (see daysOverdue) - and one
      // that already has some shows them, paid since or not.
      ...(this.overdueDays(document) !== null || document.reminder_level
        ? [{ label: this.transloco.translate('reminders.dialog.menu'), command: () => this.openReminders(document) }]
        : []),
      // A paid invoice's payment date, corrected - not once archived (refused
      // server-side, like every other change).
      ...(canWrite && document.is_active && document.type === 'INVOICE' && document.status === 'PAID'
        ? [{ label: this.transloco.translate('documents.paidDate.edit'), command: () => this.askPaidDate(document, 'edit') }]
        : []),
      // A quote or an invoice - a new draft pre-filled from this one (see
      // document-form.ts's applyDuplicateFrom). Not a deposit: a deposit only
      // comes from its chantier's "Facture d'acompte".
      ...(document.invoice_kind === 'DEPOSIT' || !canWrite
        ? []
        : [{ label: this.transloco.translate('clients.duplicate'), command: () => this.duplicateDocument(document) }])
    ];
  }

  // A status change called off in its dialog leaves the table's cell editor
  // open (PrimeNG doesn't close it): it's still this row's - picking a status
  // again there must save it, not just change the screen.
  private keepEditing(document: Document): void {
    this.editedDocument = document;
  }

  private askPaidDate(document: Document, mode: 'status' | 'edit'): void {
    this.paidDateMode = mode;
    this.paidDateDocument.set(document);
    this.paidDateVisible.set(true);
  }

  onPaidDateConfirmed(paidDate: string): void {
    const document = this.paidDateDocument();
    this.paidDateDocument.set(null);
    if (!document) {
      return;
    }
    if (this.paidDateMode === 'status') {
      this.sendStatus(document, 'PAID', paidDate);
      return;
    }
    this.documentService.updatePaidDate(document.id, paidDate).subscribe({
      next: updated => {
        Object.assign(document, updated);
        this.documents.update(documents => [...documents]);
        this.notifications.success('documents.paidDate.saved');
      },
      error: err => this.notifications.error('document-list', err)
    });
  }

  // Marking it paid called off: the select already shows "Payée" - put the
  // status it had back.
  onPaidDateCancelled(): void {
    const document = this.paidDateDocument();
    this.paidDateDocument.set(null);
    if (document && this.paidDateMode === 'status') {
      document.status = this.statusBeforeEdit;
      this.documents.update(documents => [...documents]);
      this.keepEditing(document);
    }
  }

  private duplicateDocument(document: Document): void {
    this.router.navigate(['/documents/new'], { queryParams: { type: document.type, duplicateFrom: document.id } });
  }

  private confirmAcceptQuote(document: Document): void {
    this.documentPendingAccept = document;
    this.acceptConfirmVisible.set(true);
  }

  // The select already flipped document.status to ACCEPTED in memory (two-
  // way bound) the moment it was picked - put it back so the row doesn't
  // show "Acceptée" for a quote that was never actually validated.
  onAcceptCancelled(): void {
    const document = this.documentPendingAccept;
    if (document) {
      document.status = this.statusBeforeEdit;
      this.keepEditing(document);
    }
    this.documentPendingAccept = null;
  }

  onAcceptConfirmed(): void {
    const document = this.documentPendingAccept;
    if (!document) {
      return;
    }
    this.documentPendingAccept = null;

    // Straight to the chantier it created - planning it is what comes next.
    this.documentService.acceptQuote(document.id).subscribe({
      next: accepted => this.router.navigate(['/projects', accepted.project_id]),
      error: err => {
        this.notifications.error('document-list', err);
        document.status = this.statusBeforeEdit;
      }
    });
  }

  private archiveDocument(document: Document): void {
    this.documentPendingArchive = document;
    this.confirmMessage.set(this.transloco.translate('documents.archiveConfirm', { number: document.number }));
    this.confirmVisible.set(true);
  }

  onArchiveConfirmed(): void {
    const document = this.documentPendingArchive;
    if (!document) {
      return;
    }
    this.documentPendingArchive = null;

    this.documentService.archiveDocument(document.id).subscribe({
      next: () => {
        this.loadDocuments();
      },
      error: err => {
        this.notifications.error('document-list', err);
      }
    });
  }

  private unarchiveDocument(document: Document): void {
    this.documentService.unarchiveDocument(document.id).subscribe({
      next: () => {
        this.loadDocuments();
      },
      error: err => {
        this.notifications.error('document-list', err);
      }
    });
  }

  openPdf(document: Document): void {
    this.openBlob(document.type === 'INVOICE' ? this.documentService.getInvoicePdf(document.id) : this.documentService.getQuotePdf(document.id));
  }

  // The invoice's payment reminders (InvoiceRemindersDialog).
  remindersVisible = signal(false);
  remindersDocument = signal<Document | null>(null);

  private openReminders(document: Document): void {
    this.remindersDocument.set(document);
    this.remindersVisible.set(true);
  }

  // "Envoyer par e-mail" (DocumentEmailDialog) - the company's admin, a
  // quote or invoice not archived, cancelled or rejected.
  emailDocument = signal<Document | null>(null);
  emailVisible = signal(false);

  private canSendEmail(document: Document): boolean {
    return (this.auth.isAdmin() || this.auth.isPlatformAdmin())
      && (document.type === 'QUOTE' || document.type === 'INVOICE')
      && document.is_active
      && document.status !== 'CANCELLED' && document.status !== 'REJECTED';
  }

  private openEmail(document: Document): void {
    this.emailDocument.set(document);
    this.emailVisible.set(true);
  }

  // A draft sent is SENT now.
  onEmailSent(status: DocumentStatus): void {
    const document = this.emailDocument();
    if (document && document.status !== status) {
      Object.assign(document, { status });
      this.documents.update(documents => [...documents]);
    }
  }

  // The highest reminder sent, by its level's name.
  reminderTag(level: number): string {
    return this.transloco.translate(`reminders.levels.${level}`);
  }

  // Shown above the list when a PDF can't be generated - most often the
  // company's own IBAN or address missing from Profil (invoice/reminder
  // QR-bill), which the user can fix once there.
  pdfErrorMessage = signal<string | null>(null);
  // That error is the company's own data (IBAN, address): a link to "Mon
  // entreprise" under it.
  pdfErrorNeedsProfile = signal(false);

  private openBlob(pdf$: Observable<Blob>): void {
    this.pdfErrorMessage.set(null);
    pdf$.subscribe({
      next: blob => {
        const url = window.URL.createObjectURL(blob);
        window.open(url, '_blank');
      },
      error: async err => {
        console.error('document-list : ' + err);
        const key = await qrBillErrorKey(err, 'documents.pdfError');
        this.pdfErrorNeedsProfile.set(needsCompanyProfile(key));
        this.pdfErrorMessage.set(this.transloco.translate(key));
      }
    });
  }

}
