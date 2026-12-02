import { Email } from "../../shared/email/email";
import { ActionEmailTexts, appLinkFor, buildActionEmail } from "../../shared/email/action-email";
import { Language } from "../users/user.types";

// How long a "Mot de passe oublié" link works - said in the e-mail too.
export const RESET_LINK_TTL_MINUTES = 60;

// The page a reset link opens (frontend's reset-password route).
export const resetLinkFor = (token: string, appUrl?: string): string => appLinkFor("reset-password", token, appUrl);

// In the user's own UI language, addressed like the app does ("tu"/"du").
const TEXTS: Record<Language, ActionEmailTexts> = {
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

export const buildPasswordResetEmail = (to: string, language: Language, link: string): Email =>
  buildActionEmail(to, TEXTS[language] ?? TEXTS.FR, link);
