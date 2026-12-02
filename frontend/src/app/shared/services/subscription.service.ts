import { effect, inject, Injectable, signal, untracked } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { AuthService } from '../../features/auth/auth.service';
import { Company } from '../models/company';
import { environment } from '../../../environments/environment';

const API_BASE = environment.apiUrl;

// Where the logged-in company's subscription stands - a free trial running
// (its days left), one that's over (read-only: the backend refuses every
// change with a 402 TRIAL_EXPIRED), or a paying company. By the server's
// clock (GET /company/:id's trial_expired/trial_days_left). Loaded when
// someone logs in or switches company, again when a change was refused
// (trialExpiredInterceptor) - a trial can end mid-session.
export interface SubscriptionState {
  trial: boolean;
  expired: boolean;
  daysLeft: number | null;
}

@Injectable({ providedIn: 'root' })
export class SubscriptionService {

  private http = inject(HttpClient);
  private auth = inject(AuthService);

  // Null while unknown or logged out.
  readonly state = signal<SubscriptionState | null>(null);

  constructor() {
    effect(() => {
      const companyId = this.auth.currentUser()?.company_id ?? null;
      untracked(() => companyId === null ? this.state.set(null) : this.load(companyId));
    });
  }

  refresh(): void {
    const companyId = this.auth.currentUser()?.company_id;
    if (companyId !== undefined) {
      this.load(companyId);
    }
  }

  private load(companyId: number): void {
    this.http.get<Company>(`${API_BASE}/company/${companyId}`).subscribe({
      next: company => this.state.set({
        trial: company.subscription_status === 'TRIAL',
        expired: company.trial_expired === true,
        daysLeft: company.trial_days_left ?? null,
      }),
      // Only an indication - the backend holds the rule either way.
      error: () => this.state.set(null),
    });
  }
}
