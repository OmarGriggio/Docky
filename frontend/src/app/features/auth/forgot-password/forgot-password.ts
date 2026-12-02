import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { InputText } from 'primeng/inputtext';
import { FloatLabel } from 'primeng/floatlabel';
import { Button } from 'primeng/button';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { AuthService } from '../auth.service';
import { AuthPage } from '../auth-page/auth-page';
import { httpErrorKey } from '../../../shared/utils/api-error';

// "Mot de passe oublié" (from the login page): asks for the e-mail, the
// backend sends a one-time link to it. The same message whether the e-mail
// has an account or not - the backend can't be used to find out who does.
@Component({
  selector: 'app-forgot-password',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, InputText, FloatLabel, Button, TranslocoPipe, AuthPage],
  templateUrl: './forgot-password.html',
})
export class ForgotPassword {

  private fb = inject(FormBuilder);
  private authService = inject(AuthService);
  private transloco = inject(TranslocoService);

  form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
  });

  errorMessage = signal<string | null>(null);
  loading = signal(false);
  // The e-mail it was sent to, once done.
  sentTo = signal<string | null>(null);

  submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsDirty();
      this.errorMessage.set(this.transloco.translate('common.requiredFields'));
      return;
    }
    const email = this.form.getRawValue().email.trim();
    this.errorMessage.set(null);
    this.loading.set(true);
    this.authService.requestPasswordReset(email).subscribe({
      next: () => {
        this.loading.set(false);
        this.sentTo.set(email);
      },
      error: err => {
        console.error('forgot-password :', err);
        this.loading.set(false);
        this.errorMessage.set(this.transloco.translate(httpErrorKey(err)));
      },
    });
  }
}
