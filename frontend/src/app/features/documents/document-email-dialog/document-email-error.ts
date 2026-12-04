import { apiErrorCode, httpErrorKey, qrBillErrorKey } from '../../../shared/utils/api-error';

// What the backend refuses an e-mail with (documents/document-email.ts,
// document_email.service.ts) - each its own message in the dialog.
const EMAIL_ERROR_CODES = [
  'EMAIL_TRIAL_LIMIT', 'EMAIL_TRIAL_GLOBAL_LIMIT', 'EMAIL_DAILY_LIMIT', 'EMAIL_SEND_FAILED', 'EMAIL_RECIPIENT_INVALID',
  'EMAIL_CONTENT_REQUIRED', 'EMAIL_CONTENT_TOO_LONG', 'DOCUMENT_NOT_EMAILABLE',
];

/** The dialog's message for a failed send: the e-mail's own, the PDF's QR-bill one, else the usual one by status. */
export const documentEmailErrorKey = async (err: unknown): Promise<string> => {
  const code = await apiErrorCode(err);
  if (code && EMAIL_ERROR_CODES.includes(code)) {
    return `documents.email.errors.${code}`;
  }
  return qrBillErrorKey(err, httpErrorKey(err));
};
