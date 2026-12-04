import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Card } from 'primeng/card';
import { TranslocoPipe } from '@jsverse/transloco';

// The frame of every page shown logged out - login, registration, forgotten
// password, new password, e-mail confirmation: the logo, the tagline (where
// asked), one card of the same width, centered, the legal texts linked under
// it. The page's own content goes inside the card.
@Component({
  selector: 'app-auth-page',
  standalone: true,
  imports: [Card, RouterLink, TranslocoPipe],
  template: `
    <div class="flex flex-col items-center gap-6 pt-10 pb-8 px-4 max-md:pt-6">
      <img src="logo.png" alt="Docky" width="640" height="161" class="w-60 max-md:w-48 h-auto mix-blend-multiply" />
      @if (tagline()) {
        <p class="m-0 max-w-105 text-center text-gray-600">{{ 'auth.login.tagline' | transloco }}</p>
      }
      <p-card [header]="header()" styleClass="ui-card--elevated w-full max-w-105">
        <ng-content />
      </p-card>
      <nav class="flex flex-wrap justify-center gap-x-4 gap-y-1 text-sm">
        <a routerLink="/legal/conditions-generales" class="text-gray-500">{{ 'legal.terms' | transloco }}</a>
        <a routerLink="/legal/politique-de-confidentialite" class="text-gray-500">{{ 'legal.privacy' | transloco }}</a>
        <a routerLink="/legal/mentions-legales" class="text-gray-500">{{ 'legal.imprint' | transloco }}</a>
      </nav>
    </div>
  `,
})
export class AuthPage {
  // Already translated.
  header = input.required<string>();
  tagline = input(false);
}
