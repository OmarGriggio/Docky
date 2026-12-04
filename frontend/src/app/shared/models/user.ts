import { UserRole } from './auth';

export interface User {
  id: number;
  company_id: number;
  role: UserRole;
  last_name: string;
  first_name: string;
  email: string;
  created_at: string;
  // Null until the account confirmed its e-mail (a self-registered one only -
  // the others count as confirmed from the start).
  email_verified_at?: string | null;
  // GET /user only (the platform admin's list of every company's accounts).
  company_name?: string;
}

export interface CreateUserPayload {
  company_id: number;
  role: UserRole;
  firstname: string;
  lastname: string;
  email: string;
  passwordHash: string;
}
