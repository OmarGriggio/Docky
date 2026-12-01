import { Component, inject, OnInit, signal } from '@angular/core';
import { Router } from '@angular/router';
import { TableModule } from 'primeng/table';
import { Button } from 'primeng/button';
import { TagModule } from 'primeng/tag';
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
  imports: [TableModule, Button, TagModule],
  templateUrl: './company-list.html'
})
export class CompanyListComponent implements OnInit {

  private notifications = inject(NotificationService);
  private companyService = inject(CompanyService);
  isMobile = inject(BreakpointService).isMobile;
  private authService = inject(AuthService);
  private router = inject(Router);

  companies = signal<Company[]>([]);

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

  impersonate(company: Company): void {
    this.authService.impersonateCompany(company.id).subscribe({
      // The dashboard, Paramètres closed - its pages belong to the platform view.
      next: () => this.router.navigate(['/', { outlets: { primary: ['dashboard'], modal: null } }]),
      error: err => this.notifications.error('company-list', err)
    });
  }

}
