import { inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';

// A page's own name for its tab in the header (shared/header): a document's
// number, a client's or a chantier's name - better than the route's generic
// label ("Fiche client", "Modifier") once several are open. Set by the page
// once it has loaded what it shows, for the URL it was opened at (captured
// when the page starts - a load answering after the user has moved on still
// names the right tab).
@Injectable({ providedIn: 'root' })
export class PageTitleService {

  private router = inject(Router);

  // By URL - the header reads it.
  readonly titles = signal<Record<string, string>>({});

  /** A setter for the page being opened now - call it in the page's constructor, use it once loaded. */
  forCurrentPage(): (title: string | null | undefined) => void {
    const url = this.router.getCurrentNavigation()?.finalUrl?.toString() ?? this.router.url;
    return title => {
      const trimmed = title?.trim();
      if (trimmed) {
        this.titles.update(titles => ({ ...titles, [url]: trimmed }));
      }
    };
  }
}
