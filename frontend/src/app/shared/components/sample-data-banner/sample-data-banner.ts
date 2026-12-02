import { Component, computed, inject, input, output, signal } from '@angular/core';
import { Button } from 'primeng/button';
import { TranslocoPipe } from '@jsverse/transloco';
import { AuthService } from '../../../features/auth/auth.service';
import { CompanyService } from '../../../features/profile/company.service';
import { NotificationService } from '../../services/notification.service';
import { ConfirmDialogComponent } from '../confirm-dialog/confirm-dialog';
import { Company } from '../../models/company';

// On the dashboard while a self-registered company still has its sample
// data (backend modules/onboarding): says those clients and documents are
// examples, and offers to delete them - its numbering then starts again from
// its first number. For whoever may (the company's admin, the platform
// admin); `deleted` lets the page reload what it shows.
@Component({
  selector: 'app-sample-data-banner',
  standalone: true,
  imports: [Button, TranslocoPipe, ConfirmDialogComponent],
  template: `
    @if (visible()) {
      <div class="flex flex-wrap items-center gap-3 rounded-lg border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900">
        <i class="pi pi-info-circle" aria-hidden="true"></i>
        <span class="flex-1 min-w-60">{{ 'sampleData.banner' | transloco }}</span>
        <p-button size="small" severity="secondary" [outlined]="true" icon="pi pi-trash"
          [label]="'sampleData.delete' | transloco" [loading]="deleting()" (onClick)="confirmVisible.set(true)" />
      </div>
      <app-confirm-dialog
        [(visible)]="confirmVisible"
        [title]="'sampleData.delete' | transloco"
        [message]="'sampleData.confirm' | transloco"
        [confirmLabel]="'sampleData.confirmAction' | transloco"
        (confirmed)="delete()"
      />
    }
  `,
})
export class SampleDataBanner {
  private auth = inject(AuthService);
  private companyService = inject(CompanyService);
  private notifications = inject(NotificationService);

  company = input<Company | null>(null);
  deleted = output<void>();

  confirmVisible = signal(false);
  deleting = signal(false);

  visible = computed(() => this.company()?.has_sample_data === true && (this.auth.isAdmin() || this.auth.isPlatformAdmin()));

  delete(): void {
    const company = this.company();
    if (!company) {
      return;
    }
    this.deleting.set(true);
    this.companyService.deleteSampleData(company.id).subscribe({
      next: () => {
        this.deleting.set(false);
        this.notifications.success('sampleData.deleted');
        this.deleted.emit();
      },
      error: err => {
        this.deleting.set(false);
        this.notifications.error('sample-data-banner', err);
      },
    });
  }
}
