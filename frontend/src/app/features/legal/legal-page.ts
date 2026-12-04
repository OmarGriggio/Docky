import { Component, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { catchError, map, of, switchMap } from 'rxjs';
import { Marked } from 'marked';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';

// The legal texts (public/legal/*.md - see zz_docs/legal/README.md), shown
// logged out or in: /legal/conditions-generales... Fetched as static files
// and rendered from their Markdown, so the same files serve the website
// later. French only for now.
export const LEGAL_DOCUMENTS = ['conditions-generales', 'politique-de-confidentialite', 'mentions-legales', 'contrat-de-sous-traitance'] as const;

// A link from one text to another (`conditions-generales.md`) opens its page.
const markdown = new Marked({
  walkTokens: token => {
    if (token.type === 'link') {
      const target = /^([a-z-]+)\.md$/.exec(token.href);
      if (target) {
        token.href = `/legal/${target[1]}`;
      }
    }
  },
});

@Component({
  selector: 'app-legal-page',
  standalone: true,
  imports: [RouterLink, TranslocoPipe],
  template: `
    <div class="flex flex-col items-center gap-6 pt-10 pb-12 px-4 max-md:pt-6">
      <a routerLink="/login"><img src="logo.png" alt="Docky" width="640" height="161" class="w-48 h-auto mix-blend-multiply" /></a>
      <article class="w-full max-w-3xl bg-white rounded-2xl shadow-sm p-10 max-md:p-5 leading-relaxed
                      [&_h1]:text-2xl [&_h1]:font-semibold [&_h1]:mt-0 [&_h1]:mb-2
                      [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:mt-8 [&_h2]:mb-2
                      [&_p]:my-3 [&_ul]:my-3 [&_ul]:pl-6 [&_ul]:list-disc [&_ol]:my-3 [&_ol]:pl-6 [&_ol]:list-decimal [&_li]:my-1
                      [&_a]:text-(--p-primary-color) [&_a]:underline
                      [&_table]:w-full [&_table]:my-4 [&_table]:border-collapse [&_table]:text-sm [&_table]:block [&_table]:overflow-x-auto
                      [&_th]:text-left [&_th]:p-2 [&_th]:border-b [&_th]:border-gray-300
                      [&_td]:p-2 [&_td]:align-top [&_td]:border-b [&_td]:border-gray-200">
        @if (transloco.activeLang() !== 'fr') {
          <p class="text-sm text-gray-500">{{ 'legal.frenchOnly' | transloco }}</p>
        }
        @if (html(); as content) {
          <div [innerHTML]="content"></div>
        } @else if (html() === null) {
          <p>{{ 'legal.notFound' | transloco }}</p>
        }
      </article>
      <nav class="flex flex-wrap justify-center gap-x-4 gap-y-1 text-sm">
        <a routerLink="/legal/conditions-generales" class="text-gray-500">{{ 'legal.terms' | transloco }}</a>
        <a routerLink="/legal/politique-de-confidentialite" class="text-gray-500">{{ 'legal.privacy' | transloco }}</a>
        <a routerLink="/legal/contrat-de-sous-traitance" class="text-gray-500">{{ 'legal.dpa' | transloco }}</a>
        <a routerLink="/legal/mentions-legales" class="text-gray-500">{{ 'legal.imprint' | transloco }}</a>
      </nav>
    </div>
  `,
})
export class LegalPage {
  private http = inject(HttpClient);
  protected transloco = inject(TranslocoService);

  // undefined while loading, null for a text that doesn't exist.
  protected html = toSignal(
    inject(ActivatedRoute).paramMap.pipe(
      map(params => params.get('doc') ?? ''),
      switchMap(doc => (LEGAL_DOCUMENTS as readonly string[]).includes(doc)
        ? this.http.get(`/legal/${doc}.md`, { responseType: 'text' }).pipe(
            map(text => markdown.parse(text, { async: false })),
            catchError(() => of(null)))
        : of(null))));
}
