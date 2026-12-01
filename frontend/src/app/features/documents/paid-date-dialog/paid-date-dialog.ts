import { Component, effect, input, model, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Dialog } from 'primeng/dialog';
import { Button } from 'primeng/button';
import { DatePicker } from 'primeng/datepicker';
import { TranslocoPipe } from '@jsverse/transloco';
import { fromDateOnly, toDateOnly } from '../../../shared/utils/display';

// The day an invoice was paid - asked when it's marked paid (the documents
// list, the form's status bar) and to correct it afterwards. Today unless
// another day is picked, never a day after today (the backend's
// paid-date.ts refuses it too).
@Component({
  selector: 'app-paid-date-dialog',
  standalone: true,
  imports: [FormsModule, Dialog, Button, DatePicker, TranslocoPipe],
  templateUrl: './paid-date-dialog.html',
})
export class PaidDateDialog {

  visible = model<boolean>(false);
  // The invoice's number, for the message.
  invoiceNumber = input<string>('');
  // Its payment date so far ("YYYY-MM-DD", or the backend's ISO form) -
  // none: today.
  initial = input<string | null>(null);

  confirmed = output<string>();
  cancelled = output<void>();

  date = signal<Date | null>(null);
  maxDate = new Date();
  showRequired = signal(false);

  constructor() {
    // Every opening starts from the invoice's own date, or today.
    effect(() => {
      if (this.visible()) {
        const initial = this.initial();
        this.maxDate = new Date();
        this.date.set(initial ? fromDateOnly(initial) : new Date());
        this.showRequired.set(false);
      }
    });
  }

  onConfirm(): void {
    const date = this.date();
    if (!date) {
      this.showRequired.set(true);
      return;
    }
    this.visible.set(false);
    this.confirmed.emit(toDateOnly(date));
  }

  onCancel(): void {
    this.visible.set(false);
    this.cancelled.emit();
  }
}
