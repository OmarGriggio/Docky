import { inject, Injectable } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { MessageService } from 'primeng/api';
import { TranslocoService } from '@jsverse/transloco';
import { httpErrorKey, isSessionExpired } from '../utils/api-error';

// Every message the app pops up (the <p-toast> in app.html): an operation
// that failed, an edit that was undone, something done in the background.
// Nothing should fail silently any more - a request whose error isn't shown
// right there in a form goes through error().
@Injectable({ providedIn: 'root' })
export class NotificationService {

  private messages = inject(MessageService);
  private transloco = inject(TranslocoService);
  // When trialExpired() last showed its message - see there.
  private trialExpiredShownAt = 0;

  // `source` names who failed, for the console only. A 401 says nothing: the
  // auth interceptor is already sending the user back to the login page. Nor
  // does a 402: trialExpiredInterceptor has already said it.
  error(source: string, err: unknown): void {
    console.error(`${source} :`, err);
    if (isSessionExpired(err) || (err instanceof HttpErrorResponse && err.status === 402)) {
      return;
    }
    this.show('error', 'notifications.errorTitle', httpErrorKey(err), 8000);
  }

  // A change refused because the free trial is over (trialExpiredInterceptor).
  // Once for a burst - a save sending several requests gets one message.
  trialExpired(): void {
    const now = Date.now();
    if (now - this.trialExpiredShownAt > 5000) {
      this.trialExpiredShownAt = now;
      this.show('error', 'notifications.errorTitle', 'notifications.codes.TRIAL_EXPIRED', 8000);
    }
  }

  warn(key: string, params?: Record<string, unknown>): void {
    this.show('warn', 'notifications.warnTitle', key, 6000, params);
  }

  success(key: string, params?: Record<string, unknown>): void {
    this.show('success', 'notifications.successTitle', key, 3000, params);
  }

  private show(severity: 'error' | 'warn' | 'success', summaryKey: string, detailKey: string, life: number, params?: Record<string, unknown>): void {
    this.messages.add({
      severity,
      summary: this.transloco.translate(summaryKey),
      detail: this.transloco.translate(detailKey, params),
      life,
    });
  }
}
