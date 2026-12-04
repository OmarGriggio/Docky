import { DocumentStatus } from './document';

// A quote or an invoice e-mailed to its client (backend
// documents/document_email.types.ts).
export interface DocumentEmail {
  id: number;
  recipient: string;
  subject: string;
  sent_at: string;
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
}

export interface DocumentEmailSent {
  status: DocumentStatus;
  history: DocumentEmail[];
}
