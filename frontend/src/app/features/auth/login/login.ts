import { Component, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { InputText } from 'primeng/inputtext';
import { FloatLabel } from 'primeng/floatlabel';
import { Button } from 'primeng/button';
import { Card } from 'primeng/card';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { AuthService } from '../auth.service';
import { AuthPage } from '../auth-page/auth-page';
import { LoginPayload } from '../../../shared/models/auth';
import { httpErrorKey } from '../../../shared/utils/api-error';

// The demo company's own admin - public on purpose (README's Live demo), so a
// visitor can look around with one click instead of copying credentials.
const DEMO_LOGIN: LoginPayload = { email: 'admin@demo.docky.ch', password: 'Demo2026!' };

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, InputText, FloatLabel, Button, TranslocoPipe, AuthPage],
  templateUrl: './login.html',
  styleUrl: './login.css',
})
export class Login {

  private fb = inject(FormBuilder);
  private authService = inject(AuthService);
  private router = inject(Router);
  private transloco = inject(TranslocoService);

  form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required],
  });

  errorMessage = signal<string | null>(null);
  loading = signal(false);
  // A self-registered account whose e-mail isn't confirmed yet (the backend's
  // 403 EMAIL_NOT_VERIFIED): offers to send the confirmation again.
  unverifiedEmail = signal<string | null>(null);
  resent = signal(false);

  submit(): void {
    if (this.form.invalid) {
      // PrimeNG outlines an invalid field in red once it's dirty.
      this.form.markAllAsDirty();
      return;
    }
    this.logIn(this.form.getRawValue());
  }

  tryDemo(): void {
    this.logIn(DEMO_LOGIN);
  }

  private logIn(payload: LoginPayload): void {
    this.errorMessage.set(null);
    this.unverifiedEmail.set(null);
    this.resent.set(false);
    this.loading.set(true);

    this.authService.login(payload).subscribe({
      next: () => {
        this.router.navigate(['/']);
      },
      error: err => {
        console.error('login : ' + err);
        this.loading.set(false);
        if (err instanceof HttpErrorResponse && err.error?.code === 'EMAIL_NOT_VERIFIED') {
          this.unverifiedEmail.set(payload.email);
          this.errorMessage.set(this.transloco.translate('auth.verify.notVerified'));
          return;
        }
        this.errorMessage.set(this.transloco.translate('auth.login.error'));
      }
    });
  }

  resendVerification(): void {
    const email = this.unverifiedEmail();
    if (!email) {
      return;
    }
    this.authService.resendVerification(email).subscribe({
      next: () => this.resent.set(true),
      error: err => {
        console.error('login : ' + err);
        this.errorMessage.set(this.transloco.translate(httpErrorKey(err)));
      },
    });
  }

}
