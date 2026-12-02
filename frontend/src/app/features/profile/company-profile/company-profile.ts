import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { InputText } from 'primeng/inputtext';
import { InputNumber } from 'primeng/inputnumber';
import { FloatLabel } from 'primeng/floatlabel';
import { Button } from 'primeng/button';
import { Card } from 'primeng/card';
import { SelectButton } from 'primeng/selectbutton';
import { FileUpload, FileUploadHandlerEvent } from 'primeng/fileupload';
import { CompanyService } from '../company.service';
import { TranslocoPipe, TranslocoService, translateSignal } from '@jsverse/transloco';
import { HttpErrorResponse } from '@angular/common/http';
import { AuthService } from '../../auth/auth.service';
import { PostalCodeCity } from '../../../shared/components/postal-code-city/postal-code-city';
import { splitPostalCodeCity } from '../../../shared/utils/postal-code-search';
import { InvoicingReadinessBanner } from '../../../shared/components/invoicing-readiness-banner/invoicing-readiness-banner';
import { Company } from '../../../shared/models/company';
import { ConfirmDialogComponent } from '../../../shared/components/confirm-dialog/confirm-dialog';
import { settingsLink } from '../../settings/settings-link';
import { NotificationService } from '../../../shared/services/notification.service';
import { formatIban, swissIbanValidator } from '../../../shared/utils/iban';

// "Mon entreprise": the company's own details - what every document and
// QR-bill prints (name, contact, logo, address, VAT, bank and payment
// reference), in sections, the save button pinned to the bottom right.
@Component({
  selector: 'app-company-profile',
  standalone: true,
  imports: [ReactiveFormsModule, InputText, InputNumber, FloatLabel, Button, Card, SelectButton, FileUpload, PostalCodeCity, InvoicingReadinessBanner, ConfirmDialogComponent, RouterLink, TranslocoPipe],
  templateUrl: './company-profile.html',
  styleUrl: './company-profile.css',
})
export class CompanyProfile implements OnInit {
  readonly settingsLink = settingsLink;

  private fb = inject(FormBuilder);
  private companyService = inject(CompanyService);
  private authService = inject(AuthService);
  private transloco = inject(TranslocoService);
  private notifications = inject(NotificationService);

  form = this.fb.nonNullable.group({
    name: ['', Validators.required],
    email: [''],
    phone: [''],
    // Checked as it's typed (shared/utils/iban.ts) - the same rule the
    // backend applies on save and the QR-bill needs.
    iban: ['', swissIbanValidator],
    street: [''],
    // "1950 Sion" - one field, stored as the company's NPA and town (joined
    // on load, split on save). Optional, like the rest of the address.
    postalCodeCity: [''],
    country: [''],
    vat_rate: [8.1, Validators.required],
    vat_number: [''],
    // The columns' own lengths, same as the backend checks (company.service.ts's
    // normalizeCompanyData).
    website: ['', Validators.maxLength(255)],
    bank_name: ['', Validators.maxLength(100)],
    bank_account: ['', Validators.maxLength(50)],
    // The QR-bill's reference (see the backend's payment-reference.ts): a
    // QR reference with a QR-IBAN, otherwise a creditor reference or none.
    qr_iban: ['', swissIbanValidator],
    payment_reference_type: ['SCOR' as 'SCOR' | 'NONE'],
  });

  private referenceCreditorLabel = translateSignal('profile.paymentReference.creditor');
  private referenceNoneLabel = translateSignal('profile.paymentReference.none');
  referenceOptions = computed(() => [
    { label: this.referenceCreditorLabel(), value: 'SCOR' },
    { label: this.referenceNoneLabel(), value: 'NONE' },
  ]);

  // With a QR-IBAN, the reference is always a QR reference - the choice
  // below only applies without one.
  private qrIbanValue = toSignal(this.form.controls.qr_iban.valueChanges, { initialValue: '' });
  hasQrIban = computed(() => !!this.qrIbanValue()?.trim());

  loading = signal(true);
  saving = signal(false);

  logoPath = signal<string | null>(null);
  logoUrl = computed(() => this.companyService.getFileUrl(this.logoPath()));
  logoErrorMessage = signal<string | null>(null);

  private companyId: number | null = null;
  // The profile as saved - what the "complete your profile" banner reads.
  savedCompany = signal<Company | null>(null);

  // A PLATFORM_ADMIN can manage a company's profile too, same as that
  // company's own ADMIN - see zz_docs/Decisions.md's "Cross-company access"
  // entry (this page is reached by impersonating a company first, same flow
  // an ADMIN would use for their own).
  canManageCompany = computed(() => this.authService.isAdmin() || this.authService.isPlatformAdmin());

  ngOnInit(): void {
    this.loadCompany();
  }

