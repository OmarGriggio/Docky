import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { AuthService } from '../../../features/auth/auth.service';

// Under a PDF/QR-bill error the company's own data causes (its IBAN or
// address missing or wrong - api-error.ts's needsCompanyProfile, the page
// shows this only then): a link straight to "Mon entreprise", where it's
// filled in. Only for whoever may change it there (the company's admin, the
// platform admin) - an employee only gets the message.
@Component({
  selector: 'app-company-profile-link',
  standalone: true,
  imports: [RouterLink, TranslocoPipe],
  template: `
    @if (canEdit()) {
      <a routerLink="/profile" class="inline-flex items-center gap-1 text-sm font-medium">
        {{ 'qrBillErrors.openProfile' | transloco }}
        <i class="pi pi-arrow-right text-xs" aria-hidden="true"></i>
      </a>
    }
  `,
})
export class CompanyProfileLink {
  private auth = inject(AuthService);

  canEdit = computed(() => this.auth.isAdmin() || this.auth.isPlatformAdmin());
}
