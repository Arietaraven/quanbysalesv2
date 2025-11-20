import { TableModule } from 'primeng/table';
import { NgFor, NgIf, CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { SupabaseAuthService } from '../../services/supabase-auth.service';
import { SupabaseSupplierService } from '../../services/supabase_supplier.service';
import { SidebarComponent } from "../../nav/sidebar/sidebar.component";
import { FormsModule } from '@angular/forms'; // Add this import
import { HttpClient } from '@angular/common/http';
import { MatDialog } from '@angular/material/dialog';
import { AddEquipmentComponent } from '../add-equipment/add-equipment.component';

interface Supplier {
  id: number;
  supplier_name: string;
  contact_person: string;
  phone: string;
  email: string;
  address: string;
  group_chat_link: string;
  user_id: string;
  facebook?: string;    // <-- New
  viber?: string;      // <-- New
  telegram?: string;   // <-- New
  instagram?: string;  // <-- New
  rating?: number;   // <-- New
}

interface EquipmentItem {
  brand: string;
  model: string;
  supplier_cost: number;
  product_images: string[];
  category?: string; // Optional property for category
  stock?: number; // Optional property for stock
  description?: string; // Optional property for description
  is_package?: boolean; // Optional property for package status
  name?: string; // Optional property for name
}

@Component({
  standalone: true,
  imports: [NgFor, NgIf, CommonModule, SidebarComponent, TableModule, FormsModule],
  selector: 'app-supplier-profile',
  templateUrl: './supplier-profile.component.html',
  styleUrls: ['./supplier-profile.component.css'],
})
export class SupplierProfileComponent implements OnInit {
  supplier: Supplier | null = null;
  supplierItems: EquipmentItem[] = [];
  filteredItems: EquipmentItem[] = [];
  uniqueBrands: string[] = [];
  selectedBrand: string | null = null;
  productSearchQuery: string = '';
  isCollapsed = false;
  loading: boolean = true;

  // Pagination state
  currentPage: number = 1;
  rowsPerPage: number = 10;
  rowsPerPageOptions: number[] = [5, 10, 25, 50];

  // Inline edit state
  editMode: boolean = false;
  supplierEdit: Partial<Supplier> = {};
  saving: boolean = false;
  errorMsg: string = '';
  equipmentView: 'individual' | 'package' = 'individual';
  sortField: string = 'name';
  sortOrder: number = 1;

  constructor(
    private route: ActivatedRoute,
    private supabaseService: SupabaseSupplierService,
    private authService: SupabaseAuthService,
    private router: Router,
    private http: HttpClient, // <-- Add this
    private dialog: MatDialog // <-- Use MatDialog
  ) {}

  ngOnInit(): void {
    // Check authentication using backend
    this.http.get('/api/me').subscribe({
      next: (user: any) => {
        console.log('User is authenticated:', user);
      },
      error: (err) => {
        console.log('User is NOT authenticated', err); // Log error details
      }
    });

    const supplierId = this.route.snapshot.paramMap.get('id')?.trim();

    if (!supplierId) {
      alert('Invalid supplier ID. Please check the URL.');
      this.router.navigate(['/supplier-list']);
      return;
    }

    this.fetchSupplierData();
  }

  async fetchSupplierData(): Promise<void> {
    this.loading = true;
    try {
      let supplierId = this.route.snapshot.paramMap.get('id')?.trim();
      if (!supplierId) {
        throw new Error('Invalid supplier ID');
      }

      // Fetch supplier details
      const { data: supplierData, error: supplierError } = await this.supabaseService
        .from('suppliers')
        .select('*')
        .eq('id', supplierId)
        .maybeSingle();

      if (supplierError || !supplierData) {
        alert(`Supplier not found.`);
        this.router.navigate(['/suppliers']);
        return;
      }

      this.supplier = supplierData;
      this.supplierEdit = { ...supplierData }; // Prepare editable copy

      // Fetch equipment items from backend using supplier ID
      const itemsData = await this.supabaseService.getSupplierEquipmentsFromBackend(supplierId);
      this.supplierItems = itemsData;
      this.uniqueBrands = [...new Set(itemsData.map((item: any) => item.brand))].filter(Boolean);
      this.filteredItems = itemsData;
      this.currentPage = 1; // Reset page on data fetch

    } catch (error) {
      alert('Failed to load supplier profile.');
    } finally {
      this.loading = false;
    }
  }

  selectBrand(brand: string): void {
    this.selectedBrand = brand;
    this.filteredItems = brand
      ? this.supplierItems.filter((item) => item.brand === brand)
      : this.supplierItems;
    this.currentPage = 1; // Reset to first page
  }

  hasSocialMedia(): boolean {
    return !!(
      this.supplier?.facebook ||
      this.supplier?.viber ||
      this.supplier?.telegram ||
      this.supplier?.instagram
    );
  }

  clearBrandFilter(): void {
    this.selectedBrand = null;
    this.filteredItems = [...this.supplierItems];
    this.currentPage = 1; // Reset to first page
  }

  filterProducts(): void {
    if (!this.productSearchQuery) {
      this.filteredItems = [...this.supplierItems];
      this.currentPage = 1;
      return;
    }

    const query = this.productSearchQuery.toLowerCase();

    // Filter logic depends on equipmentView
    if (this.equipmentView === 'package') {
      this.filteredItems = this.supplierItems.filter(item =>
        item.is_package &&
        (
          (item.name?.toLowerCase().includes(query)) ||
          (item.category?.toLowerCase().includes(query))
        )
      );
    } else {
      this.filteredItems = this.supplierItems.filter(item =>
        !item.is_package &&
        (
          (item.brand?.toLowerCase().includes(query)) ||
          (item.model?.toLowerCase().includes(query)) ||
          (item.category?.toLowerCase().includes(query))
        )
      );
    }
    this.currentPage = 1; // Reset to first page
  }

  getBrandCount(brand: string): number {
    return this.supplierItems.filter(item => item.brand === brand).length;
  }

  openImageDialog(imageUrl: unknown): void {
    if (typeof imageUrl === 'string') {
      window.open(imageUrl, '_blank');
    }
  }

  openAddEquipmentDialog() {
    if (this.supplier) {
      const dialogRef = this.dialog.open(AddEquipmentComponent, {
        width: '1400px', // Widen the dialog
        maxWidth: '99vw', // Ensure it can use the full viewport width
        data: {
          supplier: this.supplier.supplier_name
        }
      });
      dialogRef.afterClosed().subscribe(result => {
        if (result && result.success) {
          this.fetchSupplierData();
        }
      });
    }
  }

  // Add method to handle sidebar collapse
  onSidebarCollapsed(collapsed: boolean) {
    this.isCollapsed = collapsed;
  }

  // Inline edit methods
  enableEdit() {
    if (this.supplier) {
      this.supplierEdit = { ...this.supplier };
      this.editMode = true;
      this.errorMsg = '';
    }
  }

  cancelEdit() {
    this.editMode = false;
    this.supplierEdit = { ...this.supplier };
    this.errorMsg = '';
  }

  async saveEdit() {
    if (!this.supplier) return;
    this.saving = true;
    this.errorMsg = '';
    try {
      const updated = { ...this.supplierEdit };
      // Remove id from update payload if present
      delete (updated as any).id;
      const { error } = await this.supabaseService.updateSupplier(this.supplier.id, updated);
      if (error) throw error;
      // Refresh supplier data
      this.supplier = { ...this.supplier, ...updated };
      this.editMode = false;
    } catch (err: any) {
      this.errorMsg = err?.message || 'Failed to update supplier.';
    } finally {
      this.saving = false;
    }
  }

  // --- Custom Pagination Logic ---
  get paginatedItems(): EquipmentItem[] {
    const start = (this.currentPage - 1) * this.rowsPerPage;
    return this.filteredItems.slice(start, start + this.rowsPerPage);
  }

  get paginatedIndividualEquipment(): EquipmentItem[] {
    const items = this.getIndividualEquipment();
    const start = (this.currentPage - 1) * this.rowsPerPage;
    return items.slice(start, start + this.rowsPerPage);
  }

  get paginatedPackageEquipment(): EquipmentItem[] {
    const items = this.getPackageEquipment();
    const start = (this.currentPage - 1) * this.rowsPerPage;
    return items.slice(start, start + this.rowsPerPage);
  }

  get totalPages(): number {
    const items = this.equipmentView === 'individual'
      ? this.getIndividualEquipment()
      : this.getPackageEquipment();
    return Math.ceil(items.length / this.rowsPerPage) || 1;
  }

  goToPage(page: number) {
    if (page < 1 || page > this.totalPages) return;
    this.currentPage = page;
  }

  changeRowsPerPage(rows: number) {
    this.rowsPerPage = rows;
    this.currentPage = 1;
  }

  min(a: number, b: number): number {
    return Math.min(a, b);
  }

  getIndividualEquipment(): EquipmentItem[] {
  return this.filteredItems.filter(item => !item.is_package);
}

getPackageEquipment(): EquipmentItem[] {
  return this.filteredItems.filter(item => item.is_package);
}

parseImages(images: any): string[] {
  if (!images) return [];
  if (Array.isArray(images)) return images;
  try {
    return JSON.parse(images);
  } catch {
    return [];
  }
}

parsePackageItems(items: any): any[] {
  if (!items) return [];
  if (Array.isArray(items)) return items;
  try {
    return JSON.parse(items);
  } catch {
    return [];
  }
}
}
