import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRouteSnapshot, NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter } from 'rxjs';
import { MenuItem } from 'primeng/api';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { AuthService } from '../../features/auth/auth.service';
import { pageKeyOf, PageTitleService } from '../services/page-title.service';

// A route's `data.breadcrumb` (see app.routes.ts): a plain label, or a
// function for the pages whose label depends on the URL (a query param, a
// detail page) - it gets that route's own snapshot and returns the items
// naming it. Only the *last* label of that list names the page's tab.
// Routes without one contribute nothing (e.g. a redirect). Every `label` is
// a Transloco key, translated when shown - a language switch re-labels the
// tabs already open.
export type RouteBreadcrumb = string | ((route: ActivatedRouteSnapshot) => MenuItem[]);

interface PageTab {
  label: string;
  // The page's own name, once it has said it (PageTitleService) - shown
  // instead of the label.
  title?: string;
  path: string;
  queryParams: Record<string, string>;
  // The full URL but a modal (pageKeyOf) - what makes two tabs "the same
  // page". Paramètres, a modal over the page, never opens a tab.
  key: string;
}

const primaryChildOf = (route: ActivatedRouteSnapshot): ActivatedRouteSnapshot | undefined =>
  route.children.find(child => child.outlet === 'primary');

// Persisted per browser tab, so a reload keeps the tabs.
const TABS_KEY = 'docky_page_tabs';
// Who they were opened by (user:company) - another one in, they go.
const IDENTITY_KEY = 'docky_page_tabs_owner';
// Past this, opening a page closes the oldest tab that isn't the current one.
const MAX_TABS = 12;

// The app shell's top bar (above every page, beside the nav-bar): one tab
// per page opened, in the order they were opened. Opening a page - from the
// nav-bar, a link, a tab - shows its tab, adding it the first time; a tab
// clicked is just a link to its page. A tab closes with its × (or a middle
// click): the current one's page is left for its neighbour first, so a page
// with unsaved work still asks (unsavedChangesGuard) and keeps its tab if
// the user stays.
@Component({
  selector: 'app-header',
  standalone: true,
  imports: [RouterLink, TranslocoPipe],
  templateUrl: './header.html',
})
export class Header {

  private router = inject(Router);
  private transloco = inject(TranslocoService);
  private pageTitles = inject(PageTitleService);
  // Re-renders the tabs' labels once a language's file has loaded or switched.
  private translation = toSignal(this.transloco.selectTranslation());

  private auth = inject(AuthService);
  isAuthenticated = this.auth.isAuthenticated;

  tabs = signal<PageTab[]>(this.loadTabs());
  activeKey = signal<string>(pageKeyOf(this.router, this.router.url));

  // Each tab with the text it shows.
  // Not before the language's file has loaded: the tabs restored at startup
  // would each log a "Missing translation" (and show their raw key) for a
  // moment - an empty label until then, filled in as soon as it's there.
  shownTabs = computed(() => {
    const loaded = this.translation() !== undefined;
    return this.tabs().map(tab => ({ ...tab, text: tab.title ?? (loaded ? this.transloco.translate(tab.label) : '') }));
  });

  constructor() {
    this.record();
    this.router.events
      .pipe(filter(event => event instanceof NavigationEnd))
      .subscribe(() => this.record());

    // Someone else in - a logout, another login, a platform admin switching
    // company (impersonation): the tabs and the pages' names were the previous
    // one's (another company's clients, documents...), they all go. Compared
    // with the identity the tabs were stored under, so a reload keeps them.
    effect(() => {
      const user = this.auth.currentUser();
      const identity = user ? `${user.userId}:${user.company_id}` : '';
      if (identity === this.storedIdentity()) {
        return;
      }
      untracked(() => {
        this.storeIdentity(identity);
        this.pageTitles.clear();
        this.setTabs([]);
        // The page on screen gets its tab back unless a navigation is under way
        // (it records the page it lands on).
        if (identity && !this.router.currentNavigation()) {
          this.record();
        }
      });
    });

    // A page naming itself once loaded names its tab - kept with it.
    effect(() => {
      const titles = this.pageTitles.titles();
      const tabs = this.tabs();
      if (tabs.some(tab => titles[tab.key] && titles[tab.key] !== tab.title)) {
        this.setTabs(tabs.map(tab => titles[tab.key] ? { ...tab, title: titles[tab.key] } : tab));
      }
    });
  }

