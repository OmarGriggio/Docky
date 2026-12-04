import { describe, expect, it } from 'vitest';
import { HttpErrorResponse } from '@angular/common/http';
import { documentEmailErrorKey } from './document-email-error';

const error = (status: number, body: unknown) => new HttpErrorResponse({ status, error: body });

describe('documentEmailErrorKey', () => {

  it('gives an e-mail refusal its own message', async () => {
    expect(await documentEmailErrorKey(error(429, { code: 'EMAIL_TRIAL_LIMIT' }))).toBe('documents.email.errors.EMAIL_TRIAL_LIMIT');
    expect(await documentEmailErrorKey(error(502, { code: 'EMAIL_SEND_FAILED' }))).toBe('documents.email.errors.EMAIL_SEND_FAILED');
  });

  it('gives a PDF the company profile can not make its QR-bill message', async () => {
    expect(await documentEmailErrorKey(error(422, { code: 'COMPANY_IBAN_MISSING' }))).toBe('qrBillErrors.COMPANY_IBAN_MISSING');
  });

  it('falls back on the usual message by status', async () => {
    expect(await documentEmailErrorKey(error(403, { message: 'Forbidden' }))).toBe('notifications.errors.forbidden');
    expect(await documentEmailErrorKey(error(500, null))).toBe('notifications.errors.generic');
  });

});
