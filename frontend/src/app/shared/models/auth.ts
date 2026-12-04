export type UserRole = 'ADMIN' | 'USER' | 'PLATFORM_ADMIN';

export interface AuthResponse {
  token: string;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface RegisterPayload {
  companyName: string;
  firstname: string;
  lastname: string;
  email: string;
  password: string;
  // The terms and the privacy policy - the backend refuses a signup without.
  acceptTerms: boolean;
}
