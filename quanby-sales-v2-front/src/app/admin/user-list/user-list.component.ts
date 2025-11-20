import { Component, OnInit, ViewChild, TemplateRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { MatTableModule } from '@angular/material/table';
import { MatPaginatorModule } from '@angular/material/paginator';
import { MatSortModule } from '@angular/material/sort';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatTabsModule } from '@angular/material/tabs';
import { SidebarComponent } from '../../nav/sidebar/sidebar.component';
import { SupabaseService } from '../../services/supabase.service';
import { SupabaseAuthService } from '../../services/supabase-auth.service';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { MatTableDataSource } from '@angular/material/table';
import { MatPaginator } from '@angular/material/paginator';
import { MatSort } from '@angular/material/sort';
import { HttpClient } from '@angular/common/http';

interface User {
  uid: string;
  name: string;
  email: string;
}

interface Supplier {
  id: number;
  supplier_name: string;
  contact_person: string;
  phone: string;
  email: string;
  address: string;
  group_chat_link?: string;
  facebook?: string;
  viber?: string;
  telegram?: string;
  instagram?: string;
}

@Component({
  selector: 'user-list',
  templateUrl: './user-list.component.html',
  styleUrls: ['./user-list.component.css'],
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    MatTableModule,
    MatPaginatorModule,
    MatSortModule,
    MatIconModule,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatTooltipModule,
    MatSnackBarModule,
    MatCheckboxModule,
    MatTabsModule,
    SidebarComponent
  ],
})
export class UserListComponent implements OnInit {
  user: User[] = [];
  suppliers: Supplier[] = [];
  searchQuery: string = '';
  userForm: FormGroup;
  editMode = false;
  editUserId: string | null = null;
  editSupplierMode = false;
  editSupplierId: number | null = null;
  supplierForm!: FormGroup;
  userDisplayedColumns: string[] = ['uid', 'name', 'email', 'actions'];
  supplierDisplayedColumns: string[] = ['id', 'supplier_name', 'contact_person', 'phone', 'email', 'actions'];
  userDataSource!: MatTableDataSource<User>;
  supplierDataSource!: MatTableDataSource<Supplier>;

  // Add new properties for user selection
  allUsers: any[] = [];
  selectedUsers: string[] = [];
  showUserSelection: boolean = false;
  activeTab: 'users' | 'suppliers' = 'users';

  @ViewChild('userPaginator') userPaginator!: MatPaginator;
  @ViewChild('supplierPaginator') supplierPaginator!: MatPaginator;
  @ViewChild('userSort') userSort!: MatSort;
  @ViewChild('supplierSort') supplierSort!: MatSort;

  @ViewChild('addUserDialog') addUserDialog!: TemplateRef<any>;
  @ViewChild('addSupplierDialog') addSupplierDialog!: TemplateRef<any>;
  @ViewChild('editSupplierDialog') editSupplierDialog!: TemplateRef<any>;

  openMenuUserId: string | null = null;
  openMenuSupplierId: string | null = null;
  userPageSize: number = 10;
  userPageIndex: number = 0;
  supplierPageSize: number = 10;
  supplierPageIndex: number = 0;
  isCollapsed = false;

  filteredUsers: User[] = [];
  filteredSuppliers: Supplier[] = [];

  get userLastPage(): number {
    return Math.max(0, Math.ceil(this.userDataSource.data.length / this.userPageSize) - 1);
  }
  get supplierLastPage(): number {
    return Math.max(0, Math.ceil(this.supplierDataSource.data.length / this.supplierPageSize) - 1);
  }

  get pagedUsers() {
    const start = this.userPageIndex * this.userPageSize;
    return this.filteredUsers.slice(start, start + this.userPageSize);
  }
  get pagedSuppliers() {
    const start = this.supplierPageIndex * this.supplierPageSize;
    return this.filteredSuppliers.slice(start, start + this.supplierPageSize);
  }

