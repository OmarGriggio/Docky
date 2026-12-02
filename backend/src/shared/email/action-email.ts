import { Email } from "./email";

// An e-mail whose point is one link to follow - "Mot de passe oublié",
// confirming an e-mail address. Its texts come from the caller, in the
// user's own language; nothing in it comes from the request but the link,
// built from a token we generated - no user input to escape.
export interface ActionEmailTexts {
  subject: string;
  intro: string;
  button: string;
  validity: string;
  ignore: string;
}

// A page of the app (the frontend's route) with a token. APP_URL unset
// (local dev): the Angular dev server.
export const appLinkFor = (path: string, token: string, appUrl = process.env.APP_URL): string =>
  `${(appUrl || "http://localhost:4200").replace(/\/+$/, "")}/${path}?token=${encodeURIComponent(token)}`;

export const buildActionEmail = (to: string, t: ActionEmailTexts, link: string): Email => ({
  to,
  subject: t.subject,
  text: `${t.intro}\n\n${link}\n\n${t.validity}\n\n${t.ignore}\n\nDocky`,
  html:
    `<div style="font-family: Arial, sans-serif; font-size: 15px; line-height: 1.5; color: #14231b; max-width: 520px;">` +
    `<p>${t.intro}</p>` +
    `<p><a href="${link}" style="display: inline-block; background: #037a3f; color: #ffffff; text-decoration: none; padding: 12px 20px; border-radius: 8px; font-weight: bold;">${t.button}</a></p>` +
    `<p style="font-size: 13px; color: #5d6b63;">${link}</p>` +
    `<p>${t.validity}</p>` +
    `<p>${t.ignore}</p>` +
    `<p>Docky</p>` +
    `</div>`,
});
