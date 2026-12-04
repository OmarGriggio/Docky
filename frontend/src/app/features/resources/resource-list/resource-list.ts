import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { BulkArchiveBarComponent } from '../../../shared/components/bulk-archive-bar/bulk-archive-bar';
import { PermissionService } from '../../../shared/services/permission.service';
import { ActivatedRoute } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { TableModule } from 'primeng/table';
import { InputText } from 'primeng/inputtext';
import { InputNumber } from 'primeng/inputnumber';
import { Menu } from 'primeng/menu';
import { Button } from 'primeng/button';
import { Dialog } from 'primeng/dialog';
import { MenuItem } from 'primeng/api';
import { TranslocoPipe, TranslocoService, translateSignal } from '@jsverse/transloco';
import { ResourceService } from '../resource.service';
import { Resource, ResourceType } from '../../../shared/models/resource';
import { PricePipe } from '../../../shared/pipes/price.pipe';
import { formatPrice, matchesSearch } from '../../../shared/utils/display';
import { UnitSelect } from '../unit-select/unit-select';
import { UnitListStore } from '../unit-list.store';
import { ResourceForm } from '../resource-form/resource-form';
import { ConfirmDialogComponent } from '../../../shared/components/confirm-dialog/confirm-dialog';
import { ListToolbarComponent } from '../../../shared/components/list-toolbar/list-toolbar';
import { BreakpointService } from '../../../shared/services/breakpoint.service';
import { NotificationService } from '../../../shared/services/notification.service';

@Component({
  selector: 'app-resource-list',
  standalone: true,
  imports: [ListToolbarComponent, TableModule, InputText, InputNumber, Menu, Button, Dialog, FormsModule, PricePipe, ResourceForm, UnitSelect, ConfirmDialogComponent, BulkArchiveBarComponent, TranslocoPipe],
  templateUrl: './resource-list.html',
  providers: [UnitListStore],
})
export class ResourceListComponent implements OnInit {

  private notifications = inject(NotificationService);
  private route = inject(ActivatedRoute);
  isMobile = inject(BreakpointService).isMobile;
  private resourceService = inject(ResourceService);
  private transloco = inject(TranslocoService);
  private permissions = inject(PermissionService);
  // In read only (an employee's permissions): no adding, editing or archiving.
  canWrite = computed(() => this.permissions.can('catalog', 'WRITE'));
  // Prices hidden from an employee without "Voir les prix" - the backend
  // answers none and keeps the stored ones whatever is sent.
  canSeePrices = this.permissions.canSeePrices;

  resources = signal<Resource[]>([]);
  currentType = signal<ResourceType | null>(null);
  // A supplier's article number is a material's - no Référence column on the
  // services list.
  showReference = computed(() => this.currentType() !== 'SERVICE');
  showArchived = signal(false);

  // The toolbar's ☑ button: the checkbox column shown (off by default).
  selecting = signal(false);
  // The rows ticked for "Archiver (n)" / "Restaurer (n)" (app-bulk-archive-bar)
  // - emptied on every reload.
  selected = signal<Resource[]>([]);
  archiveOne = (resource: Resource) => this.resourceService.archiveResource(resource.id);
  unarchiveOne = (resource: Resource) => this.resourceService.unarchiveResource(resource.id);

  private titleLabel = translateSignal('resources.title');
  private materialLabel = translateSignal('nav.material');
  private serviceLabel = translateSignal('nav.service');

  // "Ressources" alone, or "Ressources — Matériel"/"— Service" when filtered
  // by type (see app.routes.ts's own queryParams on the nav-bar's Ressources
  // sub-links) - a computed (not string concatenation in the template) so it
  // reacts to both the route's own type param and a language switch.
  toolbarTitle = computed(() => {
    const type = this.currentType();
    const suffix = type === 'MATERIAL' ? this.materialLabel() : type === 'SERVICE' ? this.serviceLabel() : null;
    return suffix ? `${this.titleLabel()} — ${suffix}` : this.titleLabel();
  });

  // The toolbar's search box - matches any column of the table (code,
  // reference, designation, unit, selling and purchase price as displayed), each typed
  // word anywhere among them. Done in the browser on the already-loaded
  // list.
  search = signal('');
  filteredResources = computed(() =>
    this.resources().filter(resource => matchesSearch(this.searchableText(resource), this.search()))
  );

  private searchableText(resource: Resource): string {
    return [
      resource.code,
      resource.reference,
      resource.name,
      resource.unit,
      formatPrice(resource.selling_price),
      formatPrice(resource.purchase_price),
    ].filter(Boolean).join(' ');
  }

  createDialogVisible = signal(false);
  // Set when "Dupliquer" is used - passed to <app-resource-form> so it can
  // pre-fill itself. null means the dialog opened fresh via "Ajouter".
  duplicateSource = signal<Resource | null>(null);

