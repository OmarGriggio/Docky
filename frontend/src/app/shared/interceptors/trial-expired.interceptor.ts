import { inject, Injector } from '@angular/core';
import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { catchError, throwError } from 'rxjs';
import { NotificationService } from '../services/notification.service';
import { SubscriptionService } from '../services/subscription.service';

// A change refused because the company's free trial is over (402
// TRIAL_EXPIRED - it can end mid-session): said here, whatever page sent it -
// several forms show their own inline error instead of going through
// NotificationService.error, which would otherwise never say why. The
// banner is refreshed too. The error still reaches the caller.
export const trialExpiredInterceptor: HttpInterceptorFn = (req, next) => {
  // Lazily - both services depend on HttpClient, which runs this interceptor.
  const injector = inject(Injector);
  return next(req).pipe(
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse && error.status === 402) {
        injector.get(SubscriptionService).refresh();
        injector.get(NotificationService).trialExpired();
      }
      return throwError(() => error);
    }),
  );
};