  /** Closes a tab - the current one by going to its neighbour (right, else left, else the dashboard), only once that navigation went through. */
  async close(tab: PageTab, event: Event): Promise<void> {
    event.preventDefault();
    event.stopPropagation();
    if (tab.key !== this.activeKey()) {
      this.setTabs(this.tabs().filter(item => item.key !== tab.key));
      return;
    }
    const tabs = this.tabs();
    const index = tabs.findIndex(item => item.key === tab.key);
    const neighbour = tabs[index + 1] ?? tabs[index - 1];
    const navigated = neighbour
      ? await this.router.navigate([neighbour.path], { queryParams: neighbour.queryParams })
      : await this.router.navigate(['/dashboard']);
    if (navigated) {
      this.setTabs(this.tabs().filter(item => item.key !== tab.key));
    }
  }

  // A middle click closes, like a browser's tab.
  onAuxClick(tab: PageTab, event: MouseEvent): void {
    if (event.button === 1) {
      void this.close(tab, event);
    }
  }

  private record(): void {
    const label = this.currentLabel();
    const url = pageKeyOf(this.router, this.router.url);
    this.activeKey.set(url);

    if (label === null) {
      // No label on this route (login/register): whoever comes next starts afresh.
      if (url.startsWith('/login') || url.startsWith('/register')) {
        this.setTabs([]);
      }
      return;
    }

    const tabs = this.tabs();
    if (tabs.some(tab => tab.key === url)) {
      return;
    }

    const parsed = this.router.parseUrl(url);
    const queryParams: Record<string, string> = {};
    for (const [name, value] of Object.entries(parsed.queryParams)) {
      queryParams[name] = String(value);
    }
    const path = '/' + parsed.root.children['primary']?.segments.map(segment => segment.path).join('/');
    const tab: PageTab = { label, path, queryParams, key: url, title: this.pageTitles.titles()[url] };

    // A page that replaces the current one (a new document, once saved,
    // becoming documents/:id - see document-form.ts) takes its tab's place
    // instead of opening another. An explicit flag, not replaceUrl itself:
    // the router also sets replaceUrl on back/forward and the first navigation.
    const navigation = this.router.lastSuccessfulNavigation();
    const replaced = navigation?.extras.state?.['replaceTrail'] === true;
    const previousFinal = navigation?.previousNavigation?.finalUrl;
    const previousKey = previousFinal ? pageKeyOf(this.router, previousFinal) : undefined;
    const replacedIndex = replaced ? tabs.findIndex(item => item.key === previousKey) : -1;
    let next = replacedIndex >= 0
      ? tabs.map((item, index) => index === replacedIndex ? tab : item)
      : [...tabs, tab];
    // Too many: the oldest ones go, never the page just opened.
    while (next.length > MAX_TABS) {
      next = next.slice(1);
    }
    this.setTabs(next);
  }

  // The last label the active route chain declares (see RouteBreadcrumb).
  private currentLabel(): string | null {
    let leaf: ActivatedRouteSnapshot = this.router.routerState.snapshot.root;
    // Down the primary outlet only - the modal one (Paramètres) isn't the page.
    for (let child = primaryChildOf(leaf); child; child = primaryChildOf(leaf)) {
      leaf = child;
    }

    let label: string | null = null;
    for (const snapshot of leaf.pathFromRoot) {
      const breadcrumb = snapshot.data['breadcrumb'] as RouteBreadcrumb | undefined;
      if (typeof breadcrumb === 'string') {
        label = breadcrumb;
      } else if (breadcrumb) {
        label = breadcrumb(snapshot).at(-1)?.label ?? label;
      }
    }
    return label;
  }

  private storedIdentity(): string | null {
    try {
      return sessionStorage.getItem(IDENTITY_KEY);
    } catch {
      return null;
    }
  }

  private storeIdentity(identity: string): void {
    try {
      sessionStorage.setItem(IDENTITY_KEY, identity);
    } catch {
      // Private mode - the tabs then just aren't kept.
    }
  }

  private setTabs(tabs: PageTab[]): void {
    this.tabs.set(tabs);
    try {
      sessionStorage.setItem(TABS_KEY, JSON.stringify(tabs));
    } catch {
      // Storage unavailable - the tabs just won't survive a reload.
    }
  }

  private loadTabs(): PageTab[] {
    try {
      const tabs = JSON.parse(sessionStorage.getItem(TABS_KEY) ?? '[]');
      return Array.isArray(tabs) ? tabs : [];
    } catch {
      return [];
    }
  }
}
