import { Email } from "../../shared/email/email";
import { Language } from "../users/user.types";

// How long a "Mot de passe oublié" link works - said in the e-mail too.
export const RESET_LINK_TTL_MINUTES = 60;

// The page a reset link opens (frontend's reset-password route). APP_URL
// unset (local dev): the Angular dev server.
export const resetLinkFor = (token: string, appUrl = process.env.APP_URL): string =>
  `${(appUrl || "http://localhost:4200").replace(/\/+$/, "")}/reset-password?token=${encodeURIComponent(token)}`;

// In the user's own UI language, addressed like the app does ("tu"/"du").
// Nothing in it comes from the request but the link, built from a token we
// generated - no user input to escape.
const TEXTS: Record<Language, { subject: string; intro: string; button: string; validity: string; ignore: string }> = {
  FR: {
    subject: "Docky - réinitialiser ton mot de passe",
    intro: "Tu as demandé à changer ton mot de passe Docky. Clique sur le lien ci-dessous pour en choisir un nouveau :",
    button: "Choisir un nouveau mot de passe",
    validity: `Ce lien est valable ${RESET_LINK_TTL_MINUTES} minutes et ne fonctionne qu'une fois.`,
    ignore: "Si ce n'est pas toi, ignore simplement cet e-mail : ton mot de passe ne change pas.",
  },
  EN: {
    subject: "Docky - reset your password",
    intro: "You asked to change your Docky password. Follow the link below to choose a new one:",
    button: "Choose a new password",
    validity: `This link is valid for ${RESET_LINK_TTL_MINUTES} minutes and works only once.`,
    ignore: "If it wasn't you, just ignore this e-mail: your password stays the same.",
  },
  DE: {
    subject: "Docky - Passwort zurücksetzen",
    intro: "Du hast verlangt, dein Docky-Passwort zu ändern. Über den Link unten wählst du ein neues:",
    button: "Neues Passwort wählen",
    validity: `Dieser Link ist ${RESET_LINK_TTL_MINUTES} Minuten gültig und funktioniert nur einmal.`,
    ignore: "Falls du das nicht warst, ignoriere diese E-Mail einfach: dein Passwort bleibt unverändert.",
  },
};

export const buildPasswordResetEmail = (to: string, language: Language, link: string): Email => {
  const t = TEXTS[language] ?? TEXTS.FR;
  return {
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
  };
};
