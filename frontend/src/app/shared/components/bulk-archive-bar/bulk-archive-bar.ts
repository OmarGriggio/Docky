import { Component, computed, inject, input, model, output, signal } from '@angular/core';
import { Button } from 'primeng/button';
import { TranslocoPipe } from '@jsverse/transloco';
import { Observable } from 'rxjs';
import { ConfirmDialogComponent } from '../confirm-dialog/confirm-dialog';
import { NotificationService } from '../../services/notification.service';
import { runBulk } from '../../utils/bulk';

// Above a list's table while it's selecting (the toolbar's ☑ button,
// `active`) - the rows ticked (p-tableCheckbox): how many,
// "Archiver (n)" for the active ones - confirmed first, like a single row -
// "Restaurer (n)" for the archived ones, and "Désélectionner". Every row
// through the list's own archive/unarchive request, a refusal counted and
// shown, then `changed` for the list to reload.
@Component({
  selector: 'app-bulk-archive-bar',
  standalone: true,
  imports: [Button, ConfirmDialogComponent, TranslocoPipe],
  templateUrl: './bulk-archive-bar.html',
})
export class BulkArchiveBarComponent<T extends { is_active: boolean }> {

  private notifications = inject(NotificationService);

  active = input(false);
  selection = model<T[]>([]);
  archive = input.required<(item: T) => Observable<unknown>>();
  unarchive = input.required<(item: T) => Observable<unknown>>();
  // Who failed, for the console (NotificationService.error).
  source = input.required<string>();
  changed = output<void>();

  toArchive = computed(() => this.selection().filter(item => item.is_active));
  toRestore = computed(() => this.selection().filter(item => !item.is_active));
  busy = signal(false);
  confirmVisible = signal(false);

  askArchive(): void {
    this.confirmVisible.set(true);
  }

  archiveSelected(): void {
    this.run(this.toArchive(), this.archive());
  }

  restoreSelected(): void {
    this.run(this.toRestore(), this.unarchive());
  }

  clear(): void {
    this.selection.set([]);
  }

  private run(items: T[], action: (item: T) => Observable<unknown>): void {
    if (items.length === 0 || this.busy()) {
      return;
    }
    this.busy.set(true);
    runBulk(items, action).subscribe(result => {
      this.busy.set(false);
      if (result.failed > 0) {
        this.notifications.error(this.source(), result.lastError);
        this.notifications.warn('common.bulk.partial', { done: result.done, failed: result.failed });
      } else {
        this.notifications.success('common.bulk.done', { count: result.done });
      }
      this.selection.set([]);
      this.changed.emit();
    });
  }
}
