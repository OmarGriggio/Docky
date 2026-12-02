import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { TableModule } from 'primeng/table';
import { Button } from 'primeng/button';
import { TagModule } from 'primeng/tag';
import { Dialog } from 'primeng/dialog';
import { InputText } from 'primeng/inputtext';
import { CompanyService } from '../../profile/company.service';
import { AuthService } from '../../auth/auth.service';
import { Company } from '../../../shared/models/company';
import { BreakpointService } from '../../../shared/services/breakpoint.service';
import { NotificationService } from '../../../shared/services/notification.service';

// PLATFORM_ADMIN only (see app.routes.ts's own roleGuard on this route) -
// picking a company here is the "impersonation" entry point: it swaps the
// active token for one scoped to that company (see AuthService's own
// impersonateCompany), then every other page in the app behaves exactly as
// it would for that company's own ADMIN.
@Component({
  selector: 'app-company-list',
  standalone: true,
  imports: [TableModule, Button, TagModule, Dialog, InputText, FormsModule],
  templateUrl: './company-list.html'
})
export class CompanyListComponent implements OnInit {

  private notifications = inject(NotificationService);
  private companyService = inject(CompanyService);
  isMobile = inject(BreakpointService).isMobile;
  private authService = inject(AuthService);
  private router = inject(Router);

  companies = signal<Company[]>([]);

  // The public demo company - never deleted (refused server-side too).
  readonly DEMO_COMPANY_ID = 2;

  // "Supprimer": the company being deleted, and its name typed back to
  // confirm - the deletion can't be undone.
  deleting = signal<Company | null>(null);
  typedName = signal('');
  deleteBusy = signal(false);
  canConfirmDelete = computed(() => {
    const typed = this.typedName().trim();
    return typed !== '' && typed === (this.deleting()?.name ?? '').trim();
  });

  ngOnInit(): void {
    this.companyService.getCompanies().subscribe({
      next: data => this.companies.set(data),
      error: err => this.notifications.error('company-list', err)
    });
  }

  // Its subscription as the list shows it.
  subscriptionLabel(company: Company): string {
    if (company.subscription_status !== 'TRIAL') {
      return 'Abonnée';
    }
    return company.trial_expired ? 'Essai terminé' : `Essai - ${company.trial_days_left} j`;
  }

  subscriptionSeverity(company: Company): 'success' | 'info' | 'warn' {
    return company.subscription_status !== 'TRIAL' ? 'success' : company.trial_expired ? 'warn' : 'info';
  }

  // Paid by hand (until payments are online): the company becomes a paying
  // one, writable again.
  activate(company: Company): void {
    this.companyService.setSubscription(company.id, { status: 'ACTIVE' }).subscribe({
      next: updated => this.replace(updated),
      error: err => this.notifications.error('company-list', err)
    });
  }

  // 30 more days of trial from today (or from its end, if it's still running).
  extendTrial(company: Company): void {
    const from = company.trial_ends_at && !company.trial_expired ? new Date(company.trial_ends_at) : new Date();
    const end = new Date(from.getTime() + 30 * 24 * 60 * 60 * 1000);
    this.companyService.setSubscription(company.id, { status: 'TRIAL', trial_ends_at: end.toISOString() }).subscribe({
      next: updated => this.replace(updated),
      error: err => this.notifications.error('company-list', err)
    });
  }

  private replace(updated: Company): void {
    this.companies.update(companies => companies.map(company => company.id === updated.id ? updated : company));
  }

  askDelete(company: Company): void {
    this.typedName.set('');
    this.deleting.set(company);
  }

  cancelDelete(): void {
    this.deleting.set(null);
  }

  confirmDelete(): void {
    const company = this.deleting();
    if (!company || !this.canConfirmDelete()) {
      return;
    }
    this.deleteBusy.set(true);
    this.companyService.deleteCompany(company.id).subscribe({
      next: () => {
        this.deleteBusy.set(false);
        this.deleting.set(null);
        this.companies.update(companies => companies.filter(other => other.id !== company.id));
        this.notifications.success('notifications.companyDeleted', { name: company.name });
      },
      error: err => {
        this.deleteBusy.set(false);
        this.notifications.error('company-list', err);
      }
    });
  }

  impersonate(company: Company): void {
    this.authService.impersonateCompany(company.id).subscribe({
      // The dashboard, Paramètres closed - its pages belong to the platform view.
      next: () => this.router.navigate(['/', { outlets: { primary: ['dashboard'], modal: null } }]),
      error: err => this.notifications.error('company-list', err)
    });
  }

}
