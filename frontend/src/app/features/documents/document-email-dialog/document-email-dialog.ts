import { Component, computed, effect, inject, input, model, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Dialog } from 'primeng/dialog';
import { Button } from 'primeng/button';
import { InputText } from 'primeng/inputtext';
import { Textarea } from 'primeng/textarea';
import { Checkbox } from 'primeng/checkbox';
import { TranslocoPipe } from '@jsverse/transloco';
import { DocumentService } from '../document.service';
import { DocumentStatus } from '../../../shared/models/document';
import { DocumentEmailDraft } from '../../../shared/models/document-email';
import { AuthService } from '../../auth/auth.service';
import { NotificationService } from '../../../shared/services/notification.service';
import { CompanyProfileLink } from '../../../shared/components/company-profile-link/company-profile-link';
import { needsCompanyProfile } from '../../../shared/utils/api-error';
import { documentEmailErrorKey } from './document-email-error';
import { formatDateTime } from '../../../shared/utils/date-time';

// "Envoyer par e-mail": a quote or an invoice sent to its client, its PDF
// attached - the recipient, subject and message prefilled by the backend in
// the client's language, all editable. The company's admin only (the pages
// show the action only to them, the backend refuses anyone else). A draft
// sent becomes SENT (`sent` gives its new status). At most a few a day -
// the count is shown, the limit's own message once reached.
@Component({
  selector: 'app-document-email-dialog',
  standalone: true,
  imports: [FormsModule, Dialog, Button, InputText, Textarea, Checkbox, TranslocoPipe, CompanyProfileLink],
  templateUrl: './document-email-dialog.html',
})
export class DocumentEmailDialog {

  private documentService = inject(DocumentService);
  private notifications = inject(NotificationService);
  private auth = inject(AuthService);

  visible = model<boolean>(false);
  documentId = input<number | null>(null);
  documentNumber = input<string>('');
  // One of the invoice's reminders (its level) instead of the document itself.
  reminderLevel = input<number | null>(null);

  sent = output<DocumentStatus>();

  draft = signal<DocumentEmailDraft | null>(null);
  loading = signal(false);
  sending = signal(false);
  to = signal('');
  subject = signal('');
  message = signal('');
  copyToMe = signal(false);
  showRequired = signal(false);
  errorKey = signal<string | null>(null);

  // The public demo company never sends (its login is public).
  isDemo = computed(() => this.auth.isDemoCompany());
  limitReached = computed(() => {
    const draft = this.draft();
    return !!draft && draft.sentInWindow >= draft.dailyLimit;
  });
  showProfileLink = computed(() => needsCompanyProfile(this.errorKey()));

  constructor() {
    // Every opening starts from the backend's prefilled texts.
    effect(() => {
      const id = this.documentId();
      const level = this.reminderLevel();
      if (this.visible() && id !== null) {
        this.load(id, level);
      }
    });
  }

  readonly sentAt = formatDateTime;

  private load(id: number, level: number | null): void {
    this.draft.set(null);
    this.errorKey.set(null);
    this.showRequired.set(false);
    this.copyToMe.set(false);
    this.loading.set(true);
    this.documentService.getEmailDraft(id, level).subscribe({
      next: draft => {
        this.draft.set(draft);
        this.to.set(draft.to ?? '');
        this.subject.set(draft.subject);
        this.message.set(draft.message);
        this.loading.set(false);
      },
      error: err => {
        this.loading.set(false);
        this.visible.set(false);
        this.notifications.error('document-email-dialog', err);
      }
    });
  }

  send(): void {
    const id = this.documentId();
    if (id === null || this.sending()) {
      return;
    }
    if (!this.to().trim() || !this.subject().trim() || !this.message().trim()) {
      this.showRequired.set(true);
      this.errorKey.set('common.requiredFields');
      return;
    }
    this.errorKey.set(null);
    this.sending.set(true);
    this.documentService.sendEmail(id, {
      to: this.to().trim(),
      subject: this.subject(),
      message: this.message(),
      copyToMe: this.copyToMe(),
      reminderLevel: this.reminderLevel(),
    }).subscribe({
      next: result => {
        this.sending.set(false);
        this.visible.set(false);
        this.notifications.success('documents.email.sent', { to: this.to().trim() });
        this.sent.emit(result.status);
      },
      error: async err => {
        this.sending.set(false);
        console.error('document-email-dialog :', err);
        this.errorKey.set(await documentEmailErrorKey(err));
      }
    });
  }
}
