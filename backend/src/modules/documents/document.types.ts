import { FrozenTemplateStyle } from "../templates/template.types";
import { DocumentLineType } from "./document_line.types";

// PROJECT is a chantier itself - see projects/project.types.ts. Its own
// document_sections/document_lines are that chantier's resource ledger.
export type DocumentType = "QUOTE" | "INVOICE" | "PROJECT";

export type DocumentStatus = "DRAFT" | "SENT" | "ACCEPTED" | "REJECTED" | "PAID" | "CANCELLED";

// See deposit.ts: a chantier's deposit invoices, before its final (STANDARD) one.
export type InvoiceKind = "STANDARD" | "DEPOSIT";

// A deposit invoice deducted from a chantier's final invoice (see deposit.ts).
export interface DepositDeduction {
  document_id: number;
  number: string;
  // "2026-03-01" - see deposit.ts's dateOnly.
  date: string;
  amount_incl_vat: number;
}

// See billed-address.ts.
export interface BilledAddress {
  name: string;
  street: string;
  postal_code: string;
  city: string;
  country: string | null;
  // The Lieu/Bâtiment (address_id) as printed - null when none was picked.
  location: string | null;
}

export interface Document {
  id: number;

  company_id: number;
  client_id: number;
  // Which of the client's own addresses this document is addressed to -
  // null falls back to the client's primary address.
  address_id: number | null;
  // The client's own reference/PO number, if they gave one - free text,
  // printed on the document when set.
  reference_client: string | null;
  // What this document was derived from, if anything: a PROJECT's own quote
  // (see document.service.ts's acceptQuoteServ), or an INVOICE's own project
  // (the chantier it bills) - null for a QUOTE, or a project created by hand.
  parent_document_id: number | null;
  type: DocumentType;
  number: string;
  date: Date;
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
  due_date: Date | null;
  // The date or period of the service an invoice bills (art. 26 LTVA - see
  // service-period.ts): a single date in the start, a period with the end
  // too. Always null for a quote.
  service_date_start: Date | string | null;
  service_date_end: Date | string | null;
  // The day an invoice was paid (paid-date.ts): set when it goes to PAID,
  // editable while it stays PAID. Null otherwise, and for invoices paid
  // before it existed (039_add_invoice_paid_date.sql).
  paid_date: Date | string | null;
  // The early payment discount this invoice offers - copied from its
  // template when it's created (see addDocumentServ) and
  // frozen here, never re-read from the company afterwards. A percentage,
  // 0 = none; it applies from min_amount (total incl. VAT) up.
  early_payment_discount: number;
  early_payment_days: number | null;
  early_payment_min_amount: number;
  is_active: boolean;
  // The recipient typed by hand when the document is made out to the
  // "Non défini" placeholder client (see clients/client.types.ts) - printed
  // instead of a client's own name/address. Always null for a real client
  // (see document.service.ts's resolveRecipient). Country: Switzerland.
  recipient_name: string | null;
  recipient_complement: string | null;
  recipient_street: string | null;
  recipient_postal_code: string | null;
  recipient_city: string | null;
  // The client's name and address this document was sent to - frozen once it
  // leaves DRAFT (see billed-address.ts), null before that and for a typed-in
  // recipient. Never written from a request.
  billed_address: BilledAddress | null;
  // An invoice's QR-bill reference ("RF..." or 27 digits), frozen once it
  // leaves DRAFT - null for a draft and for one sent without a reference
  // (see templates/dto/swiss-qr-bill.dto.ts's paymentReferenceOf).
  payment_reference: string | null;
  // STANDARD but for a chantier's deposit invoice (017_add_invoice_kind.sql) -
  // never taken from a request, set by the flow creating the invoice.
  invoice_kind: InvoiceKind;
  // A chantier's final invoice: the deposits it deducts, frozen once it leaves
  // DRAFT (018_add_deposit_deductions.sql) - null before that, and for any
  // other document. Never written from a request.
  deposit_deductions: DepositDeduction[] | null;
  // The template it's printed with (modules/templates) - null only for a
  // chantier's PROJECT document, never printed. Checked to be the company's
  // own, active one when set from a request.
  template_id: number | null;
  // Its look frozen once it leaves DRAFT, like billed_address
  // (026_add_document_template.sql) - null while it follows its template.
  // A quote's payment terms are frozen with it (it has no text of its own).
  // Never written from a request.
  template_style: FrozenTemplateStyle | null;
}

export type DocumentRecipient = Pick<
  Document,
  "recipient_name" | "recipient_complement" | "recipient_street" | "recipient_postal_code" | "recipient_city"
>;

// What a caller sends to create a document: id/company_id are set by the
// server, number is generated in document.service.ts (see
// generateDocumentNumber), and the amounts are always derived from the
// document's lines (see recomputeDocumentTotalsServ) — never client input.
export type CreateDocumentData = Omit<
  Document,
  "id" | "company_id" | "number" | "amount_excl_vat" | "amount_incl_vat" | "invoice_kind" | "deposit_deductions" | "billed_address" | "payment_reference"
  | "early_payment_discount" | "early_payment_days" | "early_payment_min_amount" | "template_style"
>;

// A document's whole content, sent in one go by PUT /document/:id/content
// (see replaceDocumentContentServ) - its sections in order, each with its
// own lines in order. Positions come from that order, ids are all new.
export interface DocumentContentLine {
  // The line's id before this save - only read to keep its price when an
  // employee who may not see prices saves (hidden-prices.ts).
  id?: number;
  type: DocumentLineType;
  label: string;
  quantity: number;
  unit: string | null;
  unit_price: number;
  discount?: number;
  resource_id: number | null;
}

export interface DocumentContentSection {
  title: string;
  description: string | null;
  date_start?: Date | string | null;
  date_end?: Date | string | null;
  note?: string | null;
  lines: DocumentContentLine[];
}

// What a caller sends to edit an already-existing document (see
// updateDocumentServ) - deliberately narrower than CreateDocumentData:
// type/number/status/parent_document_id are never editable this way, each
// has its own dedicated flow instead (updateDocumentStatusServ/acceptQuoteServ
// for status, archive/unarchive for is_active, PUT /document/:id/content for
// its sections and lines).
export type UpdateDocumentData = Pick<
  Document,
  "client_id" | "address_id" | "reference_client" | "date" | "discount" | "vat_rate" | "introduction" | "conclusion" | "payment_terms" | "due_date"
  | "service_date_start" | "service_date_end"
  // Its template, and the early payment discount it gives a draft invoice -
  // set by updateDocumentServ, never taken from the request as such.
  | "template_id" | "early_payment_discount" | "early_payment_days" | "early_payment_min_amount"
> & DocumentRecipient;
