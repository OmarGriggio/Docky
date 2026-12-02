import { Component, computed, ElementRef, HostListener, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { AuthService } from '../../features/auth/auth.service';
import { PermissionModule, PermissionService } from '../services/permission.service';
import { APP_VERSION } from '../version';
import { SubscriptionService } from '../services/subscription.service';
import { settingsLink } from '../../features/settings/settings-link';

// Each link shown only to someone allowed to read its module - an admin
// always, an employee per Paramètres > Droits des employés (PermissionService).
interface NavLink {
  label: string;
  path: string;
  queryParams?: Record<string, string>;
  permission: PermissionModule;
}

interface NavItem {
  label: string;
  icon: string;
  links: NavLink[];
}

// Collapsed/expanded is a per-browser display preference, not app state -
// kept in localStorage the same way as auth.service.ts's own tokens, read
// once at construction.
const NAV_EXPANDED_KEY = 'docky_nav_expanded';

@Component({
  selector: 'app-nav-bar',
  standalone: true,
  imports: [RouterLink, TranslocoPipe],
  templateUrl: './nav-bar.html',
  styleUrl: './nav-bar.css'
})
export class NavBar {
  readonly settingsLink = settingsLink;

  private authService = inject(AuthService);
  private permissionService = inject(PermissionService);
  private router = inject(Router);
  private elementRef = inject(ElementRef);
  private subscriptionService = inject(SubscriptionService);

  isAuthenticated = this.authService.isAuthenticated;
  currentUser = this.authService.currentUser;
  readonly appVersion = APP_VERSION;
  // A free trial still running: its days left take the version's place under
  // the email - discreet, not a banner over every page (an ended one keeps its
  // banner, see subscription-banner).
  readonly trialDaysLeft = computed(() => {
    const subscription = this.subscriptionService.state();
    return subscription?.trial && !subscription.expired ? subscription.daysLeft : null;
  });
  isImpersonating = this.authService.isImpersonating;

  expanded = signal(localStorage.getItem(NAV_EXPANDED_KEY) === 'true');

  toggleExpanded(): void {
    const next = !this.expanded();
    this.expanded.set(next);
    localStorage.setItem(NAV_EXPANDED_KEY, String(next));
  }

  // Every rail item (the toggle button itself included) shares this same
  // layout: an icon, centered in a 40px square while collapsed - its label
  // shown only as a hover tooltip (labelClasses() below) - versus icon +
  // always-visible inline label, full-height row, while expanded. Kept as
  // methods returning whole literal class strings (not built up from
  // pieces) so Tailwind's own static-source scan can still find them.
  linkClasses(): string {
    // cursor-pointer: an <a href> gets this from the browser's own UA
    // stylesheet for free, but a <summary> (the Documents/Ressources flyout
    // trigger, see nav-bar.html) doesn't reliably - it fell back to the
    // default text cursor over its label. Declared explicitly here so both
    // element kinds sharing this method match.
    return this.expanded()
      // md:w-full: items-stretch on the ancestor chain (nav > the auth
      // wrapper div) turned out not to be enough on its own - measured live,
      // the profile link stayed sized to its own content (214px) instead of
      // actually filling nav's 224px, 3px short of nav's own right edge once
      // its 12px left padding was added back in. An explicit width:100% is a
      // direct instruction, not dependent on every ancestor's align-items
      // correctly cascading, so it doesn't have the same failure mode.
      // min-w-0 still matters alongside it - width:100% alone doesn't
      // override a flex item's own "never shrink below content size" floor,
      // which is what let a long label (e.g. "Retour vue plateforme" below)
      // keep forcing this button wider than that 100% in the first place.
      ? 'group relative flex items-center gap-3 h-10 px-3 rounded-md text-[1.1rem] text-gray-500 hover:bg-gray-100 transition-colors min-w-0 md:w-full cursor-pointer'
      : 'group relative flex items-center justify-center w-10 h-10 rounded-md text-[1.1rem] text-gray-500 hover:bg-gray-100 transition-colors cursor-pointer';
  }

  // Collapsed: an absolutely-positioned tooltip, hidden until the parent
  // .group is hovered (replaces the old CSS :hover rule with Tailwind's
  // group-hover). Expanded: a plain static inline label instead - min-w-0 +
  // truncate (rather than whitespace-nowrap alone) so a label too long for
  // nav's own fixed width ellipsizes instead of forcing its parent button
  // wider than nav itself (see linkClasses() above).
  //
  // Uses Tailwind's own gray-* palette, not PrimeNG's surface-* tokens (see
  // linkClasses() above) - same reasoning, this project has no bridge
  // between the two.
  labelClasses(): string {
    return this.expanded()
      ? 'hidden md:block text-sm truncate min-w-0'
      : 'hidden md:block absolute left-[calc(100%+0.5rem)] top-1/2 -translate-y-1/2 bg-gray-800 text-white text-xs px-2.5 py-1 rounded whitespace-nowrap opacity-0 invisible pointer-events-none transition-opacity duration-150 group-hover:opacity-100 group-hover:visible z-[1]';
  }

  // "Déconnexion" in the account popup (see nav-bar.html) - used to live in
  // the settings side menu.
  logout(): void {
    this.authService.logout();
    this.router.navigate(['/login']);
  }

  // Lands back on the company picker rather than wherever the impersonated
  // view happened to be - that page wouldn't mean anything once back on the
  // platform admin's own company/token.
  returnToPlatformView(): void {
    this.authService.returnToPlatformView();
    this.router.navigate(settingsLink('companies'));
  }

  // A flyout is a plain <details>/<summary> (see nav-bar.html - no PrimeNG
  // overlay here, same eager-bundle-size reasoning as the tooltip). Clicking
  // one of its own links already closes it, but a native <details> doesn't
  // close on its own when you click anywhere else - that has to be done by
  // hand, so this closes any that are open whenever a click lands outside
  // this component's own host element.
  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    const target = event.target as Node;
    // No more .nav-bar__group marker class now that layout classes are
    // Tailwind utilities computed in linkClasses() - every <details> inside
    // this component's own host is one of the flyout groups above, nothing
    // else uses that element here.
    const openGroups: NodeListOf<HTMLDetailsElement> = this.elementRef.nativeElement.querySelectorAll('details[open]');
    openGroups.forEach(details => {
      if (!details.contains(target)) {
        details.open = false;
      }
    });
  }

  // The flyout <details> wrapper (Documents/Ressources - see nav-bar.html)
  // needs the same md:w-full as linkClasses() above, but ONLY while
  // expanded: unlike a plain <a>/<button>, <details> isn't itself a flex
  // container centering its own <summary>, so forcing it full-width while
  // collapsed left the summary's 40px icon sitting at <details>'s own left
  // edge instead of centered like every sibling icon - a regression caught
  // live (Documents/Ressources icons sat further left than the rest).
  groupClasses(): string {
    return this.expanded() ? 'relative min-w-0 md:w-full' : 'relative';
  }

  // The account popup (see nav-bar.html): full labels while the rail is
  // expanded, just the icons - one 40px square each, like the rail's own
  // items, with the label as a native tooltip - while collapsed. Whole
  // literal class strings again, for Tailwind's static scan. Opens upward,
  // on the desktop rail as on the mobile bottom bar.
  accountMenuClasses(): string {
    return this.expanded()
      ? 'absolute right-0 bottom-full mb-2 md:right-auto md:left-0 min-w-44 bg-white border border-gray-200 rounded-md shadow-lg p-1 z-1'
      : 'absolute right-0 bottom-full mb-2 md:right-auto md:left-0 bg-white border border-gray-200 rounded-md shadow-lg p-1 z-1';
  }

  accountItemClasses(): string {
    return this.expanded()
      ? 'flex items-center gap-2 px-3 py-2 rounded text-gray-800 no-underline text-sm whitespace-nowrap cursor-pointer hover:bg-gray-100'
      : 'flex items-center justify-center w-10 h-10 rounded text-gray-800 no-underline text-[1.1rem] cursor-pointer hover:bg-gray-100';
  }

  // <nav>'s own width - only takes effect at the md breakpoint (see
  // nav-bar.html): below it, nav stays the full-width wrapped top bar it's
  // always been regardless of expanded(), the rail width only being a
  // desktop-sidebar concept.
  navWidthClasses(): string {
    return this.expanded()
      ? 'md:w-56 md:items-stretch md:px-3'
      : 'md:w-16 md:items-center md:px-2';
  }

  // `label`s are Transloco keys (see nav-bar.html's `| transloco`), not
  // display text - translated at render time so a language switch updates
  // this static array's rendering without rebuilding it.
  navItems: NavItem[] = [
    {
      label: 'nav.dashboard',
      icon: 'pi pi-home',
      links: [
        { label: 'nav.dashboard', path: '/dashboard', permission: 'dashboard' }
      ]
    },
    {
      label: 'nav.calendar',
      icon: 'pi pi-calendar',
      links: [
        { label: 'nav.calendar', path: '/calendar', permission: 'calendar' }
      ]
    },
    {
      label: 'nav.clients',
      icon: 'pi pi-address-book',
      links: [
        { label: 'nav.list', path: '/clients', permission: 'clients' }
      ]
    },
    {
      label: 'nav.documents',
      icon: 'pi pi-receipt',
      links: [
        { label: 'nav.quotes', path: '/documents', queryParams: { type: 'QUOTE' }, permission: 'quotes' },
        { label: 'nav.invoices', path: '/documents', queryParams: { type: 'INVOICE' }, permission: 'invoices' }
      ]
    },
    {
      label: 'nav.qrBill',
      icon: 'pi pi-qrcode',
      links: [
        { label: 'nav.qrBill', path: '/qr-bill', permission: 'invoices' }
      ]
    },
    {
      label: 'nav.resources',
      icon: 'pi pi-box',
      links: [
        { label: 'nav.material', path: '/resources', queryParams: { type: 'MATERIAL' }, permission: 'catalog' },
        { label: 'nav.service', path: '/resources', queryParams: { type: 'SERVICE' }, permission: 'catalog' }
      ]
    },
    {
      label: 'nav.projects',
      icon: 'pi pi-hammer',
      links: [
        { label: 'nav.list', path: '/projects', permission: 'projects' }
      ]
    }
  ];

  // An item keeps only the links its user may read, and goes away without any.
  visibleNavItems = computed(() =>
    this.navItems
      .map(item => ({ ...item, links: item.links.filter(link => this.permissionService.can(link.permission)) }))
      .filter(item => item.links.length > 0)
  );

}
