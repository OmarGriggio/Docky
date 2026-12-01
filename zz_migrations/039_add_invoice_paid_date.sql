-- The day an invoice was paid - what an accountant needs (VAT on payments
-- received is due by that date). Set when the invoice goes to PAID, today
-- unless the user picks another day, editable afterwards while it's PAID.
-- Null for anything else, and for the invoices already PAID before this
-- column existed (nobody knows that day - the user can fill it in).

ALTER TABLE documents ADD COLUMN IF NOT EXISTS paid_date DATE;
