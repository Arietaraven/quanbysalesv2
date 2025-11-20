import { Component, OnInit, ViewChild, TemplateRef, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatTableModule, MatTableDataSource } from '@angular/material/table';
import { MatPaginatorModule, MatPaginator } from '@angular/material/paginator';
import { MatSortModule, MatSort } from '@angular/material/sort';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatTooltipModule } from '@angular/material/tooltip';
import { SidebarComponent } from '../../nav/sidebar/sidebar.component';
import { SupabaseSupplierService } from '../../services/supabase_supplier.service';
import { SupabaseService } from '../../services/supabase.service';
import { Router, RouterLink } from '@angular/router';
import { MatDividerModule } from '@angular/material/divider';
import { BreadcrumbComponent } from '../../breadcrumb/breadcrumb.component';
import { DialogModule } from 'primeng/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';

@Component({
  selector: 'app-supplier-list',
  templateUrl: './supplier-list.component.html',
  styleUrls: ['./supplier-list.component.css'],
  standalone: true,
  imports: [
    CommonModule,
    SidebarComponent,
    BreadcrumbComponent,
    FormsModule,
    ReactiveFormsModule,
    MatDialogModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatDividerModule,
    MatTableModule,
    MatPaginatorModule,
    MatSortModule,
    MatIconModule,
    MatMenuModule,
    MatTooltipModule,
    RouterLink,
    DialogModule
  ],
})
export class SupplierListComponent implements OnInit {
  suppliers: any[] = [];
  currentUserSuppliers: any[] = [];
  allSuppliers: any[] = [];
  filteredSuppliers: any[] = [];
  searchQuery: string = '';
  supplierForm: FormGroup;
  currentPage: number = 1;
  itemsPerPage: number = 10;
  totalPages: number = 1;
  editingSupplier: any = null;
  isLoading: boolean = true;
  isCollapsed = false;
  currentUser: any = null;
  activeTab: 'current' | 'all' = 'current'; // Track which tab is active
  showAddDialog: boolean = false;
  showDeleteDialog: boolean = false;
  currentTheme: string = 'light'; // Add theme property

  displayedColumns: string[] = ['number', 'supplier_name', 'contact_person', 'phone', 'email', 'status', 'actions'];
  dataSource: MatTableDataSource<any> = new MatTableDataSource<any>([]); // Explicitly type as any

  @ViewChild('addSupplierDialog') addSupplierDialog!: TemplateRef<any>;
  @ViewChild('deleteDialog') deleteDialog!: TemplateRef<any>;
  @ViewChild(MatPaginator) paginator!: MatPaginator;
  @ViewChild(MatSort) sort!: MatSort;
  private supplierToDelete: number | null = null;
    openMenuSupplierId: number | null = null;

  rows: number = 10;
  pageIndex: number = 0;

  constructor(
    private fb: FormBuilder,
    private mainSupabaseService: SupabaseService,
    private router: Router,
    private cdRef: ChangeDetectorRef,
    private snackBar: MatSnackBar // <-- Inject MatSnackBar
  ) {
    this.supplierForm = this.fb.group({
      supplier_name: ['', Validators.required],
      contact_person: ['', Validators.required],
      phone: ['', Validators.required],
      email: ['', [Validators.required, Validators.email]],
      address: ['', Validators.required],
      status: ['active'],
      facebook: [''],
      viber: [''],
      telegram: [''],
      instagram: ['']
    });
  }

  async ngOnInit(): Promise<void> {
        document.addEventListener('click', this.handleDocumentClick);

    this.initializeTheme();
    try {
      this.currentUser = await this.mainSupabaseService.getCurrentUser();
      if (this.currentUser) {
        await this.fetchSuppliers();
      } else {
        // User not authenticated - don't fetch data
        console.log('User not authenticated, skipping suppliers fetch');
      }
    } catch (error) {
      console.error('Error in ngOnInit:', error);
    } finally {
      this.isLoading = false;
    }
  }

