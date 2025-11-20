import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatTableModule } from '@angular/material/table';
import { MatPaginatorModule } from '@angular/material/paginator';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatChipsModule } from '@angular/material/chips';
import { MatTooltipModule } from '@angular/material/tooltip';
import { SidebarComponent } from '../../nav/sidebar/sidebar.component';
import { BreadcrumbComponent } from '../../breadcrumb/breadcrumb.component';
import { SupabaseService } from '../../services/supabase.service';
import { CostUpdateService } from '../../services/cost-update.service';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';


interface ExtractedData {
  model: string;
  brand: string;
  supplier_cost: number;
  extracted_from: string;
  matched_equipment?: any[];
  match_confidence?: string;
}

interface PreviewData {
  equipment_id: string;
  current_data: {
    name: string;
    model: string;
    brand: string;
    supplier_cost: number;
  };
  new_data: {
    supplier_cost: number;
  };
  changes: {
    supplier_cost_change: number;
    supplier_cost_percentage: string;
  };
}

interface UpdateResult {
  equipment_id: string;
  success: boolean;
  message?: string;
  error?: string;
}

@Component({
  selector: 'app-pdf-cost-update',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    MatSnackBarModule,
    MatProgressSpinnerModule,
    MatButtonModule,
    MatCardModule,
    MatTableModule,
    MatPaginatorModule,
    MatDialogModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatCheckboxModule,
    MatExpansionModule,
    MatChipsModule,
    MatTooltipModule,
    SidebarComponent,
    BreadcrumbComponent,

  ],
  templateUrl: './pdf-cost-update.component.html',
  styleUrls: ['./pdf-cost-update.component.css']
})
export class PdfCostUpdateComponent implements OnInit {
  isCollapsed = false;
  selectedFile: File | null = null;
  isProcessing = false;
  isUploading = false;
  isApplying = false;
  
  extractedData: ExtractedData[] = [];
  matchedData: ExtractedData[] = [];
  unmatchedData: ExtractedData[] = [];
  previewData: PreviewData[] = [];
  
  selectedUpdates: string[] = [];
  updateReason = '';
  
  // Statistics
  extractedCount = 0;
  matchedCount = 0;
  unmatchedCount = 0;
  
  // Pagination
  currentPage = 1;
  itemsPerPage = 10;
  
  // Display options
  showMatched = true;
  showUnmatched = true;
  
  // Manual update mode
  isManualMode = true;
  allEquipment: any[] = [];
  selectedEquipment: string[] = [];

  isLoadingEquipment = false;
  manualUpdateData: any[] = [];
  
  // Search and filtering
  searchQuery: string = '';
  filteredEquipment: any[] = [];
  selectedCategory: string = '';
  selectedBrand: string = '';
  costRangeMin: number | null = null;
  costRangeMax: number | null = null;
  showOnlyChanged: boolean = false;
  sortBy: string = 'name';
  sortOrder: 'asc' | 'desc' = 'asc';
  
  // Available filters
  availableCategories: string[] = [];
  availableBrands: string[] = [];
  
  // Editable extracted data
  selectedExtractedItems: number[] = [];
  
  // Manual preview modal
  showManualPreviewModal = false;
  
  constructor(
    private supabaseService: SupabaseService,
    private costUpdateService: CostUpdateService,
    private http: HttpClient,
    private snackBar: MatSnackBar,
    private dialog: MatDialog
  ) {}

  ngOnInit(): void {}

  onSidebarCollapsed(collapsed: boolean) {
    this.isCollapsed = collapsed;
  }

  toggleMode(): void {
    this.isManualMode = !this.isManualMode;
    if (this.isManualMode) {
      this.loadAllEquipment();
    } else {
      this.resetForm();
    }
  }

