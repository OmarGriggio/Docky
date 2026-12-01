// Paramètres opens as a large modal over the current page (settings.ts):
// its pages live in the router's `modal` outlet, the page under it in the
// primary one - "/dashboard(modal:settings/templates)". Links into it,
// between its pages and out of it go through these, never a plain
// "/settings/..." (which only redirects - app.routes.ts).

/** A link to a page of Paramètres, over whatever page is open: settingsLink('templates', 7). */
export const settingsLink = (...path: (string | number)[]): unknown[] =>
  ['/', { outlets: { modal: ['settings', ...path.map(String)] } }];

/** Closes Paramètres, leaving the page under it as it was. */
export const CLOSE_SETTINGS: unknown[] = ['/', { outlets: { modal: null } }];
