import { Request, Response } from "express";
import { getDocumentEmailDraftServ, sendDocumentEmailServ } from "./document_email.service";

// The "Envoyer par e-mail" dialog's texts, prefilled, and the document's sending history.
export const getDocumentEmailDraft = async (req: Request, res: Response) => {
  res.json(await getDocumentEmailDraftServ(Number(req.params.id), req.user.company_id));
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