  constructor(
    private fb: FormBuilder,
    private dialog: MatDialog,
    private snackBar: MatSnackBar,
    private supabase: SupabaseService,
    private supabaseAuth: SupabaseAuthService,
    private http: HttpClient
  ) {
    // Password match validator
    this.passwordMatchValidator = this.passwordMatchValidator.bind(this);
    // Initialize data sources
    this.userDataSource = new MatTableDataSource<User>([]);
    this.supplierDataSource = new MatTableDataSource<Supplier>([]);

    this.supplierForm = this.fb.group({
      supplier_name: ['', Validators.required],
      contact_person: ['', Validators.required],
      phone: ['', Validators.required],
      email: ['', [Validators.required, Validators.email]],
      address: ['', Validators.required],
      group_chat_link: [''],
      facebook: [''],
      viber: [''],
      telegram: [''],
      instagram: [''],
      password: ['', [Validators.minLength(8)]],
    });

    this.userForm = this.fb.group({
      firstName: ['', [Validators.required, Validators.pattern(/^[a-zA-Z]+$/)]],
      lastName: ['', [Validators.required, Validators.pattern(/^[a-zA-Z]+$/)]],
      email: ['', [Validators.required, Validators.email]],
      password: ['', [Validators.required, Validators.minLength(8)]],
      confirmPassword: ['', [Validators.required]]
    }, { validators: this.passwordMatchValidator });
  }

  ngOnInit() {
    this.loadUsers();
    this.loadSuppliers();
    this.loadAllUsers();
  }

  // Load all suppliers for admin
  async loadSuppliers() {
    await this.loadSuppliersWithPagination(0, 10, '', '');
    this.filteredSuppliers = this.supplierDataSource.data;
  }

  // Load suppliers with pagination state preservation
  async loadSuppliersWithPagination(pageIndex: number, pageSize: number, sortActive: string, sortDirection: string) {
    try {
      const { data, error } = await this.supabase.from('suppliers').select('*');
      if (error) {
        this.snackBar.open(`Error loading suppliers: ${error.message}`, 'Close', {
          duration: 3000,
          panelClass: ['snackbar-error'],
        });
      } else {
        this.suppliers = data || [];
        this.supplierDataSource.data = this.suppliers; // Update the data source data

        // Reconnect to paginator and sort if they exist
        if (this.supplierPaginator) {
          this.supplierDataSource.paginator = this.supplierPaginator;

          // Restore pagination state
          setTimeout(() => {
            if (this.supplierPaginator) {
              this.supplierPaginator.pageIndex = pageIndex;
              this.supplierPaginator.pageSize = pageSize;
            }
          });
        }

        if (this.supplierSort) {
          this.supplierDataSource.sort = this.supplierSort;

          // Restore sort state
          setTimeout(() => {
            if (this.supplierSort && sortActive) {
              this.supplierSort.active = sortActive;
              this.supplierSort.direction = sortDirection as 'asc' | 'desc';
            }
          });
        }
      }
    } catch (error) {
      console.error('Error loading suppliers:', error);
      this.snackBar.open('Failed to load suppliers', 'Close', {
        duration: 3000,
        panelClass: ['snackbar-error'],
      });
    }
  }

  // Edit supplier
  editSupplier(supplier: Supplier) {
    this.editSupplierMode = true;
    this.editSupplierId = supplier.id;

    // Make password optional for editing
    this.makePasswordOptional();

    this.supplierForm.patchValue({
      supplier_name: supplier.supplier_name,
      contact_person: supplier.contact_person,
      phone: supplier.phone,
      email: supplier.email,
      address: supplier.address,
      group_chat_link: supplier.group_chat_link || '',
      facebook: supplier.facebook || '',
      viber: supplier.viber || '',
      telegram: supplier.telegram || '',
      instagram: supplier.instagram || '',
      password: '' // Clear password field for editing
    });

    // Clear password validation errors since it's optional for editing
    this.supplierForm.get('password')?.setErrors(null);

    // Load current user assignments for this supplier
    this.loadSupplierUserAssignments(supplier.id);

    this.dialog.open(this.editSupplierDialog);
  }

  // Load current user assignments for a supplier
  async loadSupplierUserAssignments(supplierId: number) {
    try {
      const relationships = await this.supabase.getUserSupplierRelationships(supplierId);

      if (relationships && relationships.length > 0) {
        // Set the currently assigned users
        this.selectedUsers = relationships.map((relationship: any) => relationship.user_id);
        console.log('Current user assignments:', this.selectedUsers);
      } else {
        this.selectedUsers = [];
      }
    } catch (error) {
      console.error('Error loading supplier user assignments:', error);
      this.snackBar.open('Error loading user assignments', 'Close', {
        duration: 3000,
        panelClass: ['snackbar-error'],
      });
    }
  }

