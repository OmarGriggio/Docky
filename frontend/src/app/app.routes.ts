import { Routes } from '@angular/router';
import { roleGuard } from './features/auth/role.guard';
import { permissionGuard } from './features/auth/permission.guard';
import { authGuard } from './features/auth/auth.guard';
import { MenuItem } from 'primeng/api';
import { RouteBreadcrumb } from './shared/header/header';
import { unsavedChangesGuard } from './shared/guards/unsaved-changes.guard';

// Every `label` below is a Transloco key, not display text - see
// header.ts's own comment on RouteBreadcrumb for why.

// Same route for a fresh document, a duplicate or an invoice created from a
// chantier (?type=QUOTE|INVOICE, see document-list.ts / project-list.ts).
const newDocumentBreadcrumb: RouteBreadcrumb = route => [
  { label: 'nav.documents', routerLink: '/documents', queryParams: { type: route.queryParamMap.get('type') } },
  { label: route.queryParamMap.get('type') === 'INVOICE' ? 'documents.form.newInvoice' : 'documents.form.newQuote' },
];

// Documents/Ressources are each one route split by ?type= (see nav-bar.ts) -
// their trail names the section, then that type.
const typedList = (section: string, labels: Record<string, string>): RouteBreadcrumb => route => {
  const label = labels[route.queryParamMap.get('type') ?? ''];
  return label ? [{ label: section }, { label }] : [{ label: section }];
};

