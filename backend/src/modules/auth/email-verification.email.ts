import { Email } from "../../shared/email/email";
import { ActionEmailTexts, appLinkFor, buildActionEmail } from "../../shared/email/action-email";
import { Language } from "../users/user.types";

// How long the link confirming a new account's e-mail works - said in the
// e-mail too. A day: someone signing up in the evening confirms it the next
// morning.
export const VERIFY_LINK_TTL_HOURS = 24;

// The page the link opens (frontend's verify-email route).
export const verifyLinkFor = (token: string, appUrl?: string): string => appLinkFor("verify-email", token, appUrl);

// In the language the account was created in, addressed like the app ("tu"/"du").
const TEXTS: Record<Language, ActionEmailTexts> = {
  FR: {
    subject: "Docky - confirme ton adresse e-mail",
    intro: "Bienvenue sur Docky ! Pour activer ton compte, confirme ton adresse e-mail en cliquant sur le lien ci-dessous :",
    button: "Confirmer mon e-mail",
    validity: `Ce lien est valable ${VERIFY_LINK_TTL_HOURS} heures. Ensuite, tu pourras en demander un nouveau depuis la page de connexion.`,
    ignore: "Si tu n'as pas créé de compte Docky, ignore simplement cet e-mail.",
  },
  EN: {
    subject: "Docky - confirm your e-mail address",
    intro: "Welcome to Docky! To activate your account, confirm your e-mail address by following the link below:",
    button: "Confirm my e-mail",
    validity: `This link is valid for ${VERIFY_LINK_TTL_HOURS} hours. After that, you can ask for a new one from the login page.`,
    ignore: "If you didn't create a Docky account, just ignore this e-mail.",
  },
  DE: {
    subject: "Docky - bestätige deine E-Mail-Adresse",
    intro: "Willkommen bei Docky! Um dein Konto zu aktivieren, bestätige deine E-Mail-Adresse über den Link unten:",
    button: "E-Mail bestätigen",
    validity: `Dieser Link ist ${VERIFY_LINK_TTL_HOURS} Stunden gültig. Danach kannst du auf der Anmeldeseite einen neuen anfordern.`,
    ignore: "Falls du kein Docky-Konto erstellt hast, ignoriere diese E-Mail einfach.",
  },
};

export const buildVerificationEmail = (to: string, language: Language, link: string): Email =>
  buildActionEmail(to, TEXTS[language] ?? TEXTS.FR, link);