  async loadAllEquipment(): Promise<void> {
    this.isLoadingEquipment = true;
    try {
      const { data: equipment, error } = await this.supabaseService.from('equipments')
        .select('*')
        .order('name');

      if (error) {
        throw error;
      }

      this.allEquipment = equipment || [];
      this.manualUpdateData = this.allEquipment.map(item => ({
        ...item,
        new_supplier_cost: item.supplier_cost
      }));
      this.selectedEquipment = []; // Reset selection
      
      // Initialize filters
      this.initializeFilters();
      this.applyFilters();
    } catch (error) {
      console.error('Error loading equipment:', error);
      this.snackBar.open('Failed to load equipment', 'Close', {
        duration: 3000,
        horizontalPosition: 'right',
        verticalPosition: 'top',
        panelClass: ['error-snackbar']
      });
    } finally {
      this.isLoadingEquipment = false;
    }
  }

  initializeFilters(): void {
    // Extract unique categories and brands
    const categories = new Set<string>();
    const brands = new Set<string>();
    
    this.allEquipment.forEach(item => {
      if (item.category) categories.add(item.category);
      if (item.brand) brands.add(item.brand);
    });
    
    this.availableCategories = Array.from(categories).sort();
    this.availableBrands = Array.from(brands).sort();
  }

  applyFilters(): void {
    let filtered = [...this.manualUpdateData];

    // Search filter
    if (this.searchQuery.trim()) {
      const query = this.searchQuery.toLowerCase();
      filtered = filtered.filter(item =>
        (item.name?.toLowerCase().includes(query)) ||
        (item.brand?.toLowerCase().includes(query)) ||
        (item.model?.toLowerCase().includes(query)) ||
        (item.category?.toLowerCase().includes(query))
      );
    }

    // Category filter
    if (this.selectedCategory) {
      filtered = filtered.filter(item => item.category === this.selectedCategory);
    }

    // Brand filter - more flexible partial matching
    if (this.selectedBrand) {
      const brandQuery = this.selectedBrand.toLowerCase();
      filtered = filtered.filter(item => 
        item.brand?.toLowerCase().includes(brandQuery)
      );
    }

    // Cost range filter
    if (this.costRangeMin !== null) {
      filtered = filtered.filter(item => item.supplier_cost >= this.costRangeMin!);
    }
    if (this.costRangeMax !== null) {
      filtered = filtered.filter(item => item.supplier_cost <= this.costRangeMax!);
    }

    // Show only changed items
    if (this.showOnlyChanged) {
      filtered = filtered.filter(item => item.new_supplier_cost !== item.supplier_cost);
    }

    // Sort
    filtered.sort((a, b) => {
      let aValue = a[this.sortBy];
      let bValue = b[this.sortBy];
      
      // Handle null/undefined values
      if (aValue === null || aValue === undefined) aValue = '';
      if (bValue === null || bValue === undefined) bValue = '';
      
      // Convert to string for comparison
      aValue = String(aValue).toLowerCase();
      bValue = String(bValue).toLowerCase();
      
      if (this.sortOrder === 'asc') {
        return aValue.localeCompare(bValue);
      } else {
        return bValue.localeCompare(aValue);
      }
    });

    this.filteredEquipment = filtered;
  }

  onSearchChange(): void {
    this.applyFilters();
  }

  onCategoryChange(): void {
    this.applyFilters();
  }

  onBrandChange(): void {
    this.applyFilters();
  }

  onCostRangeChange(): void {
    this.applyFilters();
  }

  onShowOnlyChangedChange(): void {
    this.applyFilters();
  }

  onSortChange(field: string): void {
    if (this.sortBy === field) {
      this.sortOrder = this.sortOrder === 'asc' ? 'desc' : 'asc';
    } else {
      this.sortBy = field;
      this.sortOrder = 'asc';
    }
    this.applyFilters();
  }

  clearFilters(): void {
    this.searchQuery = '';
    this.selectedCategory = '';
    this.selectedBrand = '';
    this.costRangeMin = null;
    this.costRangeMax = null;
    this.showOnlyChanged = false;
    this.sortBy = 'name';
    this.sortOrder = 'asc';
    this.applyFilters();
  }

  getFilteredCount(): number {
    return this.filteredEquipment.length;
  }

  getChangedCount(): number {
    return this.filteredEquipment.filter(item => 
      item.new_supplier_cost !== item.supplier_cost
    ).length;
  }

