import { DocumentLineType } from './document-line';
import { TemplateStyle } from './template';
import { DepositDeduction } from './billing';

// PROJECT is a chantier itself - see shared/models/project.ts. Its own
// document_sections/document_lines are that chantier's resource ledger.
export type DocumentType = 'QUOTE' | 'INVOICE' | 'PROJECT';

export type DocumentStatus = 'DRAFT' | 'SENT' | 'ACCEPTED' | 'REJECTED' | 'PAID' | 'CANCELLED';

export interface Document {
  id: number;
  client_id: number;
  // Which of the client's own addresses this document is addressed to -
  // null falls back to the client's primary address.
  address_id: number | null;
  // The client's own reference/PO number, if they gave one - free text.
  reference_client: string | null;
  // What this document was derived from, if anything: a PROJECT's own quote
  // (see document.service.ts's acceptQuoteServ on the backend), or an
  // INVOICE's own project (the chantier it bills) - null for a QUOTE, or a
  // project created by hand.
  parent_document_id: number | null;
  company_id: number;
  type: DocumentType;
  number: string;
  date: string;
  amount_excl_vat: number;
  amount_incl_vat: number;
  discount: number;
  vat_rate: number;
  // Null for a PROJECT document - its lifecycle lives on projects.status
  // instead (IN_PROGRESS/COMPLETED), not this QUOTE/INVOICE-shaped enum.
  status: DocumentStatus | null;
  introduction: string | null;
  conclusion: string | null;
  payment_terms: string | null;
  due_date: string | null;
  // The date or period of the service an invoice bills (art. 26 LTVA, printed
  // on its PDF): a single date in the start, a period with the end too.
  // Always null for a quote.
  service_date_start: string | null;
  service_date_end: string | null;
  // The day an invoice was paid - set when it's marked PAID, null otherwise
  // (and for an invoice paid before it existed).
  paid_date: string | null;
  is_active: boolean;
  // The recipient typed by hand on a document made out to the "Non défini"
  // client (null otherwise) - what its PDF prints instead of a client's
  // own name and address. Country: Switzerland.
  recipient_name: string | null;
  recipient_complement: string | null;
  recipient_street: string | null;
  recipient_postal_code: string | null;
  recipient_city: string | null;
  // The client's name and address this document was sent to - frozen once it
  // left DRAFT (backend billed-address.ts), what its PDF prints from then on.
  // Null for a draft.
  billed_address?: BilledAddress | null;
  // STANDARD, or DEPOSIT for a chantier's deposit invoice (backend deposit.ts).
  invoice_kind?: 'STANDARD' | 'DEPOSIT';
  // The highest payment reminder sent (lists only) - null without one.
  reminder_level?: 1 | 2 | 3 | null;
  // A chantier's final invoice, once sent: the deposits it deducts.
  deposit_deductions?: DepositDeduction[] | null;
  // The template it's printed with (Paramètres > Modèles) - the company's
  // default for a new one when left out. Null for a chantier's ledger.
  template_id?: number | null;
  // Its look frozen once it's sent - null while it follows its template.
  template_style?: TemplateStyle | null;
}

export interface BilledAddress {
  name: string;
  street: string;
  postal_code: string;
  city: string;
  country: string | null;
  location: string | null;
}

export type DocumentRecipient = Pick<
  Document,
  'recipient_name' | 'recipient_complement' | 'recipient_street' | 'recipient_postal_code' | 'recipient_city'
>;

// A document's whole content, saved in one request (PUT /document/:id/content,
// see DocumentService.replaceContent) - sections in order, each with its own
// lines in order; positions come from that order.
export interface DocumentContentLine {
  // The stored line's id, for a line that was already there - the backend
  // keeps its price when an employee who can't see prices saves.
  id?: number;
  type: DocumentLineType;
  label: string;
  quantity: number;
  unit: string | null;
  // null from an employee who can't see prices - the backend prices it.
  unit_price: number | null;
  discount: number;
  resource_id: number | null;
}

export interface DocumentContentSection {
  title: string;
  description: string | null;
  date_start: string | null;
  date_end: string | null;
  note: string | null;
  lines: DocumentContentLine[];
}
