// PLATFORM_ADMIN manages the SaaS itself (every company, not just one) — see
// role.middleware.ts. There's no self-service way to create one: company_id stays
// NOT NULL on purpose (see CLAUDE.md), so a platform-admin account is always created
// by hand directly in the database, never through POST /user.
export type Role = 'ADMIN' | 'USER' | 'PLATFORM_ADMIN';

// The frontend's own UI language (Transloco) - a personal preference, not
// tied to a company (002_add_language_columns.sql, DE since 038_add_german_ui_language.sql).
export const LANGUAGES = ['FR', 'EN', 'DE'] as const;
export type Language = typeof LANGUAGES[number];

export interface User {
  id: number;
  company_id: number;
  role: Role;
  last_name: string;
  first_name: string;
  email: string;
  password_hash: string;
  created_at: Date;
  updated_at: Date | null;
  last_login_at: Date | null;
  is_active: boolean;
  language: Language;
  // Null until a self-registered account confirms its e-mail - it can't log
  // in before (042_add_user_email_verified.sql).
  email_verified_at: Date | null;
}

export type PublicUser = Omit<User, 'password_hash'>;

export interface CreateUserData {
  company_id: number;
  // Public self-registration only: the name of the brand-new company this
  // first ADMIN creates along with their account (see createUserService).
  companyName?: string;
  role: Role,
  firstname: string;
  lastname: string;
  email: string;
  passwordHash: string;
  // Public self-registration only: the UI language the form was filled in
  // (the account's own, and its confirmation e-mail's) - FR if not one of LANGUAGES.
  language?: unknown;
  // Public self-registration only: the legal texts accepted - must be true.
  acceptTerms?: unknown;
}

export interface LoginUserData {
  email: string;
  passwordHash: string;
}