  onManualSelectionChange(equipmentId: string, event: Event): void {
    const target = event.target as HTMLInputElement;
    if (target.checked) {
      this.selectedEquipment.push(equipmentId);
    } else {
      this.selectedEquipment = this.selectedEquipment.filter(id => id !== equipmentId);
    }
  }

  onSelectAllManualChange(event: Event): void {
    const target = event.target as HTMLInputElement;
    // Check if all items are currently selected
    const allSelected = this.selectedEquipment.length === this.filteredEquipment.length && this.filteredEquipment.length > 0;
    
    if (allSelected) {
      // If all are selected, deselect all
      this.deselectAllManual();
    } else {
      // If not all are selected, select all
      this.selectAllManual();
    }
  }

  selectAllManual(): void {
    this.selectedEquipment = this.filteredEquipment.map(item => item.id);
  }

  deselectAllManual(): void {
    this.selectedEquipment = [];
  }

  toggleSelectAllManual(): void {
    if (this.isAllSelected()) {
      this.deselectAllManual();
    } else {
      this.selectAllManual();
    }
  }

  isAllSelected(): boolean {
    return this.selectedEquipment.length === this.filteredEquipment.length && this.filteredEquipment.length > 0;
  }

  isEquipmentSelected(equipmentId: string): boolean {
    return this.selectedEquipment.includes(equipmentId);
  }

  onCostInputFocus(equipmentId: string): void {
    // Automatically select the equipment when user starts editing the cost
    if (!this.selectedEquipment.includes(equipmentId)) {
      this.selectedEquipment.push(equipmentId);
    }
  }

  getUpdatedCount(): number {
    return this.manualUpdateData.filter(item => 
      item.new_supplier_cost !== item.supplier_cost
    ).length;
  }

  async previewManualUpdates(): Promise<void> {
    if (this.selectedEquipment.length === 0) {
      this.snackBar.open('Please select at least one item to update', 'Close', {
        duration: 3000,
        horizontalPosition: 'right',
        verticalPosition: 'top',
        panelClass: ['error-snackbar']
      });
      return;
    }

    // Show the preview modal
    this.showManualPreviewModal = true;
  }

  closeManualPreviewModal(): void {
    this.showManualPreviewModal = false;
  }

  getManualPreviewData(): any[] {
    return this.selectedEquipment.map(equipmentId => {
      return this.manualUpdateData.find(data => data.id === equipmentId);
    }).filter(item => item && item.new_supplier_cost !== item.supplier_cost);
  }

  getCostChange(item: any): number {
    return item.new_supplier_cost - item.supplier_cost;
  }

  getChangePercentage(item: any): number {
    if (item.supplier_cost === 0) return 0;
    return ((item.new_supplier_cost - item.supplier_cost) / item.supplier_cost) * 100;
  }

  getTotalCostChange(): number {
    return this.getManualPreviewData().reduce((total, item) => {
      return total + this.getCostChange(item);
    }, 0);
  }

  getAverageChangePercentage(): number {
    const items = this.getManualPreviewData();
    if (items.length === 0) return 0;
    
    const totalPercentage = items.reduce((total, item) => {
      return total + this.getChangePercentage(item);
    }, 0);
    
    return totalPercentage / items.length;
  }



