import nodemailer, { Transporter } from "nodemailer";
import { isSingleEmailAddress } from "./email-address";

// Every e-mail Docky sends, through an SMTP server - Infomaniak's in prod
// (mail.infomaniak.com, port 465, a mailbox of docky-app.ch). SMTP_HOST,
// SMTP_PORT, SMTP_USER, SMTP_PASSWORD (a secret) and MAIL_FROM in
// backend/.env. Unset locally (no APP_URL either - local dev, the
// integration tests), nothing leaves the machine: the message is logged and
// kept in `outbox` instead - so a reset link can still be followed locally,
// and a test can read it. Unset on a server (APP_URL set): an error - its
// caller records it (Paramètres > Erreurs, Discord) - never a one-time link
// written to the logs or piled up in memory.
export interface Email {
  to: string;
  subject: string;
  text: string;
  html: string;
  // A document sent for a company (documents/document_email.service.ts):
  // the name shown ("Dupont Sàrl via Docky" - always MAIL_FROM's own
  // address, never the company's: its domain doesn't let us send for it),
  // where a reply goes, a hidden copy to its user, the PDF.
  fromName?: string;
  replyTo?: string;
  bcc?: string;
  attachments?: { filename: string; content: Buffer }[];
}

export const outbox: Email[] = [];

let transporter: Transporter | undefined;

const smtpTransporter = (): Transporter | undefined => {
  if (!process.env.SMTP_HOST) {
    return undefined;
  }
  const port = Number(process.env.SMTP_PORT ?? 465);
  transporter ??= nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    // 465: TLS from the start; 587: STARTTLS, required - never in clear.
    secure: port === 465,
    requireTLS: port !== 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD },
    connectionTimeout: 10_000,
    socketTimeout: 20_000,
  });
  return transporter;
};

export const sendEmail = async (email: Email): Promise<void> => {
  // One recipient, whatever a caller passes - never a list (email-address.ts).
  if (!isSingleEmailAddress(email.to) || [email.replyTo, email.bcc].some(address => address !== undefined && !isSingleEmailAddress(address))) {
    throw new Error("An e-mail goes to one address");
  }
  const smtp = smtpTransporter();
  if (!smtp) {
    if (process.env.APP_URL) {
      throw new Error("SMTP_HOST isn't set: e-mail not sent");
    }
    outbox.push(email);
    console.log(`email (not sent, no SMTP_HOST) to ${email.to}: ${email.subject}\n${email.text}`);
    return;
  }
  const from = process.env.MAIL_FROM ?? process.env.SMTP_USER ?? "";
  await smtp.sendMail({
    from: email.fromName ? { name: email.fromName, address: addressOf(from) } : from,
    to: email.to,
    replyTo: email.replyTo,
    bcc: email.bcc,
    subject: email.subject,
    text: email.text,
    html: email.html,
    attachments: email.attachments?.map(({ filename, content }) => ({ filename, content, contentType: "application/pdf" })),
  });
};

// "Docky <noreply@docky-app.ch>" → "noreply@docky-app.ch" - MAIL_FROM can
// carry a name, replaced by the company's when sending one of its documents.
export const addressOf = (from: string): string => from.match(/<([^>]+)>/)?.[1].trim() ?? from.trim();
