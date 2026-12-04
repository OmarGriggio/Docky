import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Document, DocumentType, DocumentStatus, DocumentContentSection, DocumentRecipient } from '../../shared/models/document';
import { environment } from '../../../environments/environment';
import { DocumentDeductions } from '../../shared/models/billing';
import { DocumentEmail, DocumentEmailDraft, DocumentEmailSent, SendDocumentEmail } from '../../shared/models/document-email';

const API_BASE = environment.apiUrl;

@Injectable({
  providedIn: 'root'
})
export class DocumentService {

  private http = inject(HttpClient);

  getDocuments(type?: DocumentType, includeArchived = false, clientId?: number) {
    return this.http.get<Document[]>(`${API_BASE}/document`, {
      params: {
        ...(type ? { type } : {}),
        ...(includeArchived ? { includeArchived: 'true' } : {}),
        ...(clientId ? { client_id: clientId } : {})
      }
    });
  }

  // A chantier's final invoice: the deposits it deducts, and its balance.
  getDeductions(id: number) {
    return this.http.get<DocumentDeductions>(`${API_BASE}/document/${id}/deductions`);
  }

  getDocument(id: number) {
    return this.http.get<Document>(`${API_BASE}/document/${id}`);
  }

  createDocument(document: Omit<Document, 'id' | 'company_id' | 'is_active' | 'amount_excl_vat' | 'amount_incl_vat' | 'number' | 'paid_date'>) {
    return this.http.post<Document>(`${API_BASE}/document`, document);
  }

  // type/number/status/parent_document_id aren't editable this way - each
  // has its own dedicated flow (see document.types.ts's UpdateDocumentData
  // on the backend). address_id/reference_client ARE included even though
  // document-form.ts has no UI for them yet - the backend requires them on
  // every PUT body, so they always have to be sent explicitly (preserving
  // whatever was loaded) rather than omitted.
  updateDocument(id: number, document: Pick<Document, 'client_id' | 'address_id' | 'reference_client' | 'date' | 'discount' | 'vat_rate' | 'introduction' | 'conclusion' | 'payment_terms' | 'due_date' | 'service_date_start' | 'service_date_end' | 'template_id'> & DocumentRecipient) {
    return this.http.put<Document>(`${API_BASE}/document/${id}`, document);
  }

  // Replaces every section and line at once, in one transaction server-side
  // (see document.service.ts's replaceDocumentContentServ) - all of it is
  // saved or none of it, unlike one request per line.
  replaceContent(id: number, sections: DocumentContentSection[]) {
    return this.http.put<Document>(`${API_BASE}/document/${id}/content`, { sections });
  }

  archiveDocument(id: number) {
    return this.http.patch<Document>(`${API_BASE}/document/${id}/archive`, {});
  }

  unarchiveDocument(id: number) {
    return this.http.patch<Document>(`${API_BASE}/document/${id}/unarchive`, {});
  }

  // Turns an accepted quote into a chantier - see document.service.ts on
  // the backend (acceptQuoteServ) for what this actually does server-side.
  // Answers the accepted quote with the new chantier's id.
  acceptQuote(id: number) {
    return this.http.post<Document & { project_id: number }>(`${API_BASE}/document/${id}/accept`, {});
  }

  // Any status change but accepting a quote (acceptQuote above) - the
  // documents list's Statut cell and the document form's status bar.
  // What's allowed is the backend's SETTABLE_STATUSES (document.service.ts's
  // updateDocumentStatusServ), mirrored by shared/utils/document-status.ts.
  // An invoice marked PAID takes its payment date ("YYYY-MM-DD") with it.
  updateStatus(id: number, status: DocumentStatus, paidDate?: string) {
    return this.http.patch<Document>(`${API_BASE}/document/${id}/status`, paidDate ? { status, paid_date: paidDate } : { status });
  }

  // A paid invoice's payment date, corrected afterwards.
  updatePaidDate(id: number, paidDate: string) {
    return this.http.patch<Document>(`${API_BASE}/document/${id}/paid-date`, { paid_date: paidDate });
  }

  // "Envoyer par e-mail" (DocumentEmailDialog) - the company's admin only;
  // a reminder level: that reminder of the invoice, not the invoice itself.
  getEmailDraft(id: number, reminderLevel: number | null = null) {
    return this.http.get<DocumentEmailDraft>(`${API_BASE}/document/${id}/email`, {
      params: reminderLevel ? { reminderLevel } : {}
    });
  }

  // What the document was e-mailed as so far, the latest first.
  getEmails(id: number) {
    return this.http.get<DocumentEmail[]>(`${API_BASE}/document/${id}/emails`);
  }

  sendEmail(id: number, email: SendDocumentEmail) {
    return this.http.post<DocumentEmailSent>(`${API_BASE}/document/${id}/email`, email);
  }

  getInvoicePdf(id: number) {
    return this.http.get(`${API_BASE}/pdf/invoice/${id}`, { responseType: 'blob' });
  }

  getQuotePdf(id: number) {
    return this.http.get(`${API_BASE}/pdf/quote/${id}`, { responseType: 'blob' });
  }

  // A standalone Swiss QR-bill payment slip (no document behind it), as an
  // SVG at its official 210 × 105 mm size - see the backend's
  // pdf/qr-bill-slip.ts.
  getQrBillSlip(payer: { name: string; attention: string; street: string; postalCodeCity: string; country: string | null; amount: number | null; language: string }) {
    return this.http.post(`${API_BASE}/pdf/qr-bill-slip`, payer, { responseType: 'text' });
  }

}
