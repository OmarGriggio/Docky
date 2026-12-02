import nodemailer, { Transporter } from "nodemailer";

// Every e-mail Docky sends, through an SMTP server - Infomaniak's in prod
// (mail.infomaniak.com, port 465, a mailbox of docky-app.ch). SMTP_HOST,
// SMTP_PORT, SMTP_USER, SMTP_PASSWORD (a secret) and MAIL_FROM in
// backend/.env. Unset (local dev, the integration tests), nothing leaves the
// machine: the message is logged and kept in `outbox` instead - so a reset
// link can still be followed locally, and a test can read it.
export interface Email {
  to: string;
  subject: string;
  text: string;
  html: string;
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
  const smtp = smtpTransporter();
  if (!smtp) {
    outbox.push(email);
    console.log(`email (not sent, no SMTP_HOST) to ${email.to}: ${email.subject}\n${email.text}`);
    return;
  }
  await smtp.sendMail({
    from: process.env.MAIL_FROM ?? process.env.SMTP_USER,
    to: email.to,
    subject: email.subject,
    text: email.text,
    html: email.html,
  });
};
