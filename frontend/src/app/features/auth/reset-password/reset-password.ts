import { Component, inject, signal } from '@angular/core';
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

// Where the "Mot de passe oublié" e-mail's link leads (/reset-password?token=...):
// a new password, typed twice. The link works once, for an hour - a used or
// expired one says so and offers a new one.
@Component({
  selector: 'app-reset-password',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, InputText, FloatLabel, Button, TranslocoPipe, AuthPage],
  templateUrl: './reset-password.html',
})
export class ResetPassword {

  private fb = inject(FormBuilder);
  private authService = inject(AuthService);
  private transloco = inject(TranslocoService);

  private token = inject(ActivatedRoute).snapshot.queryParamMap.get('token') ?? '';

  form = this.fb.nonNullable.group({
    password: ['', [Validators.required, Validators.minLength(8)]],
    confirm: ['', Validators.required],
  });

  errorMessage = signal<string | null>(null);
  loading = signal(false);
  done = signal(false);
  // No token, or the backend said it's used or expired: only "ask for a new one".
  linkInvalid = signal(this.token === '');

  submit(): void {
    const { password, confirm } = this.form.getRawValue();
    if (this.form.invalid) {
      this.form.markAllAsDirty();
      this.errorMessage.set(this.transloco.translate(
        this.form.controls.password.hasError('minlength') ? 'auth.reset.tooShort' : 'common.requiredFields'));
      return;
    }
    if (password !== confirm) {
      this.form.controls.confirm.markAsDirty();
      this.form.controls.confirm.setErrors({ mismatch: true });
      this.errorMessage.set(this.transloco.translate('auth.reset.mismatch'));
      return;
    }
    this.errorMessage.set(null);
    this.loading.set(true);
    this.authService.resetPassword(this.token, password).subscribe({
      next: () => {
        this.loading.set(false);
        this.done.set(true);
      },
      error: err => {
        console.error('reset-password :', err);
        this.loading.set(false);
        if (err instanceof HttpErrorResponse && err.error?.code === 'RESET_LINK_INVALID') {
          this.linkInvalid.set(true);
          return;
        }
        this.errorMessage.set(this.transloco.translate(httpErrorKey(err)));
      },
    });
  }
}