  private loadCompany(): void {
    this.loading.set(true);

    // Straight from the token - company_id is already right there
    // (currentUser().company_id is the impersonated one while a
    // PLATFORM_ADMIN is acting as this company, their own otherwise), no
    // need to fetch the company's user list just to find "self" in it
    // (GET /user is PLATFORM_ADMIN only now anyway - see user.routes.ts).
    this.companyId = this.authService.currentUser()?.company_id ?? null;

    if (this.companyId === null) {
      this.notifications.warn('profile.companyNotFound');
      this.loading.set(false);
      return;
    }

    this.companyService.getCompany(this.companyId).subscribe({
      next: company => {
        this.savedCompany.set(company);
        this.form.patchValue({
          name: company.name ?? '',
          email: company.email ?? '',
          phone: company.phone ?? '',
          iban: formatIban(company.iban),
          street: company.street ?? '',
          postalCodeCity: `${company.postal_code ?? ''} ${company.city ?? ''}`.trim(),
          country: company.country ?? '',
          vat_rate: company.vat_rate,
          vat_number: company.vat_number ?? '',
          website: company.website ?? '',
          bank_name: company.bank_name ?? '',
          bank_account: company.bank_account ?? '',
          qr_iban: formatIban(company.qr_iban),
          payment_reference_type: company.payment_reference_type ?? 'SCOR',
        });
        this.logoPath.set(company.logo);
        this.loading.set(false);

        if (!this.canManageCompany()) {
          this.form.disable();
        }
      },
      error: err => {
        console.error('profile : ' + err);
        this.notifications.warn('profile.loadError');
        this.loading.set(false);
      }
    });
  }

  submit(): void {
    if (this.form.invalid || this.companyId === null) {
      // PrimeNG outlines an invalid field in red once it's dirty; an IBAN's
      // own message shows under it once touched.
      this.form.markAllAsDirty();
      this.form.markAllAsTouched();
      const ibanWrong = this.form.controls.iban.invalid || this.form.controls.qr_iban.invalid;
      this.notifications.warn(ibanWrong ? 'profile.ibanInvalid.toast' : 'common.requiredFields');
      return;
    }

    this.saving.set(true);

    const { postalCodeCity, ...value } = this.form.getRawValue();
    const { postalCode, city } = splitPostalCodeCity(postalCodeCity);
    this.companyService.updateCompany(this.companyId, {
      ...value,
      postal_code: postalCode,
      city,
      logo: this.logoPath(),
    }).subscribe({
      next: company => {
        this.saving.set(false);
        this.savedCompany.set(company);
        this.form.markAsPristine();
        this.notifications.success('profile.updated');
      },
      error: (err: HttpErrorResponse) => {
        console.error('profile : ' + err);
        this.saving.set(false);
        // An IBAN the backend refuses says why - the generic message wouldn't.
        const key = err.error?.code === 'QR_IBAN_INVALID' ? 'profile.paymentReference.qrIbanInvalid'
          : err.error?.code === 'IBAN_IS_QR_IBAN' ? 'profile.paymentReference.ibanIsQrIban'
          : err.error?.code === 'IBAN_INVALID' ? 'profile.ibanInvalid.toast'
          : 'profile.updateError';
        this.notifications.warn(key);
      }
    });
  }

  // An IBAN field left: put back in groups of four ("CH93 0076 2011 ..."),
  // whatever spacing it was typed with.
  formatIbanField(field: 'iban' | 'qr_iban'): void {
    const control = this.form.controls[field];
    const formatted = formatIban(control.value);
    if (formatted !== control.value) {
      control.setValue(formatted);
    }
  }

  // The message under an IBAN field, once there's something wrong to say:
  // when it's been left, or typed to its full length (21 characters).
  ibanError(field: 'iban' | 'qr_iban'): string | null {
    const control = this.form.controls[field];
    const typedInFull = (control.value ?? '').replace(/ /g, '').length >= 21;
    const problem = control.errors?.['iban'] as string | undefined;
    return problem && (control.touched || typedInFull) ? `profile.ibanInvalid.${problem}` : null;
  }

  // p-fileupload (customUpload + auto): fires as soon as a file is picked or
  // dropped, already filtered by accept/maxFileSize - the actual upload goes
  // through our own endpoints, not PrimeNG's built-in XHR one.
  uploadLogo(event: FileUploadHandlerEvent, upload: FileUpload): void {
    const file = event.files[0];
    if (!file || this.companyId === null) {
      return;
    }

    this.logoErrorMessage.set(null);

    this.companyService.uploadLogo(this.companyId, file).subscribe({
      next: company => {
        this.logoPath.set(company.logo);
        upload.clear();
        this.notifications.success('profile.logoUpdated');
      },
      error: err => {
        console.error('profile : ' + err);
        upload.clear();
        this.logoErrorMessage.set(this.transloco.translate('profile.logoUpdateError'));
      }
    });
  }

  // Whether the confirm dialog removing the logo is open.
  removeConfirmVisible = signal(false);

  // The PDFs print without it from then on.
  onRemoveLogoConfirmed(): void {
    if (this.companyId === null) {
      return;
    }
    this.logoErrorMessage.set(null);
    this.companyService.removeLogo(this.companyId).subscribe({
      next: company => {
        this.logoPath.set(company.logo);
        this.notifications.success('profile.logoRemoved');
      },
      error: err => {
        console.error('profile : ' + err);
        this.logoErrorMessage.set(this.transloco.translate('profile.imageRemoveError'));
      }
    });
  }

}
