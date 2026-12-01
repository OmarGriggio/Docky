import { Component } from '@angular/core';

// A Paramètres page's save button(s), always in view: pinned to the bottom
// right of the modal (settings.html) however far the page scrolls, over its
// content. Fixed, not sticky, so it follows the modal and not the page's own
// column (the template editor's form is only its left half). The offsets
// mirror the modal's own size: centered, min(100rem, 96vw) wide and 92vh
// high from md up, the whole screen on a phone. settings.html pads the
// bottom of the page so its last field can still scroll out from under it.
@Component({
  selector: 'app-settings-actions',
  standalone: true,
  template: `
    <div class="fixed z-20 flex flex-wrap justify-end gap-2 bottom-4 right-4 md:bottom-[calc(4vh_+_1.5rem)] md:right-[calc((100vw_-_min(100rem,96vw))_/_2_+_1.5rem)] [&_.p-button]:shadow-lg">
      <ng-content />
    </div>
  `,
})
export class SettingsActions {}
