import { Email } from "../../shared/email/email";
import { Language } from "../users/user.types";

// The warning a trial nobody subscribed to gets before it's deleted
// (retention.service.ts) - in the admin's own language, "tu"/"du" like the
// app. The company's name is user input: escaped in the HTML.
interface Texts {
  subject: (date: string) => string;
  paragraphs: (company: string, trialEnd: string, deletion: string) => string[];
  button: string;
}

const TEXTS: Record<Language, Texts> = {
  FR: {
    subject: date => `Docky - ton compte sera supprimé le ${date}`,
    paragraphs: (company, trialEnd, deletion) => [
      `L'essai gratuit de Docky pour ${company} est terminé depuis le ${trialEnd}.`,
      `Sans abonnement, le compte et toutes ses données (clients, offres, factures, chantiers, fichiers) seront supprimés définitivement le ${deletion}.`,
      "Pour les garder, abonne-toi : réponds simplement à cet e-mail. D'ici là, tu peux encore te connecter pour consulter et télécharger tes documents.",
    ],
    button: "Ouvrir Docky",
  },
  EN: {
    subject: date => `Docky - your account will be deleted on ${date}`,
    paragraphs: (company, trialEnd, deletion) => [
      `The Docky free trial for ${company} ended on ${trialEnd}.`,
      `Without a subscription, the account and all its data (clients, quotes, invoices, job sites, files) will be permanently deleted on ${deletion}.`,
      "To keep them, subscribe: just reply to this e-mail. Until then, you can still log in to read and download your documents.",
    ],
    button: "Open Docky",
  },
  DE: {
    subject: date => `Docky - dein Konto wird am ${date} gelöscht`,
    paragraphs: (company, trialEnd, deletion) => [
      `Die kostenlose Testphase von Docky für ${company} ist seit dem ${trialEnd} abgelaufen.`,
      `Ohne Abonnement werden das Konto und alle seine Daten (Kunden, Offerten, Rechnungen, Baustellen, Dateien) am ${deletion} endgültig gelöscht.`,
      "Um sie zu behalten, schliesse ein Abonnement ab: Antworte einfach auf diese E-Mail. Bis dahin kannst du dich weiterhin anmelden, um deine Dokumente anzusehen und herunterzuladen.",
    ],
    button: "Docky öffnen",
  },
};

const escapeHtml = (text: string): string =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

export const buildTrialDeletionEmail = (
  to: string,
  language: Language,
  companyName: string,
  trialEnd: string,
  deletion: string,
  appUrl = process.env.APP_URL,
  contactEmail = process.env.CONTACT_EMAIL,
): Email => {
  const t = TEXTS[language] ?? TEXTS.FR;
  const link = `${(appUrl || "http://localhost:4200").replace(/\/+$/, "")}/login`;
  const textParagraphs = t.paragraphs(companyName, trialEnd, deletion);
  const htmlParagraphs = t.paragraphs(escapeHtml(companyName), trialEnd, deletion);
  return {
    to,
    // "Reply to this e-mail" - to Docky's contact address, never MAIL_FROM's
    // noreply mailbox.
    replyTo: contactEmail?.trim() || undefined,
    subject: t.subject(deletion),
    text: `${textParagraphs.join("\n\n")}\n\n${link}\n\nDocky`,
    html:
      `<div style="font-family: Arial, sans-serif; font-size: 15px; line-height: 1.5; color: #14231b; max-width: 520px;">` +
      htmlParagraphs.map(paragraph => `<p>${paragraph}</p>`).join("") +
      `<p><a href="${link}" style="display: inline-block; background: #037a3f; color: #ffffff; text-decoration: none; padding: 12px 20px; border-radius: 8px; font-weight: bold;">${t.button}</a></p>` +
      `<p>Docky</p>` +
      `</div>`,
  };
};