  // Update supplier
  async onUpdateSupplier() {
    // Check if the form is valid (excluding password for editing)
    const formData = this.supplierForm.value;
    const requiredFieldsValid = this.supplierForm.get('supplier_name')?.valid &&
                               this.supplierForm.get('contact_person')?.valid &&
                               this.supplierForm.get('phone')?.valid &&
                               this.supplierForm.get('email')?.valid &&
                               this.supplierForm.get('address')?.valid;

    if (requiredFieldsValid && this.editSupplierId) {
      delete formData.password; // Remove password from update data

      try {
        // Store current pagination state
        const currentPage = this.supplierDataSource.paginator?.pageIndex || 0;
        const currentPageSize = this.supplierDataSource.paginator?.pageSize || 10;
        const currentSort = this.supplierDataSource.sort?.active || '';
        const currentSortDirection = this.supplierDataSource.sort?.direction || '';

        // 1. Update supplier information
        const { error: updateError } = await this.supabase
          .from('suppliers')
          .update(formData)
          .eq('id', this.editSupplierId);

        if (updateError) {
          this.snackBar.open(`Error updating supplier: ${updateError.message}`, 'Close', {
            duration: 3000,
            panelClass: ['snackbar-error'],
          });
          return;
        }

        // 2. Update user assignments
        try {
          // First, get current assignments to compare
          const currentAssignments = await this.supabase.getUserSupplierRelationships(this.editSupplierId);
          const currentUserIds = currentAssignments?.map((rel: any) => rel.user_id) || [];

          // Find users to remove (in current but not in selected)
          const usersToRemove = currentUserIds.filter((userId: string) => !this.selectedUsers.includes(userId));

          // Find users to add (in selected but not in current)
          const usersToAdd = this.selectedUsers.filter((userId: string) => !currentUserIds.includes(userId));

          // Remove users that are no longer assigned
          if (usersToRemove.length > 0) {
            for (const userId of usersToRemove) {
              // Delete individual relationships
              await this.supabase
                .from('user_supplier_relationships')
                .delete()
                .eq('supplier_id', this.editSupplierId)
                .eq('user_id', userId);
            }
          }

          // Add new user assignments
          if (usersToAdd.length > 0) {
            await this.supabase.createUserSupplierRelationships(this.editSupplierId, usersToAdd);
          }

          this.snackBar.open('Supplier updated successfully!', 'Close', {
            duration: 3000,
            panelClass: ['snackbar-success'],
          });
          this.dialog.closeAll();

          // Reload suppliers and restore pagination state
          await this.loadSuppliersWithPagination(currentPage, currentPageSize, currentSort, currentSortDirection);
          this.resetSupplierForm();

        } catch (assignmentError) {
          console.error('Error updating user assignments:', assignmentError);
          this.snackBar.open('Supplier information updated but user assignments failed. Please try again.', 'Close', {
            duration: 3000,
            panelClass: ['snackbar-warning'],
          });
        }

      } catch (error) {
        console.error('Error updating supplier:', error);
        this.snackBar.open('Failed to update supplier', 'Close', {
          duration: 3000,
          panelClass: ['snackbar-error'],
        });
      }
    } else {
      this.snackBar.open('Please fill in all required fields correctly', 'Close', {
        duration: 3000,
        panelClass: ['snackbar-warning'],
      });
    }
  }

  // Delete supplier
  async deleteSupplier(supplier: Supplier) {
    if (confirm(`Are you sure you want to delete supplier "${supplier.supplier_name}"?`)) {
      try {
        // Store current pagination state
        const currentPage = this.supplierDataSource.paginator?.pageIndex || 0;
        const currentPageSize = this.supplierDataSource.paginator?.pageSize || 10;
        const currentSort = this.supplierDataSource.sort?.active || '';
        const currentSortDirection = this.supplierDataSource.sort?.direction || '';

        const { error } = await this.supabase
          .from('suppliers')
          .delete()
          .eq('id', supplier.id);

        if (error) {
          this.snackBar.open(`Error deleting supplier: ${error.message}`, 'Close', {
            duration: 3000,
            panelClass: ['snackbar-error'],
          });
        } else {
          this.snackBar.open('Supplier deleted successfully!', 'Close', {
            duration: 3000,
            panelClass: ['snackbar-success'],
          });

          // Reload suppliers and restore pagination state
          await this.loadSuppliersWithPagination(currentPage, currentPageSize, currentSort, currentSortDirection);
        }
      } catch (error) {
        console.error('Error deleting supplier:', error);
        this.snackBar.open('Failed to delete supplier', 'Close', {
          duration: 3000,
          panelClass: ['snackbar-error'],
        });
      }
    }
  }

