import { PageTitleService } from '../../../shared/services/page-title.service';
import { clientDisplayName } from '../../../shared/utils/display';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { PermissionService } from '../../../shared/services/permission.service';
import { ActivatedRoute } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { TableModule } from 'primeng/table';
import { Tag } from 'primeng/tag';
import { Toolbar } from 'primeng/toolbar';
import { Button } from 'primeng/button';
import { InputText } from 'primeng/inputtext';
import { Dialog } from 'primeng/dialog';
import { Card } from 'primeng/card';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ClientService } from '../client.service';
import { AddressService } from '../../addresses/address.service';
import { ClientWithAddresses } from '../../../shared/models/client';
import { Address } from '../../../shared/models/address';
import { AddressForm } from '../../../shared/components/address-form/address-form';
import { ConfirmDialogComponent } from '../../../shared/components/confirm-dialog/confirm-dialog';
import { BreakpointService } from '../../../shared/services/breakpoint.service';
import { PostalCodeCity } from '../../../shared/components/postal-code-city/postal-code-city';
import { POSTAL_CODE_CITY_PATTERN, splitPostalCodeCity } from '../../../shared/utils/postal-code-search';
import { NotificationService } from '../../../shared/services/notification.service';

@Component({
  selector: 'app-client-detail',
  standalone: true,
  imports: [TableModule, Tag, Toolbar, Button, InputText, Dialog, Card, FormsModule, AddressForm, ConfirmDialogComponent, PostalCodeCity, TranslocoPipe],
  templateUrl: './client-detail.html',
  styleUrl: './client-detail.css'
})
export class ClientDetail implements OnInit {

  // Its tab in the header named after what it shows, once loaded.
  private setTabTitle = inject(PageTitleService).forCurrentPage();

  private notifications = inject(NotificationService);
  private route = inject(ActivatedRoute);
  private permissions = inject(PermissionService);
  // Its addresses changed only with the clients module writable.
  canWrite = computed(() => this.permissions.can('clients', 'WRITE'));
  isMobile = inject(BreakpointService).isMobile;
  private clientService = inject(ClientService);
  private addressService = inject(AddressService);
  private transloco = inject(TranslocoService);

  client = signal<ClientWithAddresses | null>(null);
  addAddressDialogVisible = signal(false);

  confirmVisible = signal(false);
  confirmMessage = signal('');

  private addressPendingDelete: Address | null = null;

  ngOnInit(): void {
    this.loadClient();
  }

  private loadClient(): void {
    const id = Number(this.route.snapshot.paramMap.get('id'));

    this.clientService.getClient(id).subscribe({
      next: data => {
        this.client.set(data);
        this.setTabTitle(clientDisplayName(data));
      },
      error: err => {
        this.notifications.error('client-detail', err);
      }
    });
  }

  onAddressSaved(): void {
    this.addAddressDialogVisible.set(false);
    this.loadClient();
  }

  // Row edit mode (see client-detail.html's editMode="row" and
  // [pEditableRow]) - same pattern as client-list.ts's own
  // onRowEditInit/Save/Cancel: a snapshot per address, keyed by id, taken on
  // init so a cancel (or a failed save) can restore it.
  private clonedAddresses: Record<number, Address> = {};
  // The row's "NPA et ville" while it's edited ("1950 Sion"), split back
  // into the address's NPA and town on save.
  postalCodeCityDrafts: Record<number, string> = {};

  onRowEditInit(address: Address): void {
    this.clonedAddresses[address.id] = { ...address };
    this.postalCodeCityDrafts[address.id] = `${address.postal_code ?? ''} ${address.city ?? ''}`.trim();
  }

  onRowEditSave(address: Address): void {
    // Same required fields as the address form - otherwise the edit is undone.
    const postalCodeCity = this.postalCodeCityDrafts[address.id] ?? '';
    delete this.postalCodeCityDrafts[address.id];
    if (!POSTAL_CODE_CITY_PATTERN.test(postalCodeCity) || ![address.street, address.country].every(value => value?.trim())) {
      this.notifications.warn('notifications.editUndone');
      this.onRowEditCancel(address);
      return;
    }
    const { postalCode, city } = splitPostalCodeCity(postalCodeCity);
    address.postal_code = postalCode;
    address.city = city;
    this.addressService.updateAddress(address.id, {
      attention: address.attention,
      street: address.street,
      postal_code: address.postal_code,
      city: address.city,
      country: address.country,
    }).subscribe({
      next: updated => {
        Object.assign(address, updated);
        this.client.update(c => c ? { ...c } : c);
        delete this.clonedAddresses[address.id];
      },
      error: err => {
        this.notifications.error('client-detail', err);
        this.onRowEditCancel(address);
      }
    });
  }

  onRowEditCancel(address: Address): void {
    delete this.postalCodeCityDrafts[address.id];
    const original = this.clonedAddresses[address.id];
    if (original) {
      Object.assign(address, original);
      delete this.clonedAddresses[address.id];
    }
    this.client.update(c => c ? { ...c } : c);
  }

  deleteAddress(address: Address): void {
    this.addressPendingDelete = address;
    this.confirmMessage.set(this.transloco.translate('clients.detail.deleteConfirm', { street: address.street, city: address.city }));
    this.confirmVisible.set(true);
  }

  onDeleteConfirmed(): void {
    const address = this.addressPendingDelete;
    if (!address) {
      return;
    }
    this.addressPendingDelete = null;

    this.addressService.deleteAddress(address.id).subscribe({
      next: () => {
        this.loadClient();
      },
      error: err => {
        this.notifications.error('client-detail', err);
      }
    });
  }

}
