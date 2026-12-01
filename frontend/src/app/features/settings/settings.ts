import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { TranslocoPipe, translateSignal } from '@jsverse/transloco';
import { CLOSE_SETTINGS, settingsLink } from './settings-link';
import { AuthService } from '../auth/auth.service';
import { PermissionService } from '../../shared/services/permission.service';

// Something open inside the modal that Escape should close instead: a
// dialog, a popover, or a field whose list is unfolded (a p-select, a
// datepicker, an autocomplete - PrimeNG sets aria-expanded on them).
const OPEN_OVERLAY = '.p-dialog-mask, .p-popover, [aria-expanded="true"]';

// One entry of its menu - a page of Paramètres (settings-link.ts).
interface SettingsItem {
  label: string;
  icon: string;
  link: unknown[];
}

// Paramètres, a large modal over the current page (the router's `modal`
// outlet - see settings-link.ts): its pages' menu on the left, the page on
// the right, both scrolling on their own; the page under it stays as it was
// and doesn't scroll meanwhile. Closed by its × or Escape (not a click
// outside: a form half filled in would be lost) - a page with unsaved work
// (the template editor, unsavedChangesGuard) asks first either way. This component wraps every
// sub-page (templates, users, uitest...) via the child routes in
// app.routes.ts, so the menu stays visible across all of them. The
// company's own data form ("Profil") is a separate page, /profile - see
// nav-bar.html's account popup for how the two are reached.
@Component({
  selector: 'app-settings',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, TranslocoPipe],
  templateUrl: './settings.html',
})
export class Settings {

  private authService = inject(AuthService);
  private permissions = inject(PermissionService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);

  constructor() {
    // The page under the modal doesn't scroll while it's open.
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    // Escape closes it - listened to before anything else sees the key (the
    // capture phase), so a dropdown, popover or dialog still open can be
    // told apart: Escape is theirs then, they close and the modal stays.
    const onKeydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !document.querySelector(OPEN_OVERLAY)) {
        this.close();
      }
    };
    document.addEventListener('keydown', onKeydown, true);

    inject(DestroyRef).onDestroy(() => {
      document.body.style.overflow = previous;
      document.removeEventListener('keydown', onKeydown, true);
    });
  }

  close(): void {
    void this.router.navigate(CLOSE_SETTINGS);
  }

  // A page whose route data says `wide` (the template editor and its
  // preview) takes the whole width instead of the usual 900px column.
  wide = signal(false);
  onActivate(): void {
    this.wide.set(this.route.firstChild?.snapshot.data['wide'] === true);
  }

  private isPlatformAdmin = this.authService.isPlatformAdmin;

  // PrimeNG's Menu renders `label` as plain text (no pipe applied for us).
  // translateSignal() (not a one-off translate() call) is what keeps each
  // label correct both once the translation file's async load finishes and
  // across a later language switch - a plain translate() inside a computed
  // can run before the file has loaded, cache the raw key as a fallback,
  // and never re-run since nothing it reads changes again afterwards.
  private documentTemplatesLabel = translateSignal('settings.documentTemplates');
  private languageLabel = translateSignal('settings.language');
  private numberingLabel = translateSignal('settings.numberingMenu');
  private permissionsLabel = translateSignal('settings.permissionsMenu');
  private remindersLabel = translateSignal('reminders.settings.menu');
  private uiKitLabel = translateSignal('settings.uiKit');
  private companiesLabel = translateSignal('settings.companies');
  private usersLabel = translateSignal('settings.users');
  private newUserLabel = translateSignal('settings.newUser');
  private loginHistoryLabel = translateSignal('settings.loginHistory');
  private errorsLabel = translateSignal('settings.errors');

  items = computed<SettingsItem[]>(() => {
    const menu: SettingsItem[] = [
      { label: this.documentTemplatesLabel(), icon: 'pi pi-file-edit', link: settingsLink('templates') },
      { label: this.numberingLabel(), icon: 'pi pi-hashtag', link: settingsLink('numbering') },
      // The reminder levels are the invoices' - an employee who can't read those doesn't see them.
      ...(this.permissions.can('invoices', 'READ')
        ? [{ label: this.remindersLabel(), icon: 'pi pi-bell', link: settingsLink('reminders') }]
        : []),
      { label: this.languageLabel(), icon: 'pi pi-language', link: settingsLink('language') },
    ];

    // The company's admin sets what its employees may do.
    if (this.authService.isAdmin() || this.isPlatformAdmin()) {
      menu.splice(menu.length - 1, 0, { label: this.permissionsLabel(), icon: 'pi pi-lock', link: settingsLink('permissions') });
    }

    // User management was centralized to PLATFORM_ADMIN only (see
    // user.routes.ts on the backend) - an ordinary ADMIN no longer sees
    // these, even for their own company. They manage a company's users by
    // impersonating it first (see "Entreprises" below). The UI kit is a
    // developer's page, nothing a company's own admin needs.
    if (this.isPlatformAdmin()) {
      menu.push(
        { label: this.uiKitLabel(), icon: 'pi pi-palette', link: settingsLink('uitest') },
        { label: this.companiesLabel(), icon: 'pi pi-sitemap', link: settingsLink('companies') },
        { label: this.usersLabel(), icon: 'pi pi-users', link: settingsLink('users') },
        { label: this.newUserLabel(), icon: 'pi pi-user-plus', link: settingsLink('users', 'new') },
        { label: this.loginHistoryLabel(), icon: 'pi pi-history', link: settingsLink('login-history') },
        { label: this.errorsLabel(), icon: 'pi pi-exclamation-triangle', link: settingsLink('errors') },
      );
    }

    return menu;
  });

}