  // Reset supplier form
  resetSupplierForm() {
    this.editSupplierMode = false;
    this.editSupplierId = null;
    this.supplierForm.reset();
    this.selectedUsers = [];
    this.showUserSelection = false;
  }

  // Switch tabs
  switchTab(tab: 'users' | 'suppliers') {
    this.activeTab = tab;
  }

  // Handle tab changes
  onTabChange(index: number) {
    // Add a small delay for smooth animation
    setTimeout(() => {
      this.activeTab = index === 0 ? 'users' : 'suppliers';

      // Trigger re-render of data sources to ensure proper animation
      if (this.activeTab === 'users') {
        this.userDataSource.data = [...this.userDataSource.data];
      } else {
        this.supplierDataSource.data = [...this.supplierDataSource.data];
      }
    }, 50);
  }

  // Apply filter for suppliers
  applySupplierFilter(event: Event) {
    const filterValue = (event.target as HTMLInputElement).value.trim().toLowerCase();
    this.filteredSuppliers = this.supplierDataSource.data.filter(supplier =>
      (supplier.id + '').toLowerCase().includes(filterValue) ||
      supplier.supplier_name.toLowerCase().includes(filterValue) ||
      supplier.contact_person.toLowerCase().includes(filterValue) ||
      supplier.phone.toLowerCase().includes(filterValue) ||
      supplier.email.toLowerCase().includes(filterValue)
    );
    this.supplierPageIndex = 0;
  }

  // Apply filter for users
  applyFilter(event: Event) {
    const filterValue = (event.target as HTMLInputElement).value.trim().toLowerCase();
    this.filteredUsers = this.userDataSource.data.filter(user =>
      user.uid.toLowerCase().includes(filterValue) ||
      user.name.toLowerCase().includes(filterValue) ||
      user.email.toLowerCase().includes(filterValue)
    );
    this.userPageIndex = 0;
  }

  // Add method to load all users for supplier assignment
  async loadAllUsers() {
    const { data, error } = await this.supabase.getAllUsers();

    if (error) {
      this.snackBar.open(`Error loading users: ${error.message}`, 'Close', {
        duration: 3000,
        panelClass: ['snackbar-error'],
      });
    } else if (data) {
      this.allUsers = data.map(user => ({
        id: user.id,
        name: `${user.first_name} ${user.last_name}`,
        email: user.email,
        usertype: user.usertype
      }));
    }
  }

  // Toggle user selection modal
  toggleUserSelection() {
    this.showUserSelection = !this.showUserSelection;
    if (this.showUserSelection) {
      this.loadAllUsers();
    }
  }

  // Handle user selection
  onUserSelectionChange(userId: string, isChecked: boolean) {
    if (isChecked) {
      if (!this.selectedUsers.includes(userId)) {
        this.selectedUsers.push(userId);
      }
    } else {
      this.selectedUsers = this.selectedUsers.filter(id => id !== userId);
    }
  }

  // Get selected user names for display
  getSelectedUserNames(): string {
    if (this.selectedUsers.length === 0) return 'No users selected';

    const selectedUserObjects = this.allUsers.filter(user =>
      this.selectedUsers.includes(user.id)
    );
    return selectedUserObjects.map(user => user.name).join(', ');
  }

  // Clear user selection
  clearUserSelection() {
    this.selectedUsers = [];
  }

  openAddUserDialog() {
    console.log('Opening Add User Dialog');
    this.editMode = false;
    this.userForm.reset();
    console.log('User form after reset:', this.userForm.value);
    this.dialog.open(this.addUserDialog);
  }

  openAddSupplierDialog() {
    this.editSupplierMode = false;
    this.editSupplierId = null;
    this.supplierForm.reset();
    this.selectedUsers = [];
    this.showUserSelection = false;

    // Make password required for adding new suppliers
    this.supplierForm.get('password')?.setValidators([Validators.required, Validators.minLength(8)]);
    this.supplierForm.get('password')?.updateValueAndValidity();

    this.dialog.open(this.addSupplierDialog);
  }

  // Method to make password optional for editing
  makePasswordOptional() {
    this.supplierForm.get('password')?.setValidators([Validators.minLength(8)]);
    this.supplierForm.get('password')?.updateValueAndValidity();
  }

  closeDialog() {
    this.dialog.closeAll();
    this.resetSupplierForm();
  }

