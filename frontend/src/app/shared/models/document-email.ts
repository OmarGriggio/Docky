import { DocumentStatus } from './document';

// A quote or an invoice e-mailed to its client (backend
// documents/document_email.types.ts).
export interface DocumentEmail {
  id: number;
  recipient: string;
  subject: string;
  sent_at: string;
  // A payment reminder e-mailed (its level) - null: the quote or invoice itself.
  reminder_level: 1 | 2 | 3 | null;
  sent_by_name: string | null;
  sent_by_email: string | null;
}

// What "Envoyer par e-mail" opens with.
export interface DocumentEmailDraft {
  to: string | null;
  subject: string;
  message: string;
  attachmentName: string;
  marksAsSent: boolean;
  // An invoice can't be changed once sent; a quote sent stays editable.
  locksDocument: boolean;
  sentInWindow: number;
  dailyLimit: number;
  trial: boolean;
  history: DocumentEmail[];
}

export interface SendDocumentEmail {
  to: string;
  subject: string;
  message: string;
  copyToMe: boolean;
  // One of the invoice's reminders instead of the invoice itself.
  reminderLevel: number | null;
}

export interface DocumentEmailSent {
  status: DocumentStatus;
  history: DocumentEmail[];
}