  async confirmManualUpdates(): Promise<void> {
    this.isApplying = true;

    try {
      const updates = this.selectedEquipment.map(equipmentId => {
        const item = this.manualUpdateData.find(data => data.id === equipmentId);
        if (item && item.new_supplier_cost !== item.supplier_cost) {
          return {
            equipment_id: equipmentId,
            new_supplier_cost: item.new_supplier_cost
          };
        }
        return null;
      }).filter(update => update !== null);

      if (updates.length === 0) {
        this.snackBar.open('No changes detected in selected items', 'Close', {
          duration: 3000,
          horizontalPosition: 'right',
          verticalPosition: 'top',
          panelClass: ['warning-snackbar']
        });
        return;
      }

      const response = await this.http.post(`${environment.API_URL}/pdf-cost-update/apply`, {
        updates,
        update_reason: this.updateReason
      }).toPromise() as any;

      if (response.success) {
        const { total_updates, successful_updates, failed_updates } = response.data;
        
        this.snackBar.open(
          `Successfully updated ${successful_updates} out of ${total_updates} items${failed_updates > 0 ? ` (${failed_updates} failed)` : ''}`,
          'Close',
          {
            duration: 5000,
            horizontalPosition: 'right',
            verticalPosition: 'top',
            panelClass: ['success-snackbar']
          }
        );

        // Update the local data to reflect the changes instantly
        updates.forEach(update => {
          const item = this.manualUpdateData.find(data => data.id === update.equipment_id);
          if (item) {
            item.supplier_cost = update.new_supplier_cost;
            item.new_supplier_cost = update.new_supplier_cost;
          }
        });

        // Also update the allEquipment array to keep it in sync
        updates.forEach(update => {
          const item = this.allEquipment.find(data => data.id === update.equipment_id);
          if (item) {
            item.supplier_cost = update.new_supplier_cost;
          }
        });

        // Notify other components about the cost update
        const updatedEquipmentIds = this.selectedEquipment;
        console.log('Notifying manual cost update for equipment IDs:', updatedEquipmentIds);
        this.costUpdateService.notifyManualCostUpdate(updatedEquipmentIds);

        // Reset form and close modal
        this.showManualPreviewModal = false;
        this.resetManualForm();
      }
    } catch (error) {
      console.error('Manual update error:', error);
      this.snackBar.open('Failed to apply updates', 'Close', {
        duration: 3000,
        horizontalPosition: 'right',
        verticalPosition: 'top',
        panelClass: ['error-snackbar']
      });
    } finally {
      this.isApplying = false;
    }
  }

  resetManualForm(): void {
    this.selectedEquipment = [];
    this.updateReason = '';
          this.manualUpdateData = this.allEquipment.map(item => ({
        ...item,
        new_supplier_cost: item.supplier_cost
      }));
  }

  onFileSelected(event: any): void {
    const file = event.target.files[0];
    if (file && file.type === 'application/pdf') {
      this.selectedFile = file;
    } else {
      this.snackBar.open('Please select a valid PDF file', 'Close', {
        duration: 3000,
        horizontalPosition: 'right',
        verticalPosition: 'top',
        panelClass: ['error-snackbar']
      });
    }
  }

  triggerFileInput(): void {
    const fileInput = document.getElementById('pdfFile') as HTMLInputElement;
    if (fileInput) {
      fileInput.click();
    }
  }

  async uploadAndProcess(): Promise<void> {
    if (!this.selectedFile) {
      this.snackBar.open('Please select a PDF file first', 'Close', {
        duration: 3000,
        horizontalPosition: 'right',
        verticalPosition: 'top',
        panelClass: ['error-snackbar']
      });
      return;
    }

    this.isUploading = true;
    this.isProcessing = true;

    try {
      const formData = new FormData();
      formData.append('pdf', this.selectedFile);

             const response = await this.http.post(`${environment.API_URL}/pdf-cost-update/upload`, formData).toPromise() as any;

      if (response.success) {
        this.extractedData = response.data.matched_data.concat(response.data.unmatched_data);
        this.matchedData = response.data.matched_data;
        this.unmatchedData = response.data.unmatched_data;
        
        this.extractedCount = response.data.extracted_count;
        this.matchedCount = response.data.matched_count;
        this.unmatchedCount = response.data.unmatched_count;

        this.snackBar.open(`Successfully processed PDF! Found ${this.extractedCount} items, ${this.matchedCount} matched`, 'Close', {
          duration: 5000,
          horizontalPosition: 'right',
          verticalPosition: 'top',
          panelClass: ['success-snackbar']
        });
      } else {
        throw new Error('Failed to process PDF');
      }
    } catch (error) {
      console.error('PDF processing error:', error);
      this.snackBar.open('Failed to process PDF file. Please try again.', 'Close', {
        duration: 5000,
        horizontalPosition: 'right',
        verticalPosition: 'top',
        panelClass: ['error-snackbar']
      });
    } finally {
      this.isUploading = false;
      this.isProcessing = false;
    }
  }