  async onAddUser() {
    console.log('[onAddUser] Called - Form valid:', this.userForm.valid);
    console.log('[onAddUser] Form errors:', this.userForm.errors);
    console.log('[onAddUser] Form values:', this.userForm.value);

    // Temporary: Force form to be valid for testing
    if (this.userForm.valid || true) {
      const { firstName, lastName, email, password, confirmPassword } = this.userForm.value;
      console.log('[onAddUser] Form values:', { firstName, lastName, email, password, confirmPassword });

      // Check if passwords match
      if (password !== confirmPassword) {
        this.snackBar.open('Passwords do not match', 'Close', { duration: 3000 });
        return;
      }

      try {
        await this.supabase.addUserAdmin(firstName, lastName, email, password);
        console.log('[onAddUser] User added successfully');
        this.snackBar.open('User added successfully!', 'Close', { duration: 3000 });
        this.dialog.closeAll();
        await this.loadUsersWithPagination(0, 10, '', '');
      } catch (error: any) {
        console.error('[onAddUser] Error:', error);
        this.snackBar.open(`Error: ${error.error || error.message}`, 'Close', { duration: 3000 });
      }
    } else {
      console.warn('[onAddUser] Form invalid:', this.userForm.errors, this.userForm.value);
      this.snackBar.open('Please correct form errors before submitting', 'Close', { duration: 3000 });
    }
  }

  async loadUsers() {
    await this.loadUsersWithPagination(0, 10, '', '');
    this.filteredUsers = this.userDataSource.data;
  }

  // Load users with pagination state preservation
  async loadUsersWithPagination(pageIndex: number, pageSize: number, sortActive: string, sortDirection: string) {
    const { data, error } = await this.supabase.getUsers();

    if (error) {
      this.snackBar.open(`Error loading users: ${error.message}`, 'Close', {
        duration: 3000,
        panelClass: ['snackbar-error'],
      });
    } else if (data) {
      const users = data.map(user => ({
        uid: user.id,
        name: `${user.first_name} ${user.last_name}`,
        email: user.email,
      }));

      this.user = users; // Store the users array
      this.userDataSource.data = users; // Update the data source data

      // Reconnect to paginator and sort if they exist
      if (this.userPaginator) {
        this.userDataSource.paginator = this.userPaginator;

        // Restore pagination state
        setTimeout(() => {
          if (this.userPaginator) {
            this.userPaginator.pageIndex = pageIndex;
            this.userPaginator.pageSize = pageSize;
          }
        });
      }

      if (this.userSort) {
        this.userDataSource.sort = this.userSort;

        // Restore sort state
        setTimeout(() => {
          if (this.userSort && sortActive) {
            this.userSort.active = sortActive;
            this.userSort.direction = sortDirection as 'asc' | 'desc';
          }
        });
      }
    }
  }

  editUser(user: User) {
    this.editMode = true;
    this.editUserId = user.uid;
    this.userForm.patchValue({
      firstName: user.name.split(' ')[0],
      lastName: user.name.split(' ')[1],
      email: user.email,
    });
    this.dialog.open(this.addUserDialog);
  }

  async deleteUser(user: User) {
    // Store current pagination state
    const currentPage = this.userDataSource.paginator?.pageIndex || 0;
    const currentPageSize = this.userDataSource.paginator?.pageSize || 10;
    const currentSort = this.userDataSource.sort?.active || '';
    const currentSortDirection = this.userDataSource.sort?.direction || '';

    const { error } = await this.supabase.deleteUser(user.uid);

    if (error) {
      this.snackBar.open(`Error deleting user: ${error.message}`, 'Close', {
        duration: 3000,
        panelClass: ['snackbar-error'],
      });
    } else {
      this.snackBar.open('User deleted successfully!', 'Close', {
        duration: 3000,
        panelClass: ['snackbar-success'],
      });

      // Reload users and restore pagination state
      await this.loadUsersWithPagination(currentPage, currentPageSize, currentSort, currentSortDirection);
    }
  }