  confirmVisible = signal(false);
  confirmMessage = signal('');

  private resourcePendingArchive: Resource | null = null;

  // Computed once, right when the ⋮ button is clicked - see
  // user-list.ts's own openActionsMenu for why a live
  // [model]="getActions(item)" template expression breaks p-menu (it
  // needs a click, then a second one, to actually fire an action).
  menuItems: MenuItem[] = [];

  openActionsMenu(menu: Menu, event: Event, resource: Resource): void {
    this.menuItems = this.getActions(resource);
    menu.toggle(event);
  }

  ngOnInit(): void {
    this.route.queryParamMap.subscribe(params => {
      this.currentType.set(params.get('type') as ResourceType | null);
      this.loadResources();
    });
  }

  loadResources(): void {
    this.resourceService.getResources(this.currentType() ?? undefined, this.showArchived()).subscribe({
      next: data => {
        this.selected.set([]);
        this.resources.set(data);
      },
      error: err => {
        this.notifications.error('resource-list', err);
      }
    });
  }

  onShowArchivedChange(value: boolean): void {
    this.showArchived.set(value);
    this.loadResources();
  }

  openCreateDialog(): void {
    this.duplicateSource.set(null);
    this.createDialogVisible.set(true);
  }

  duplicateResource(resource: Resource): void {
    this.duplicateSource.set(resource);
    this.createDialogVisible.set(true);
  }

  closeCreateDialog(): void {
    this.createDialogVisible.set(false);
    this.duplicateSource.set(null);
  }

  onResourceSaved(): void {
    this.closeCreateDialog();
    this.loadResources();
  }

  getActions(resource: Resource): MenuItem[] {
    if (!this.canWrite()) {
      return [];
    }
    return [
      resource.is_active
        ? { label: this.transloco.translate('common.archive'), command: () => this.archiveResource(resource) }
        : { label: this.transloco.translate('common.unarchive'), command: () => this.unarchiveResource(resource) },
      {
        label: this.transloco.translate('clients.duplicate'),
        command: () => this.duplicateResource(resource)
      }
    ];
  }

  private archiveResource(resource: Resource): void {
    this.resourcePendingArchive = resource;
    this.confirmMessage.set(this.transloco.translate('resources.archiveConfirm', { name: resource.name }));
    this.confirmVisible.set(true);
  }

  onArchiveConfirmed(): void {
    const resource = this.resourcePendingArchive;
    if (!resource) {
      return;
    }
    this.resourcePendingArchive = null;

    this.resourceService.archiveResource(resource.id).subscribe({
      next: () => {
        this.loadResources();
      },
      error: err => {
        this.notifications.error('resource-list', err);
      }
    });
  }

  private unarchiveResource(resource: Resource): void {
    this.resourceService.unarchiveResource(resource.id).subscribe({
      next: () => {
        this.loadResources();
      },
      error: err => {
        this.notifications.error('resource-list', err);
      }
    });
  }

  // Row edit mode (see resource-list.html's editMode="row" and
  // [pEditableRow]) - a snapshot of each resource currently being edited,
  // taken on onRowEditInit, so onRowEditCancel (or a failed save) can
  // restore it. Keyed by id, not held on the resource object itself.
  private clonedResources: Record<number, Resource> = {};

  onRowEditInit(resource: Resource): void {
    this.clonedResources[resource.id] = { ...resource };
  }

  onRowEditSave(resource: Resource): void {
    // Same required fields as the new resource form - otherwise the edit is
    // undone.
    if (!resource.name?.trim() || !resource.unit?.trim() || (this.canSeePrices() && resource.selling_price === null)) {
      this.notifications.warn('notifications.editUndone');
      this.onRowEditCancel(resource);
      return;
    }
    this.resourceService.updateResource(resource.id, {
      reference: resource.type === 'MATERIAL' ? resource.reference?.trim() || null : null,
      name: resource.name,
      unit: resource.unit,
      selling_price: resource.selling_price,
      purchase_price: resource.purchase_price,
    }).subscribe({
      // Mutate the *same* resource object in place (see client-list.ts's
      // own onRowEditSave for why a new object - even id-equal - matters
      // here).
      next: updated => {
        Object.assign(resource, updated);
        this.resources.update(resources => [...resources]);
        delete this.clonedResources[resource.id];
      },
      error: err => {
        this.notifications.error('resource-list', err);
        this.onRowEditCancel(resource);
      }
    });
  }

  onRowEditCancel(resource: Resource): void {
    const original = this.clonedResources[resource.id];
    if (original) {
      Object.assign(resource, original);
      delete this.clonedResources[resource.id];
    }
    this.resources.update(resources => [...resources]);
  }

}
