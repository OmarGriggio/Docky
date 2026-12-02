// An account's e-mail address, the way it's stored and looked up: trimmed,
// lowercase, and one address only. Anything with a comma, a semicolon,
// angle brackets, quotes or whitespace inside is refused - nodemailer reads
// "a@x.ch, b@y.ch" as two recipients, so a public registration could
// otherwise make Docky's own mailbox send its e-mail to a whole list (and
// get the account suspended for spam). Lowercase: "Anna@x.ch" and
// "anna@x.ch" are the same mailbox, never two accounts.
const ADDRESS = /^[^\s@,;<>"'()\\]+@[^\s@,;<>"'()\\]+\.[^\s@,;<>"'()\\]+$/;
const MAX_LENGTH = 255;

export const normalizeEmailAddress = (value: unknown): string | null => {
  if (typeof value !== "string") {
    return null;
  }
  const email = value.trim().toLowerCase();
  return email.length <= MAX_LENGTH && ADDRESS.test(email) ? email : null;
};

// For what's about to be sent: the same rule, a last guard in sendEmail -
// whatever a caller passes, one recipient or nothing.
export const isSingleEmailAddress = (value: string): boolean => normalizeEmailAddress(value) !== null;
