import { Component, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { SubscriptionService } from '../services/subscription.service';

// A line above every page once the company's free trial is over: everything
// can still be read and printed, nothing created or changed until it
// subscribes. While it runs, its days left are only a discreet line under
// the email in the nav-bar. Plain markup, no PrimeNG
// (the app shell is in the initial bundle).
@Component({
  selector: 'app-subscription-banner',
  standalone: true,
  imports: [TranslocoPipe],
  template: `
    @if (state(); as subscription) {
      @if (subscription.expired) {
        <div role="status" class="flex items-start gap-3 px-4 md:px-6 py-3 bg-amber-50 border-b border-amber-200 text-amber-900 text-sm">
          <i class="pi pi-lock mt-0.5" aria-hidden="true"></i>
          <span><strong>{{ 'subscription.expiredTitle' | transloco }}</strong> {{ 'subscription.expired' | transloco }}</span>
        </div>
      }
    }
  `,
})
export class SubscriptionBanner {
  state = inject(SubscriptionService).state;
}