export const routes: Routes = [
  {
    path: 'login',
    loadComponent: () => import('./features/auth/login/login').then(m => m.Login)
  },
  {
    path: 'register',
    loadComponent: () => import('./features/auth/register/register').then(m => m.Register)
  },
  {
    // "Mot de passe oublié" - public, like login: asking for the link, then
    // the page the e-mailed link opens.
    path: 'forgot-password',
    loadComponent: () => import('./features/auth/forgot-password/forgot-password').then(m => m.ForgotPassword)
  },
  {
    path: 'reset-password',
    loadComponent: () => import('./features/auth/reset-password/reset-password').then(m => m.ResetPassword)
  },
  {
    // Where the e-mail confirming a new account leads - public: it can't log in before.
    path: 'verify-email',
    loadComponent: () => import('./features/auth/verify-email/verify-email').then(m => m.VerifyEmail)
  },
  {
    // Every business page is gated by the employee permissions
    // (permissionGuard, Paramètres > Droits des employés) - an admin always
    // passes. The dashboard and the calendar aren't an employee's by
    // default (company-wide figures, planning).
    path: 'dashboard',
    loadComponent: () => import('./features/dashboard/dashboard').then(m => m.Dashboard),
    canActivate: [authGuard, permissionGuard],
    data: { permission: ['dashboard'], breadcrumb: 'nav.dashboard' }
  },
  {
    path: 'calendar',
    loadComponent: () => import('./features/calendar/calendar').then(m => m.CalendarPage),
    canActivate: [authGuard, permissionGuard],
    data: { permission: ['calendar'], breadcrumb: 'nav.calendar' }
  },
  {
    path: 'clients',
    loadComponent: () => import('./features/clients/client-list/client-list').then(m => m.ClientListComponent),
    canActivate: [authGuard, permissionGuard],
    data: { permission: ['clients'], breadcrumb: 'nav.clients' }
  },
  {
    // Before clients/:id, or ":id" would match "import".
    path: 'clients/import',
    loadComponent: () => import('./features/clients/client-import/client-import').then(m => m.ClientImport),
    canActivate: [authGuard, permissionGuard],
    canDeactivate: [unsavedChangesGuard],
    data: { permission: ['clients'], permissionLevel: 'WRITE', breadcrumb: (): MenuItem[] => [{ label: 'nav.clients', routerLink: '/clients' }, { label: 'clients.import.title' }] }
  },
  {
    path: 'clients/:id',
    loadComponent: () => import('./features/clients/client-detail/client-detail').then(m => m.ClientDetail),
    canActivate: [authGuard, permissionGuard],
    data: { permission: ['clients'], breadcrumb: (): MenuItem[] => [{ label: 'nav.clients', routerLink: '/clients' }, { label: 'clients.sheet' }] }
  },
  {
    path: 'documents',
    loadComponent: () => import('./features/documents/document-list/document-list').then(m => m.DocumentListComponent),
    canActivate: [authGuard, permissionGuard],
    data: { permission: 'documents', breadcrumb: typedList('nav.documents', { QUOTE: 'nav.quotes', INVOICE: 'nav.invoices' }) }
  },
  {
    // A standalone Swiss QR-bill payment slip, copied into the user's own
    // Word/Excel documents - see qr-bill-slip.ts.
    path: 'qr-bill',
    loadComponent: () => import('./features/qr-bill/qr-bill-slip').then(m => m.QrBillSlip),
    canActivate: [authGuard, permissionGuard],
    data: { permission: ['invoices'], breadcrumb: 'nav.qrBill' }
  },
  {
    // Must come before documents/:id, or ":id" would greedily match "new".
    path: 'documents/new',
    loadComponent: () => import('./features/documents/document-form/document-form').then(m => m.DocumentForm),
    canActivate: [authGuard, permissionGuard],
    canDeactivate: [unsavedChangesGuard],
    data: { permission: 'documents', permissionLevel: 'WRITE', breadcrumb: newDocumentBreadcrumb }
  },
  {
    // No more read-only detail page - editing IS the detail page now (see
    // document-form.ts's loadForEdit).
    path: 'documents/:id',
    loadComponent: () => import('./features/documents/document-form/document-form').then(m => m.DocumentForm),
    canActivate: [authGuard, permissionGuard],
    canDeactivate: [unsavedChangesGuard],
    data: { permission: 'documents', breadcrumb: (): MenuItem[] => [{ label: 'nav.documents', routerLink: '/documents' }, { label: 'documents.modify' }] }
  },
  {
    path: 'resources',
    loadComponent: () => import('./features/resources/resource-list/resource-list').then(m => m.ResourceListComponent),
    canActivate: [authGuard, permissionGuard],
    data: { permission: ['catalog'], breadcrumb: typedList('nav.resources', { MATERIAL: 'nav.material', SERVICE: 'nav.service' }) }
  },
  {
    path: 'projects',
    loadComponent: () => import('./features/projects/project-list/project-list').then(m => m.ProjectListComponent),
    canActivate: [authGuard, permissionGuard],
    data: { permission: ['projects'], breadcrumb: 'nav.projects' }
  },
  {
    path: 'projects/:id',
    loadComponent: () => import('./features/projects/project-detail/project-detail').then(m => m.ProjectDetail),
    canActivate: [authGuard, permissionGuard],
    data: { permission: ['projects'], breadcrumb: (): MenuItem[] => [{ label: 'nav.projects', routerLink: '/projects' }, { label: 'projects.sheet' }] }
  },
  {
    // The company's own data form ("Mon entreprise") - opened from the
    // account popup's "Profil" (see nav-bar.html). Everything else that used
    // to live under /profile is in Paramètres now.
    path: 'profile',
    loadComponent: () => import('./features/profile/company-profile/company-profile').then(m => m.CompanyProfile),
    canActivate: [authGuard],
    data: { breadcrumb: 'nav.profile' }
  },
  // Throwaway test page for the document scanner - switched off with it for
  // now (its backend route is unmounted, see app.ts).
  // {
  //   path: 'document-scanner',
  //   loadComponent: () => import('./features/document-scanner/document-scanner').then(m => m.DocumentScanner),
  //   canActivate: [authGuard]
  // },
  {
    // Paramètres: a large modal over the current page (settings.ts), in the
    // `modal` outlet - its own side menu, every child below rendering in
    // it. '' redirects to 'templates' so it opens on Modèles. Links go
    // through settings-link.ts. Not a tab (shared/header ignores it).
    path: 'settings',
    outlet: 'modal',
    loadComponent: () => import('./features/settings/settings').then(m => m.Settings),
    canActivate: [authGuard],
    data: { breadcrumb: 'nav.settings' },
    children: [
      { path: '', redirectTo: 'templates', pathMatch: 'full' },
      {
        // The company's document templates - read by every role, changed by
        // its admin (the backend's template.routes.ts), the pages say so.
        path: 'templates',
        loadComponent: () => import('./features/settings/templates/template-list').then(m => m.TemplateList),
        data: { breadcrumb: 'settings.documentTemplates' }
      },
      {
        path: 'templates/:id',
        loadComponent: () => import('./features/settings/templates/template-editor').then(m => m.TemplateEditor),
        // Closing Paramètres (×, Escape) or leaving the template asks first if it's unsaved.
        canDeactivate: [unsavedChangesGuard],
        // wide: the whole width (settings.ts) - its live preview sits beside the form.
        data: { breadcrumb: 'templates.edit', wide: true }
      },
      {
        // Readable by every role - only an admin can save (the backend's
        // numbering.routes.ts), the page says so.
        path: 'numbering',
        loadComponent: () => import('./features/settings/numbering/numbering').then(m => m.Numbering),
        data: { breadcrumb: 'settings.numberingMenu' }
      },
      {
        // The company's reminder levels - read by whoever reads invoices,
        // changed by its admin (the backend's reminder.routes.ts), the page says so.
        path: 'reminders',
        loadComponent: () => import('./features/settings/reminders/reminder-settings').then(m => m.ReminderSettings),
        canActivate: [permissionGuard],
        data: { permission: ['invoices'], breadcrumb: 'reminders.settings.menu' }
      },
      {
        // What the company's employees may do - its admin's page.
        path: 'permissions',
        loadComponent: () => import('./features/settings/permissions/employee-permissions').then(m => m.EmployeePermissions),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN', 'PLATFORM_ADMIN'], breadcrumb: 'settings.permissionsMenu' }
      },
      {
        // Open to every role, like 'templates' above - a personal
        // preference (users.language), not company/admin-scoped.
        path: 'language',
        loadComponent: () => import('./features/settings/language/language').then(m => m.Language),
        data: { breadcrumb: 'settings.language' }
      },
      {
        // PLATFORM_ADMIN only, deliberately not (also) ADMIN - user
        // management was centralized there, see user.routes.ts on the
        // backend for why (and how a PLATFORM_ADMIN still manages a given
        // company's users - by impersonating it first).
        path: 'users',
        loadComponent: () => import('./features/admin/user-list/user-list').then(m => m.UserListComponent),
        canActivate: [roleGuard],
        data: { roles: ['PLATFORM_ADMIN'], breadcrumb: 'settings.users' }
      },
      {
        path: 'users/new',
        loadComponent: () => import('./features/admin/user-form/user-form').then(m => m.UserForm),
        canActivate: [roleGuard],
        data: { roles: ['PLATFORM_ADMIN'], breadcrumb: (): MenuItem[] => [{ label: 'settings.users' }, { label: 'settings.newUser' }] }
      },
      {
        // PLATFORM_ADMIN only - a developer's page (every UI component on
        // one screen), nothing a company's own admin needs.
        path: 'uitest',
        loadComponent: () => import('./features/uitest/uitest').then(m => m.UiTest),
        canActivate: [roleGuard],
        data: { roles: ['PLATFORM_ADMIN'], breadcrumb: 'settings.uiKit' }
      },
      {
        // PLATFORM_ADMIN only, deliberately not ADMIN - see
        // login-history.routes.ts on the backend for why.
        path: 'login-history',
        loadComponent: () => import('./features/admin/login-history/login-history').then(m => m.LoginHistoryComponent),
        canActivate: [roleGuard],
        data: { roles: ['PLATFORM_ADMIN'], breadcrumb: 'settings.loginHistoryBreadcrumb' }
      },
      {
        // PLATFORM_ADMIN only, like login-history above - the errors of every
        // company, see error_log.routes.ts on the backend.
        path: 'errors',
        loadComponent: () => import('./features/admin/error-log/error-log').then(m => m.ErrorLogComponent),
        canActivate: [roleGuard],
        data: { roles: ['PLATFORM_ADMIN'], breadcrumb: 'settings.errors' }
      },
      {
        // Where a PLATFORM_ADMIN picks which company to act as - see
        // AuthService's own impersonateCompany().
        path: 'companies',
        loadComponent: () => import('./features/admin/company-list/company-list').then(m => m.CompanyListComponent),
        canActivate: [roleGuard],
        data: { roles: ['PLATFORM_ADMIN'], breadcrumb: 'settings.companies' }
      },
    ]
  },
  {
    path: '',
    redirectTo: 'dashboard',
    pathMatch: 'full'
  }
];
