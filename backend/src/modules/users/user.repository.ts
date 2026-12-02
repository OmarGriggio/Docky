import { db } from "../../shared/config/database";
import { CreateUserData, Language, PublicUser } from "./user.types";

// Every column except password_hash - what any response sent back to a client
// selects/returns. Only getUserByEmail (login's own password check) needs the hash.
const PUBLIC_COLUMNS = "id, company_id, role, last_name, first_name, email, created_at, updated_at, last_login_at, is_active, language, email_verified_at";

// Every company's accounts, each with its company's name - Paramètres >
// Utilisateurs, the platform admin's own (user.routes.ts).
export const getAllUsersWithCompanyFromDB = async () => {
    const columns = PUBLIC_COLUMNS.split(", ").map(column => `u.${column}`).join(", ");
    const result = await db().query(
        `SELECT ${columns}, c.name AS company_name
           FROM users u JOIN companies c ON c.id = u.company_id
          ORDER BY c.name, u.last_name, u.first_name, u.email`
    );
    return result.rows;
};

// Any company - the platform admin deleting an account from that list.
export const getUserByIdFromDB = async (id: number) => {
    const result = await db().query(`SELECT ${PUBLIC_COLUMNS} FROM users WHERE id = $1`, [id]);
    return result.rows[0] ?? null;
};

// Case aside, spaces around it aside: "Anna@X.ch " is anna@x.ch's account
// (an address older than email-address.ts may still be stored with capitals).
export const getUserByEmail = async (email: string) => {
    const result = await db().query("SELECT * FROM users WHERE lower(email) = lower(trim($1))", [email]);
    return result.rows[0];
};

// Any company - for POST /auth/refresh, which only has the token's own
// userId and must check the account still exists and is active.
export const getActiveUserByIdFromDB = async (id: number) => {
    const result = await db().query(
        `SELECT ${PUBLIC_COLUMNS} FROM users WHERE id = $1 AND is_active IS NOT FALSE`,
        [id]
    );
    return result.rows[0] ?? null;
};

// "Mot de passe oublié" (password_reset.service.ts) - any company: the link
// itself, from the account's own mailbox, is what proves who asks - which
// confirms that mailbox too, if it wasn't yet.
export const updateUserPasswordInDB = async (id: number, password_hash: string) => {
    await db().query(
        `UPDATE users SET password_hash = $1, updated_at = NOW(), email_verified_at = COALESCE(email_verified_at, NOW()) WHERE id = $2`,
        [password_hash, id]
    );
};

// The link from the confirmation e-mail (email_verification.service.ts).
export const markUserEmailVerifiedInDB = async (id: number) => {
    await db().query(
        `UPDATE users SET email_verified_at = COALESCE(email_verified_at, NOW()) WHERE id = $1`,
        [id]
    );
};

export const deleteUserDB = async (id: number, company_id: number) => {
    const result = await db().query(
        `DELETE FROM users WHERE id = $1 AND company_id = $2 RETURNING ${PUBLIC_COLUMNS}`,
        [id, company_id]
    );
    return result.rows[0];
};

// `options` - public self-registration only: the account starts unconfirmed
// (it confirms its e-mail before it can log in), in the form's language.
// Anyone else is confirmed from the start, in French.
export const createUserDB = async (
    userData: CreateUserData,
    options: { language?: Language; unverified?: boolean } = {}
): Promise<PublicUser> => {
    const query = `
    INSERT INTO users (
      company_id,
      role,
      last_name,
      first_name,
      email,
      password_hash,
      language,
      email_verified_at
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, CASE WHEN $8 THEN NULL ELSE NOW() END)
    RETURNING ${PUBLIC_COLUMNS};
  `;

    const values = [
      userData.company_id,
      userData.role,
      userData.lastname,
      userData.firstname,
      userData.email,
      userData.passwordHash,
      options.language ?? "FR",
      options.unverified === true
    ];

    const result = await db().query(query, values);
    return result.rows[0];
};

export const updateUserLanguageDB = async (id: number, language: Language) => {
    const result = await db().query(
        `UPDATE users SET language = $1 WHERE id = $2 RETURNING ${PUBLIC_COLUMNS}`,
        [language, id]
    );
    return result.rows[0] ?? null;
};