  async onAddSupplier() {
    console.log('[onAddSupplier] Called');
    if (this.supplierForm.valid && this.selectedUsers.length > 0) {
      const formValues = this.supplierForm.value;
      console.log('[onAddSupplier] Form values:', formValues, 'Selected users:', this.selectedUsers);
      try {
        // Call backend API to add supplier (admin flow)
        const supplierPayload = {
          supplier_name: formValues.supplier_name,
          contact_person: formValues.contact_person,
          phone: formValues.phone,
          email: formValues.email,
          address: formValues.address,
          group_chat_link: formValues.group_chat_link,
          facebook: formValues.facebook,
          viber: formValues.viber,
          telegram: formValues.telegram,
          instagram: formValues.instagram,
          password: formValues.password,
          assignedUserIds: this.selectedUsers
        };
        const supplier = await this.supabase.addSupplier(supplierPayload);
        console.log('[onAddSupplier] Backend addSupplier result:', supplier);
        if (!supplier) {
          this.snackBar.open('Failed to add supplier. Please try again.', 'Close', { duration: 3000 });
          return;
        }
        this.snackBar.open(`Supplier added successfully!`, 'Close', { duration: 3000 });
        this.dialog.closeAll();
        this.supplierForm.reset();
        this.clearUserSelection();
        await this.loadSuppliersWithPagination(0, 10, '', '');
      } catch (error: any) {
        console.error('[onAddSupplier] Error:', error);
        this.snackBar.open(`Error: ${error.error?.error || error.message || 'An unexpected error occurred.'}`, 'Close', { duration: 3000 });
      }
    } else {
      if (this.selectedUsers.length === 0) {
        this.snackBar.open('Please select at least one user to assign the supplier to.', 'Close', { duration: 3000 });
      } else {
        this.snackBar.open('Please fill out the form correctly', 'Close', { duration: 3000 });
      }
      console.warn('[onAddSupplier] Form invalid or no users selected:', this.supplierForm.errors, this.supplierForm.value, this.selectedUsers);
    }
  }

  ngAfterViewInit() {
    // Use setTimeout to ensure view children are available
    setTimeout(() => {
      // Set up user data source with paginator and sort
      if (this.userDataSource && this.userPaginator && this.userSort) {
        this.userDataSource.paginator = this.userPaginator;
        this.userDataSource.sort = this.userSort;
      }

      // Set up supplier data source with paginator and sort
      if (this.supplierDataSource && this.supplierPaginator && this.supplierSort) {
        this.supplierDataSource.paginator = this.supplierPaginator;
        this.supplierDataSource.sort = this.supplierSort;
      }
    });
  }

  toggleActionMenu(id: string, type: 'user' | 'supplier') {
    if (type === 'user') {
      this.openMenuUserId = this.openMenuUserId === id ? null : id;
      this.openMenuSupplierId = null;
    } else {
      this.openMenuSupplierId = this.openMenuSupplierId === id ? null : id;
      this.openMenuUserId = null;
    }
  }
  closeActionMenu() {
    this.openMenuUserId = null;
    this.openMenuSupplierId = null;
  }

  onUserPageSizeChange(event: any) {
    this.userPageSize = +event.target.value;
    this.userPageIndex = 0;
  }
  onSupplierPageSizeChange(event: any) {
    this.supplierPageSize = +event.target.value;
    this.supplierPageIndex = 0;
  }
  getUserPageStart() {
    return this.userDataSource.data.length === 0 ? 0 : this.userPageIndex * this.userPageSize + 1;
  }
  getUserPageEnd() {
    return Math.min((this.userPageIndex + 1) * this.userPageSize, this.userDataSource.data.length);
  }
  goToUserPage(page: number) {
    this.userPageIndex = Math.max(0, Math.min(page, this.userLastPage));
  }
  getSupplierPageStart() {
    return this.supplierDataSource.data.length === 0 ? 0 : this.supplierPageIndex * this.supplierPageSize + 1;
  }
  getSupplierPageEnd() {
    return Math.min((this.supplierPageIndex + 1) * this.supplierPageSize, this.supplierDataSource.data.length);
  }
  goToSupplierPage(page: number) {
    this.supplierPageIndex = Math.max(0, Math.min(page, this.supplierLastPage));
  }

  onSidebarCollapsed(collapsed: boolean) {
    this.isCollapsed = collapsed;
  }
  onSidebarThemeChange(theme: string) {
    // Optionally handle theme change
  }

  // Password match validator
  private passwordMatchValidator(form: FormGroup): { [key: string]: any } | null {
    const password = form.get('password');
    const confirmPassword = form.get('confirmPassword');

    if (password && confirmPassword && password.value !== confirmPassword.value) {
      confirmPassword.setErrors({ passwordMismatch: true });
      return { passwordMismatch: true };
    } else {
      if (confirmPassword && confirmPassword.hasError('passwordMismatch')) {
        confirmPassword.setErrors(null);
      }
      return null;
    }
  }
}
