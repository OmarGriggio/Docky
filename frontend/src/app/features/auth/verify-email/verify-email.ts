import { Component, inject, OnInit, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { InputText } from 'primeng/inputtext';
import { FloatLabel } from 'primeng/floatlabel';
import { Button } from 'primeng/button';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { AuthService } from '../auth.service';
import { AuthPage } from '../auth-page/auth-page';
import { httpErrorKey } from '../../../shared/utils/api-error';

// Where the e-mail confirming a new account leads (/verify-email?token=...):
// confirmed as soon as the page opens. A used or expired link (24 hours)
// says so and offers to send a new one.
@Component({
  selector: 'app-verify-email',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, InputText, FloatLabel, Button, TranslocoPipe, AuthPage],
  templateUrl: './verify-email.html',
})
export class VerifyEmail implements OnInit {

  private fb = inject(FormBuilder);
  private authService = inject(AuthService);
  private transloco = inject(TranslocoService);

  private token = inject(ActivatedRoute).snapshot.queryParamMap.get('token') ?? '';

  state = signal<'checking' | 'done' | 'invalid'>('checking');
  errorMessage = signal<string | null>(null);
  resent = signal(false);

  form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
  });

  ngOnInit(): void {
    if (!this.token) {
      this.state.set('invalid');
      return;
    }
    this.authService.verifyEmail(this.token).subscribe({
      next: () => this.state.set('done'),
      error: err => {
        console.error('verify-email :', err);
        this.state.set('invalid');
        if (!(err instanceof HttpErrorResponse && err.error?.code === 'VERIFY_LINK_INVALID')) {
          this.errorMessage.set(this.transloco.translate(httpErrorKey(err)));
        }
      },
    });
  }

  resend(): void {
    if (this.form.invalid) {
      this.form.markAllAsDirty();
      this.errorMessage.set(this.transloco.translate('common.requiredFields'));
      return;
    }
    this.errorMessage.set(null);
    this.authService.resendVerification(this.form.getRawValue().email.trim()).subscribe({
      next: () => this.resent.set(true),
      error: err => {
        console.error('verify-email :', err);
        this.errorMessage.set(this.transloco.translate(httpErrorKey(err)));
      },
    });
  }
}
