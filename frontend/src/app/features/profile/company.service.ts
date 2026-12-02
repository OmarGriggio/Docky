import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Company } from '../../shared/models/company';
import { environment } from '../../../environments/environment';

const API_BASE = environment.apiUrl;

@Injectable({
  providedIn: 'root'
})
export class CompanyService {

  private http = inject(HttpClient);

  // PLATFORM_ADMIN only (the backend route itself enforces this) - every
  // company, not just the caller's own.
  getCompanies() {
    return this.http.get<Company[]>(`${API_BASE}/company`);
  }

  // The platform admin: a company switched to paying, or given a trial
  // until a day (PATCH /company/:id/subscription).
  setSubscription(id: number, subscription: { status: 'ACTIVE' } | { status: 'TRIAL'; trial_ends_at: string }) {
    return this.http.patch<Company>(`${API_BASE}/company/${id}/subscription`, subscription);
  }

  // For good - every client, document, chantier, resource and account of it
  // (platform admin only).
  deleteCompany(id: number) {
    return this.http.delete<void>(`${API_BASE}/company/${id}`);
  }

  getCompany(id: number) {
    return this.http.get<Company>(`${API_BASE}/company/${id}`);
  }

  updateCompany(id: number, company: Omit<Company, 'id'>) {
    return this.http.put<Company>(`${API_BASE}/company/${id}`, company);
  }

  uploadLogo(id: number, file: File) {
    const formData = new FormData();
    formData.append('logo', file);
    return this.http.post<Company>(`${API_BASE}/company/${id}/logo`, formData);
  }

  // A self-registered company's sample clients, documents and chantier, for good.
  deleteSampleData(id: number) {
    return this.http.delete<void>(`${API_BASE}/company/${id}/samples`);
  }

  removeLogo(id: number) {
    return this.http.delete<Company>(`${API_BASE}/company/${id}/logo`);
  }

  // Generic - the logo and the templates' header images are served the same
  // way (see app.ts's /uploads/*splat), just stored under a different key.
  getFileUrl(path: string | null): string | null {
    return path ? `${API_BASE}/uploads/${path}` : null;
  }

}