  onUpdateSelection(equipmentId: string, event: Event): void {
    const target = event.target as HTMLInputElement;
    if (target.checked) {
      this.selectedUpdates.push(equipmentId);
    } else {
      this.selectedUpdates = this.selectedUpdates.filter(id => id !== equipmentId);
    }
  }

  onSelectAllChange(event: Event): void {
    const target = event.target as HTMLInputElement;
    // Check if all items are currently selected
    const allSelected = this.selectedUpdates.length === this.extractedData.filter(item => 
      item.matched_equipment && item.matched_equipment.length > 0
    ).length && this.extractedData.filter(item => 
      item.matched_equipment && item.matched_equipment.length > 0
    ).length > 0;
    
    if (allSelected) {
      // If all are selected, deselect all
      this.deselectAll();
    } else {
      // If not all are selected, select all
      this.selectAll();
    }
  }

  selectAll(): void {
    this.selectedUpdates = this.extractedData
      .filter(item => item.matched_equipment && item.matched_equipment.length > 0)
      .map(item => item.matched_equipment![0].id)
      .filter(id => id);
  }

  deselectAll(): void {
    this.selectedUpdates = [];
  }

  // Editable extracted data methods
  onSelectAllExtractedChange(event: Event): void {
    const target = event.target as HTMLInputElement;
    // Check if all items are currently selected
    const allSelected = this.selectedExtractedItems.length === this.extractedData.length && this.extractedData.length > 0;
    
    if (allSelected) {
      // If all are selected, deselect all
      this.deselectAllExtracted();
    } else {
      // If not all are selected, select all
      this.selectAllExtracted();
    }
  }

  selectAllExtracted(): void {
    this.selectedExtractedItems = Array.from({ length: this.extractedData.length }, (_, i) => i);
  }

  deselectAllExtracted(): void {
    this.selectedExtractedItems = [];
  }

  onExtractedItemSelectionChange(index: number, event: Event): void {
    const target = event.target as HTMLInputElement;
    if (target.checked) {
      this.selectedExtractedItems.push(index);
    } else {
      this.selectedExtractedItems = this.selectedExtractedItems.filter(i => i !== index);
    }
  }

  isExtractedItemSelected(index: number): boolean {
    return this.selectedExtractedItems.includes(index);
  }

  editExtractedItem(index: number): void {
    // Focus on the first input field of the row
    const row = document.querySelectorAll('.table-row')[index];
    if (row) {
      const firstInput = row.querySelector('input') as HTMLInputElement;
      if (firstInput) {
        firstInput.focus();
      }
    }
  }

  removeExtractedItem(index: number): void {
    if (confirm('Are you sure you want to remove this item?')) {
      this.extractedData.splice(index, 1);
      this.selectedExtractedItems = this.selectedExtractedItems
        .filter(i => i !== index)
        .map(i => i > index ? i - 1 : i);
      
      // Update counts
      this.extractedCount = this.extractedData.length;
      this.matchedCount = this.extractedData.filter(item => 
        item.matched_equipment && item.matched_equipment.length > 0
      ).length;
      this.unmatchedCount = this.extractedCount - this.matchedCount;
    }
  }

  addNewExtractedItem(): void {
    const newItem: ExtractedData = {
      model: '',
      brand: '',
      supplier_cost: 0,
      extracted_from: 'manual',
      matched_equipment: [],
      match_confidence: 'none'
    };
    
    this.extractedData.push(newItem);
    this.extractedCount = this.extractedData.length;
    this.unmatchedCount = this.extractedCount - this.matchedCount;
  }

