import { Component, inject, OnInit, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { TableModule } from 'primeng/table';
import { Menu } from 'primeng/menu';
import { MenuItem } from 'primeng/api';
import { Button } from 'primeng/button';
import { Dialog } from 'primeng/dialog';
import { InputText } from 'primeng/inputtext';
import { FloatLabel } from 'primeng/floatlabel';
import { Select } from 'primeng/select';
import { SelectButton } from 'primeng/selectbutton';
import { Tag } from 'primeng/tag';
import { TranslocoPipe } from '@jsverse/transloco';
import { UserService } from '../user.service';
import { CompanyService } from '../../profile/company.service';
import { AuthService } from '../../auth/auth.service';
import { User } from '../../../shared/models/user';
import { Company } from '../../../shared/models/company';
import { UserRole } from '../../../shared/models/auth';
import { ConfirmDialogComponent } from '../../../shared/components/confirm-dialog/confirm-dialog';
import { BreakpointService } from '../../../shared/services/breakpoint.service';
import { NotificationService } from '../../../shared/services/notification.service';

const ROLE_LABELS: Record<UserRole, string> = {
  ADMIN: 'Administrateur',
  USER: 'Utilisateur',
  PLATFORM_ADMIN: 'Platform admin',
};

// Paramètres > Utilisateurs (PLATFORM_ADMIN only): every company's accounts,
// each with its company - and under the list, "Nouvel utilisateur" opens the
// form in a dialog, the company picked there. A platform admin's account is
// never deleted here (refused server-side too).
@Component({
  selector: 'app-user-list',
  standalone: true,
  imports: [
    TableModule, Menu, Button, Dialog, InputText, FloatLabel, Select, SelectButton, Tag,
    ReactiveFormsModule, TranslocoPipe, ConfirmDialogComponent,
  ],
  templateUrl: './user-list.html'
})
export class UserListComponent implements OnInit {

  private notifications = inject(NotificationService);
  private userService = inject(UserService);
  private companyService = inject(CompanyService);
  private authService = inject(AuthService);
  private fb = inject(FormBuilder);
  isMobile = inject(BreakpointService).isMobile;

  users = signal<User[]>([]);
  companies = signal<Company[]>([]);

  confirmVisible = signal(false);
  confirmMessage = signal('');

  private userPendingDelete: User | null = null;

  // Computed once, right when the ⋮ button is clicked - not as a live
  // [model]="getActions(user)" template expression, which Angular
  // re-evaluates on every change-detection cycle. That handed p-menu a
  // brand new array of brand new MenuItem objects (with their own command
  // closures) constantly, including mid-interaction - p-menu rebuilding its
  // own items right as/after you click one is why a first click seemed to
  // do nothing and a second one (once things had settled) actually worked.
  menuItems: MenuItem[] = [];

  // "Nouvel utilisateur" - the form in its dialog.
  formVisible = signal(false);
  formError = signal<string | null>(null);
  saving = signal(false);

  form = this.fb.nonNullable.group({
    company_id: [null as number | null, Validators.required],
    role: ['USER' as UserRole, Validators.required],
    firstname: ['', Validators.required],
    lastname: ['', Validators.required],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(8)]],
  });

  roleOptions = [
    { label: 'Utilisateur', value: 'USER' },
    { label: 'Administrateur', value: 'ADMIN' },
  ];

  ngOnInit(): void {
    this.loadUsers();
    this.companyService.getCompanies().subscribe({
      next: companies => this.companies.set(companies),
      error: err => this.notifications.error('user-list', err),
    });
  }

  roleLabel(user: User): string {
    return ROLE_LABELS[user.role] ?? user.role;
  }

  openActionsMenu(menu: Menu, event: Event, user: User): void {
    this.menuItems = this.getActions(user);
    menu.toggle(event);
  }

  private loadUsers(): void {
    this.userService.getUsers().subscribe({
      next: data => this.users.set(data),
      error: err => this.notifications.error('user-list', err),
    });
  }

  private getActions(user: User): MenuItem[] {
    return [{ label: 'Supprimer', command: () => this.deleteUser(user) }];
  }

  private deleteUser(user: User): void {
    this.userPendingDelete = user;
    this.confirmMessage.set(`Supprimer l'utilisateur ${user.first_name ?? ''} ${user.last_name ?? ''} (${user.email}) ?`);
    this.confirmVisible.set(true);
  }

  onDeleteConfirmed(): void {
    const user = this.userPendingDelete;
    if (!user) {
      return;
    }
    this.userPendingDelete = null;

    this.userService.deleteUser(user.id).subscribe({
      next: () => this.loadUsers(),
      error: err => this.notifications.error('user-list', err),
    });
  }

  // The company the platform admin is in (its own, or the one it's acting
  // as) picked by default.
  openForm(): void {
    this.form.reset({ company_id: this.authService.currentUser()?.company_id ?? null, role: 'USER' });
    this.formError.set(null);
    this.formVisible.set(true);
  }

  submit(): void {
    if (this.form.invalid) {
      // PrimeNG outlines an invalid field in red once it's dirty.
      this.form.markAllAsDirty();
      this.formError.set(this.form.controls.password.hasError('minlength')
        ? 'Le mot de passe doit faire au moins 8 caractères.'
        : 'Remplis les champs obligatoires (*).');
      return;
    }
    this.formError.set(null);
    this.saving.set(true);

    const { password, company_id, ...user } = this.form.getRawValue();
    this.userService.createUser({ ...user, company_id: company_id!, passwordHash: password }).subscribe({
      next: created => {
        this.saving.set(false);
        this.formVisible.set(false);
        this.loadUsers();
        this.notifications.success('notifications.userCreated', { email: created.email });
      },
      error: err => {
        this.saving.set(false);
        if (err instanceof HttpErrorResponse && err.status === 409) {
          this.formError.set('Cet e-mail a déjà un compte Docky.');
          return;
        }
        this.notifications.error('user-list', err);
      },
    });
  }

}
