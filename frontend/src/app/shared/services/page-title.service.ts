import { inject, Injectable, signal } from '@angular/core';
import { Router, UrlTree } from '@angular/router';

/**
 * The page a URL shows: the URL without its named outlets - Paramètres, a
 * modal over the page (features/settings/settings-link.ts), doesn't make it
 * another page. What keys a page's tab and its title.
 */
export const pageKeyOf = (router: Router, url: string | UrlTree): string => {
  const tree = typeof url === 'string' ? router.parseUrl(url) : router.parseUrl(url.toString());
  for (const outlet of Object.keys(tree.root.children)) {
    if (outlet !== 'primary') {
      delete tree.root.children[outlet];
    }
  }
  return router.serializeUrl(tree);
};

// A page's own name for its tab in the header (shared/header): a document's
// number, a client's or a chantier's name - better than the route's generic
// label ("Fiche client", "Modifier") once several are open. Set by the page
// once it has loaded what it shows, for the URL it was opened at (captured
// when the page starts - a load answering after the user has moved on still
// names the right tab).
@Injectable({ providedIn: 'root' })
export class PageTitleService {

  private router = inject(Router);

  // By page (pageKeyOf) - the header reads it.
  readonly titles = signal<Record<string, string>>({});

  /** Forgets every page's name - another account or company is now in (shared/header). */
  clear(): void {
    this.titles.set({});
  }

  /** A setter for the page being opened now - call it in the page's constructor, use it once loaded. */
  forCurrentPage(): (title: string | null | undefined) => void {
    const url = pageKeyOf(this.router, this.router.getCurrentNavigation()?.finalUrl ?? this.router.url);
    return title => {
      const trimmed = title?.trim();
      if (trimmed) {
        this.titles.update(titles => ({ ...titles, [url]: trimmed }));
      }
    };
  }
}