  ngOnDestroy() {
  document.removeEventListener('click', this.handleDocumentClick);
}

handleDocumentClick = (event: any) => {
  if (!event.target.closest('.action-menu-wrapper')) {
    this.closeActionMenu();
  }
};

toggleActionMenu(supplierId: number) {
  this.openMenuSupplierId = this.openMenuSupplierId === supplierId ? null : supplierId;
  this.updateTableOverflow();
}

closeActionMenu() {
  if (this.openMenuSupplierId !== null) {
    this.openMenuSupplierId = null;
    this.updateTableOverflow();
  }
}

private updateTableOverflow(): void {
  const container = document.querySelector('app-supplier-list .modern-table-container');
  if (container) {
    if (this.openMenuSupplierId !== null) {
      (container as HTMLElement).style.overflowX = 'visible';
    } else {
      (container as HTMLElement).style.overflowX = 'auto';
    }
  }
}

  // Initialize theme
  private initializeTheme() {
    const savedTheme = localStorage.getItem('theme');
    if (savedTheme) {
      this.currentTheme = savedTheme;
    } else {
      this.currentTheme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    this.applyTheme();
  }

  // Apply theme
  private applyTheme() {
    document.documentElement.setAttribute('data-theme', this.currentTheme);
  }

  // Handle theme changes from sidebar
  onThemeChange(theme: string) {
    this.currentTheme = theme;
    this.applyTheme();
  }

  // Fetch suppliers assigned to the current user
  async fetchCurrentUserSuppliers(): Promise<void> {
    try {
      const relationships = await this.mainSupabaseService.getUserSupplierRelationships(undefined, this.currentUser.id);

      // Extract supplier IDs from relationships
      const supplierIds = relationships.map(rel => rel.supplier_id);

      if (supplierIds.length > 0) {
        // Fetch supplier details for each ID
        const { data, error } = await this.mainSupabaseService.from('suppliers')
          .select('id, supplier_name, contact_person, phone, email, address, status')
          .in('id', supplierIds);

        if (error) {
          console.error('Error fetching current user suppliers:', error);
          this.currentUserSuppliers = [];
        } else {
          this.currentUserSuppliers = data || [];
        }
      } else {
        this.currentUserSuppliers = [];
      }
    } catch (error) {
      console.error('Error fetching current user suppliers:', error);
      this.currentUserSuppliers = [];
    }
  }

  // Fetch all suppliers
  async fetchAllSuppliers(): Promise<void> {
    this.isLoading = true;
    try {
      this.allSuppliers = await this.mainSupabaseService.getSuppliers();
      this.filteredSuppliers = [...this.allSuppliers];
      this.updateDataSource();
    } catch (error) {
      console.error('Error loading suppliers:', error);
      this.allSuppliers = [];
      this.filteredSuppliers = [];
    } finally {
      this.isLoading = false;
    }
  }

  // Update data source based on active tab
  updateDataSource(): void {
    if (this.activeTab === 'current') {
      this.suppliers = this.currentUserSuppliers;
    } else {
      this.suppliers = this.allSuppliers;
    }

    this.dataSource = new MatTableDataSource(this.suppliers);
    this.dataSource.paginator = this.paginator;
    this.dataSource.sort = this.sort;

    // Custom filter predicate
    this.dataSource.filterPredicate = (data: any, filter: string) => {
      const searchStr = (data.supplier_name + data.contact_person + data.phone + data.email).toLowerCase();
      return searchStr.indexOf(filter.toLowerCase()) !== -1;
    };
  }

  // Switch between current user suppliers and all suppliers
  switchTab(tab: 'current' | 'all'): void {
    // Add a small delay for smooth animation
    setTimeout(() => {
      this.activeTab = tab;
      this.updateDataSource();
      this.filterSuppliers(); // Reapply current filter

      // Trigger re-render of data source to ensure proper animation
      this.dataSource.data = [...this.dataSource.data];
    }, 100);
  }

  // Get the current tab label
  getCurrentTabLabel(): string {
    return this.activeTab === 'current' ? 'Current Supplier' : 'All Suppliers';
  }

  // Get the count for each tab
  getCurrentSupplierCount(): number {
    return this.currentUserSuppliers.length;
  }

  getAllSupplierCount(): number {
    return this.allSuppliers.length;
  }

  // Get active supplier count
  getActiveSupplierCount(): number {
    return this.dataSource.data.filter(supplier => supplier.status === 'active').length;
  }

  async fetchSuppliers(): Promise<void> {
    try {
      this.isLoading = true;
      await this.fetchAllSuppliers();
      await this.fetchCurrentUserSuppliers();
      this.updateDataSource();
    } catch (error) {
      alert('Failed to load supplier list. Please try again.');
    } finally {
      setTimeout(() => {
        this.isLoading = false;
      }, 1000);
    }
  }

  // Update ngAfterViewInit
  ngAfterViewInit() {
    this.dataSource.paginator = this.paginator;
    this.dataSource.sort = this.sort;
  }

  // Update filterSuppliers method
  filterSuppliers(): void {
    this.dataSource.filter = this.searchQuery.trim().toLowerCase();
    if (this.dataSource.paginator) {
      this.dataSource.paginator.firstPage();
    }
  }

  editSupplier(supplier: any): void {
    this.editingSupplier = supplier;
    this.supplierForm.patchValue(supplier);
    this.showAddDialog = true;
  }

  confirmDelete(id: number): void {
    this.supplierToDelete = id;
    this.showDeleteDialog = true;
  }

  closeDeleteDialog(): void {
    this.showDeleteDialog = false;
    this.supplierToDelete = null;
  }

  async deleteSupplier(): Promise<void> {
    if (this.supplierToDelete === null) {  // Fixed missing parenthesis
      return;
    }

    try {
      await this.mainSupabaseService.deleteSupplier(this.supplierToDelete);
      await this.fetchSuppliers();
      this.showDeleteDialog = false;
    } catch (error) {
      console.error('Error deleting supplier:', error);
    } finally {
      this.supplierToDelete = null;
    }
  }

  previousPage(): void {
    if (this.currentPage > 1) {
      this.currentPage--;
    }
  }

  nextPage(): void {
    if (this.currentPage < this.totalPages) {
      this.currentPage++;
    }
  }

  openAddSupplierDialog(): void {
    this.editingSupplier = null;
    this.supplierForm.reset({
      status: 'active'
    });
    this.showAddDialog = true;
  }

  closeDialog(): void {
    this.showAddDialog = false;
  }

  async onSubmit(): Promise<void> {
    if (this.supplierForm.invalid) {
      alert('Please fill in all required fields.');
      return;
    }

    try {
      if (this.editingSupplier) {
        await this.mainSupabaseService.updateSupplier(this.editingSupplier.id, this.supplierForm.value);
      } else {
        // Add current user as assigned user
        const payload = {
          ...this.supplierForm.value,
          assignedUserIds: [this.currentUser.id]
        };
        await this.mainSupabaseService.addSupplier(payload);
        this.snackBar.open('Supplier added successfully!', 'Close', {
          duration: 3000,
          horizontalPosition: 'right',
          verticalPosition: 'top',
          panelClass: ['success-snackbar']
        });
      }
      this.showAddDialog = false;
      await this.fetchSuppliers();
    } catch (error) {
      console.error('Error saving supplier:', error);
    }
  }

  get totalSuppliers(): number {
    return this.dataSource.data.length;
  }

  get lastPage(): number {
    return Math.max(Math.ceil(this.totalSuppliers / this.rows) - 1, 0);
  }

  get paginatedData(): any[] {
    const startIndex = this.pageIndex * this.rows;
    const endIndex = startIndex + this.rows;
    return this.dataSource.data.slice(startIndex, endIndex);
  }

  onCustomPageSizeChange(event: Event) {
    this.rows = +(event.target as HTMLSelectElement).value;
    this.pageIndex = 0;
  }

  goToPage(page: number) {
    this.pageIndex = Math.max(0, Math.min(page, this.lastPage));
  }

  getPageStart(): number {
    return this.totalSuppliers === 0 ? 0 : this.pageIndex * this.rows + 1;
  }

  getPageEnd(): number {
    return Math.min((this.pageIndex + 1) * this.rows, this.totalSuppliers);
  }

  // Add this method to handle sidebar collapse
  onSidebarCollapsed(collapsed: boolean): void {
    this.isCollapsed = collapsed;
    this.cdRef.detectChanges();
  }
}
