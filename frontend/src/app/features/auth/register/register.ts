import { Component, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { InputText } from 'primeng/inputtext';
import { FloatLabel } from 'primeng/floatlabel';
import { Button } from 'primeng/button';
import { Checkbox } from 'primeng/checkbox';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { AuthService } from '../auth.service';
import { AuthPage } from '../auth-page/auth-page';
import { httpErrorKey } from '../../../shared/utils/api-error';

// A company signing up on its own (a 30-day free trial): its admin's account
// confirms its e-mail before it can log in - the page ends on "check your
// inbox", with the e-mail to send again.
@Component({
  selector: 'app-register',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, InputText, FloatLabel, Button, Checkbox, TranslocoPipe, AuthPage],
  templateUrl: './register.html',
  styleUrl: './register.css',
})
export class Register {

  private fb = inject(FormBuilder);
  private authService = inject(AuthService);
  private transloco = inject(TranslocoService);

  form = this.fb.nonNullable.group({
    companyName: ['', Validators.required],
    firstname: ['', Validators.required],
    lastname: ['', Validators.required],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(8)]],
    // The terms and the privacy policy - required (the backend records the
    // version accepted).
    acceptTerms: [false, Validators.requiredTrue],
  });

  errorMessage = signal<string | null>(null);
  loading = signal(false);
  // The e-mail the confirmation was sent to, once the account is created -
  // it can't log in before following its link.
  sentTo = signal<string | null>(null);
  // "Renvoyer l'e-mail" done.
  resent = signal(false);

  submit(): void {
    if (this.form.invalid) {
      // PrimeNG outlines an invalid field in red once it's dirty.
      this.form.markAllAsDirty();
      const { acceptTerms, password } = this.form.controls;
      const onlyTerms = Object.values(this.form.controls).every(control => control === acceptTerms || control.valid);
      this.errorMessage.set(this.transloco.translate(
        password.hasError('minlength') ? 'auth.reset.tooShort' : onlyTerms ? 'auth.register.terms.required' : 'common.requiredFields'));
      return;
    }

    this.errorMessage.set(null);
    this.loading.set(true);

    this.authService.register(this.form.getRawValue()).subscribe({
      next: () => {
        this.loading.set(false);
        this.sentTo.set(this.form.getRawValue().email);
      },
      error: err => {
        console.error('register : ', err);
        this.loading.set(false);
        // 409: the e-mail has an account already - anything else said by its status.
        const conflict = err instanceof HttpErrorResponse && err.status === 409;
        this.errorMessage.set(this.transloco.translate(conflict ? 'auth.register.error' : httpErrorKey(err)));
      }
    });
  }

  resend(): void {
    const email = this.sentTo();
    if (!email) {
      return;
    }
    this.authService.resendVerification(email).subscribe({
      next: () => this.resent.set(true),
      error: err => {
        console.error('register : ', err);
        this.errorMessage.set(this.transloco.translate(httpErrorKey(err)));
      },
    });
  }

}