  async previewUpdates(): Promise<void> {
    if (this.selectedUpdates.length === 0) {
      this.snackBar.open('Please select at least one item to update', 'Close', {
        duration: 3000,
        horizontalPosition: 'right',
        verticalPosition: 'top',
        panelClass: ['error-snackbar']
      });
      return;
    }

    try {
      const updates = this.selectedUpdates.map(equipmentId => {
        const matchedItem = this.extractedData.find(item => 
          item.matched_equipment?.some(eq => eq.id === equipmentId)
        );
        
        if (matchedItem) {
          return {
            equipment_id: equipmentId,
            new_supplier_cost: matchedItem.supplier_cost
          };
        }
        return null;
      }).filter(update => update !== null);

             const response = await this.http.post(`${environment.API_URL}/pdf-cost-update/preview`, { updates }).toPromise() as any;

      if (response.success) {
        this.previewData = response.data;
        this.snackBar.open(`Preview generated for ${this.previewData.length} items`, 'Close', {
          duration: 3000,
          horizontalPosition: 'right',
          verticalPosition: 'top',
          panelClass: ['success-snackbar']
        });
      }
    } catch (error) {
      console.error('Preview error:', error);
      this.snackBar.open('Failed to generate preview', 'Close', {
        duration: 3000,
        horizontalPosition: 'right',
        verticalPosition: 'top',
        panelClass: ['error-snackbar']
      });
    }
  }

  async applyUpdates(): Promise<void> {
    if (this.previewData.length === 0) {
      this.snackBar.open('Please generate a preview first', 'Close', {
        duration: 3000,
        horizontalPosition: 'right',
        verticalPosition: 'top',
        panelClass: ['error-snackbar']
      });
      return;
    }

    this.isApplying = true;

    try {
                   const updates = this.previewData.map(item => ({
        equipment_id: item.equipment_id,
        new_supplier_cost: item.new_data.supplier_cost
      }));

             const response = await this.http.post(`${environment.API_URL}/pdf-cost-update/apply`, {
        updates,
        update_reason: this.updateReason
      }).toPromise() as any;

      if (response.success) {
        const { total_updates, successful_updates, failed_updates } = response.data;
        
        this.snackBar.open(
          `Successfully updated ${successful_updates} out of ${total_updates} items${failed_updates > 0 ? ` (${failed_updates} failed)` : ''}`,
          'Close',
          {
            duration: 5000,
            horizontalPosition: 'right',
            verticalPosition: 'top',
            panelClass: ['success-snackbar']
          }
        );

        // Notify other components about the cost update
        const updatedEquipmentIds = this.previewData.map(item => item.equipment_id);
        console.log('Notifying PDF cost update for equipment IDs:', updatedEquipmentIds);
        this.costUpdateService.notifyPdfCostUpdate(updatedEquipmentIds);

        // Reset form
        this.resetForm();
      }
    } catch (error) {
      console.error('Apply updates error:', error);
      this.snackBar.open('Failed to apply updates', 'Close', {
        duration: 3000,
        horizontalPosition: 'right',
        verticalPosition: 'top',
        panelClass: ['error-snackbar']
      });
    } finally {
      this.isApplying = false;
    }
  }

  resetForm(): void {
    this.selectedFile = null;
    this.extractedData = [];
    this.matchedData = [];
    this.unmatchedData = [];
    this.previewData = [];
    this.selectedUpdates = [];
    this.updateReason = '';
    this.extractedCount = 0;
    this.matchedCount = 0;
    this.unmatchedCount = 0;
    
    // Reset file input
    const fileInput = document.getElementById('pdfFile') as HTMLInputElement;
    if (fileInput) {
      fileInput.value = '';
    }
  }

  getDisplayData(): ExtractedData[] {
    // Return the extractedData directly since it contains all the data
    return this.extractedData;
  }

  getConfidenceColor(confidence: string): string {
    switch (confidence) {
      case 'high': return 'success';
      case 'medium': return 'warning';
      case 'none': return 'error';
      default: return 'default';
    }
  }

  getConfidenceText(confidence: string): string {
    switch (confidence) {
      case 'high': return 'High Match';
      case 'medium': return 'Multiple Matches';
      case 'none': return 'No Match';
      default: return 'Unknown';
    }
  }

  isSelected(equipmentId: string): boolean {
    return this.selectedUpdates.includes(equipmentId);
  }

  canApplyUpdates(): boolean {
    return this.previewData.length > 0 && !this.isApplying;
  }

  canPreviewUpdates(): boolean {
    return this.selectedUpdates.length > 0;
  }

  getElementById(id: string): HTMLElement | null {
    return document.getElementById(id);
  }
} 