import { Request, Response } from "express";
import { getDocumentEmailDraftServ, getDocumentEmailsServ, sendDocumentEmailServ } from "./document_email.service";

// The "Envoyer par e-mail" dialog's texts, prefilled, and the document's sending history.
// ?reminderLevel=n: that reminder of the invoice instead of the invoice itself.
export const getDocumentEmailDraft = async (req: Request, res: Response) => {
  res.json(await getDocumentEmailDraftServ(Number(req.params.id), req.user.company_id, req.query.reminderLevel));
};

// What the document was e-mailed as so far - shown to whoever reads it.
export const getDocumentEmails = async (req: Request, res: Response) => {
  res.json(await getDocumentEmailsServ(Number(req.params.id), req.user.company_id));
};

export const sendDocumentEmail = async (req: Request, res: Response) => {
  const result = await sendDocumentEmailServ(
    Number(req.params.id),
    req.user.company_id,
    { userId: req.user.userId, email: req.user.email },
    req.body ?? {}
  );
  res.json(result);
};
