// One e-mail sent with a document (document_emails, 048_add_document_emails.sql).
export interface DocumentEmail {
  id: number;
  recipient: string;
  subject: string;
  sent_at: Date;
  // Null once that user is deleted.
  sent_by_name: string | null;
  sent_by_email: string | null;
}

// What the dialog opens with: the texts prefilled, where it goes, the
// limit, what was already sent.
export interface DocumentEmailDraft {
  to: string | null;
  subject: string;
  message: string;
  attachmentName: string;
  // Whether sending it turns a draft into a sent document.
  marksAsSent: boolean;
  sentInWindow: number;
  dailyLimit: number;
  trial: boolean;
  history: DocumentEmail[];
}

export interface SendDocumentEmailRequest {
  to?: unknown;
  subject?: unknown;
  message?: unknown;
  copyToMe?: unknown;
}
