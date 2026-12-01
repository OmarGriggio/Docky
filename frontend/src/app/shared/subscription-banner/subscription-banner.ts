import { Component, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { SubscriptionService } from '../services/subscription.service';

// A line above every page while the company is on its free trial - its days
// left - and once it's over: everything can still be read and printed,
// nothing created or changed until it subscribes. Plain markup, no PrimeNG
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
      } @else if (subscription.trial) {
        <div role="status" class="flex items-center gap-2 px-4 md:px-6 py-2 bg-emerald-50 border-b border-emerald-100 text-emerald-900 text-sm">
          <i class="pi pi-clock" aria-hidden="true"></i>
          <span>{{ (subscription.daysLeft === 1 ? 'subscription.lastDay' : 'subscription.daysLeft') | transloco: { days: subscription.daysLeft } }}</span>
        </div>
      }
    }
  `,
})
export class SubscriptionBanner {
  state = inject(SubscriptionService).state;
}
