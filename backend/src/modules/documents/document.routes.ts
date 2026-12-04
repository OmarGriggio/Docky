import { Router } from "express";
import { createDocument, updateDocument, archiveDocument, unarchiveDocument, getDocuments, getDocument, getDocumentDeductions, acceptQuote, updateDocumentStatus, updatePaidDate, replaceDocumentContent } from "./document.controller";
import { authenticate } from "../../shared/middlewares/auth.middleware";
import { documentFromParam, requireDocumentPermission, requireDocumentTypePermission, requirePermission } from "../permissions/permission.middleware";
import { requireRole } from "../../shared/middlewares/role.middleware";
import { documentEmailRateLimiter } from "../../shared/middlewares/rate-limit.middleware";
import { getDocumentEmailDraft, getDocumentEmails, sendDocumentEmail } from "./document_email.controller";

const router = Router();

router.use(authenticate);

// The module of the document touched (permissions.ts's moduleOfDocumentType)
// - a list without a type only returns the types readable (the controller).
const readDocument = requireDocumentPermission("READ", documentFromParam);
const writeDocument = requireDocumentPermission("WRITE", documentFromParam);

router.get("/", getDocuments);

router.get("/:id", readDocument, getDocument);

// A chantier's final invoice: the deposits it deducts and what's left to pay.
router.get("/:id/deductions", readDocument, getDocumentDeductions);

router.post("/", requireDocumentTypePermission("WRITE"), createDocument);

router.put("/:id", writeDocument, updateDocument);

router.put("/:id/content", writeDocument, replaceDocumentContent);

router.patch("/:id/archive", writeDocument, archiveDocument);

router.patch("/:id/unarchive", writeDocument, unarchiveDocument);

// Accepting a quote creates its chantier.
router.post("/:id/accept", writeDocument, requirePermission("projects", "WRITE"), acceptQuote);

router.patch("/:id/status", writeDocument, updateDocumentStatus);

// A paid invoice's payment date, corrected afterwards.
router.patch("/:id/paid-date", writeDocument, updatePaidDate);

// Sending a quote, an invoice or one of its reminders to its client by
// e-mail - the company's admin only (document_email.service.ts); what was
// sent, to whoever reads the document.
const sendsEmails = requireRole("ADMIN", "PLATFORM_ADMIN");

router.get("/:id/emails", readDocument, getDocumentEmails);

router.get("/:id/email", sendsEmails, getDocumentEmailDraft);

router.post("/:id/email", sendsEmails, documentEmailRateLimiter, sendDocumentEmail);

export default router;
