import { Component, OnInit, ViewChild, AfterViewInit, ChangeDetectorRef, OnDestroy } from '@angular/core';
import { SupabaseService } from '../../services/supabase.service';
import { CommonModule } from '@angular/common';
import { SidebarComponent } from "../../nav/sidebar/sidebar.component";
import { BreadcrumbComponent } from "../../breadcrumb/breadcrumb.component";
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { MatTableModule } from '@angular/material/table';
import { MatIconModule } from '@angular/material/icon';
import { MatPaginatorModule, PageEvent, MatPaginator } from '@angular/material/paginator';
import { MatDialogModule } from '@angular/material/dialog';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatSort, MatSortModule } from '@angular/material/sort';
import { MatTableDataSource } from '@angular/material/table';
import { DatePipe } from '@angular/common';
import { MatDialog } from '@angular/material/dialog';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { Inject } from '@angular/core';

interface InhouseEquipment {
    id: string;
    name: string;
    quantity: number;
    images?: string[];
}

interface BorrowRequestEquipment {
    inhouse_equipment_id: string;
    quantity: number;
    inhouse: InhouseEquipment;
}

interface BorrowRequest {
    id: string;
    user_id: string;
    borrow_date: string;
    return_date: string;
    borrower_name: string;
    borrower_department: string;
    borrower_contact: string;
    borrower_email: string;
    purpose: string;
    status: string;
    equipmentList: {
        name: string;
        quantity: number;
        image: string;
    }[];
}

@Component({
  selector: 'app-borrow-table-user',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    MatTableModule,
    MatIconModule,
    MatPaginatorModule,
    MatDialogModule,
    MatTooltipModule,
    MatSortModule,
    SidebarComponent,
    BreadcrumbComponent
  ],
  templateUrl: './borrow-table-user.component.html',
  styleUrls: ['./borrow-table-user.component.css']
})
export class BorrowTableUserComponent implements OnInit, AfterViewInit, OnDestroy {
  isLoading: boolean = true;
  selectedBorrower: any = null;
  isCollapsed = false;

  displayedColumns: string[] = ['borrower_name', 'borrower_department', 'borrow_date', 'return_date', 'status', 'action'];
  dataSource = new MatTableDataSource<BorrowRequest>([]);
  @ViewChild(MatPaginator) paginator!: MatPaginator;
  @ViewChild(MatSort) sort!: MatSort;
  userEmail: string | null = null;
  userId: string | null = null; // <-- Add this line
  filteredBorrowRequests: any[] = [];
  searchTerm: string = "";
  selectedRequest: any | null = null;
  showDetailsModal: boolean = false;
  borrowedItems: any[] = [];
  borrowRequests: BorrowRequest[] = [];
  equipmentList: any[] = []; // Add this line
  openMenuRequestId: string | null = null;

  rows: number = 10;
  pageIndex: number = 0;

  // Computed properties for template
  get totalRequests(): number {
    return this.dataSource.data.length;
  }

  get activeRequests(): number {
    return this.dataSource.data.filter(r => r.status !== 'Returned' && r.status !== 'returned').length;
  }

  get isRequestActive(): boolean {
    return this.selectedRequest && this.selectedRequest.status !== 'Returned' && this.selectedRequest.status !== 'returned';
  }

  get lastPage(): number {
    return Math.max(Math.ceil(this.totalRequests / this.rows) - 1, 0);
  }

  get paginatedData(): BorrowRequest[] {
    const startIndex = this.pageIndex * this.rows;
    const endIndex = startIndex + this.rows;
    return this.dataSource.data.slice(startIndex, endIndex);
  }

  constructor(
    private router: Router,
    private supabaseService: SupabaseService,
      @Inject(DomSanitizer) private sanitizer: DomSanitizer,
    private dialog: MatDialog,
    private cdr: ChangeDetectorRef
  ) {}

  onSidebarCollapsedChange(isCollapsed: boolean) {
    this.isCollapsed = isCollapsed;
    const container = document.querySelector('.borrow-table-container');
    if (container) {
      if (isCollapsed) {
        container.classList.add('collapsed');
      } else {
        container.classList.remove('collapsed');
      }
    }
  }

  onSidebarThemeChange(theme: string) {
    document.documentElement.setAttribute('data-theme', theme);
    this.cdr.detectChanges();
  }

  private initializeTheme() {
    const savedTheme = localStorage.getItem('theme');
    const currentTheme = savedTheme || 'light';
    document.documentElement.setAttribute('data-theme', currentTheme);
  }

    async ngOnInit() {
    this.isLoading = true;
    const user = await this.supabaseService.getCurrentUser();
    this.userEmail = user?.email?.toLowerCase().trim() || '';
    this.userId = user?.id || ''; // <-- Add this line

    try {
      this.isLoading = true; // Show loader

      this.initializeTheme();

      await this.fetchBorrowRequests();
    } finally {
      setTimeout(() => {
        this.isLoading = false; // Hide loader
      }, 1000);
    }

    document.addEventListener('click', this.handleDocumentClick);
  }

  ngOnDestroy() {
    document.removeEventListener('click', this.handleDocumentClick);
  }

  handleDocumentClick = (event: any) => {
    if (!event.target.closest('.action-menu-wrapper')) {
      this.closeActionMenu();
    }
  };

  ngAfterViewInit() {
    this.dataSource.paginator = this.paginator;
    this.dataSource.sort = this.sort;
  }

  getFullRequest(id: string): any {
  return this.borrowRequests.find(request => request.id === id);
}

  goToBorrowForm() {
      console.log('Button clicked'); // Check if this appears in console
    this.router.navigate(['/borrow-form']);
  }

  async fetchBorrowRequests(): Promise<void> {
    this.isLoading = true;
    try {
      // Fetch ALL borrow requests from Supabase
      const { data: requests, error: requestsError } = await this.supabaseService.from('borrow_requests')
        .select('*')
        .order('created_at', { ascending: false });

      if (requestsError) {
        throw new Error(`Failed to fetch borrow requests: ${requestsError.message}`);
      }

      // For each request, fetch the equipment details
      for (const request of requests) {
        // Fetch the equipment list for this borrow request
        const { data: equipmentList, error: equipmentError } = await this.supabaseService.from('borrow_request_equipment')
          .select('*')
          .eq('borrow_request_id', request.id);

        if (equipmentError) {
          console.error(`Error fetching equipment for request ${request.id}:`, equipmentError);
          request.equipmentList = [];
          continue;
        }

        // For each equipment, fetch its details
        request.equipmentList = [];
        for (const eq of equipmentList) {
          let details = null;
          
          // Try to get equipment details from inhouse table
          const { data: inhouseData, error: inhouseError } = await this.supabaseService.from('inhouse')
            .select('*')
            .eq('id', eq.inhouse_equipment_id)
            .single();

          if (!inhouseError && inhouseData) {
            details = inhouseData;
          } else {
            // Fallback to equipments table
            const { data: equipmentData, error: equipmentError } = await this.supabaseService.from('equipments')
              .select('*')
              .eq('id', eq.inhouse_equipment_id)
              .single();

            if (!equipmentError && equipmentData) {
              details = equipmentData;
          }
          }

          request.equipmentList.push({
            ...eq,
            name: details?.name || 'Unknown Equipment',
            model: details?.model || '',
            brand: details?.brand || '',
            image: details?.images?.[0] || details?.product_images?.[0] || '',
            srp: details?.srp || 0,
            serial_number: details?.serial_number || details?.serial_no || '',
            product_type: details?.product_type || '',
            property_number: details?.property_number || '',
            size: details?.size || '',
            color: details?.color || '',
          });
        }
      }

      this.borrowRequests = requests || [];
      this.filteredBorrowRequests = requests || [];
      this.dataSource.data = requests || [];
    } catch (error) {
      console.error('Error fetching borrow requests:', error);
      this.borrowRequests = [];
      this.filteredBorrowRequests = [];
      this.dataSource.data = [];
    } finally {
      this.isLoading = false;
    }
  }

  filterBorrowRequests(): void {
  const term = this.searchTerm.toLowerCase().trim();

  if (!term) {
    this.dataSource.data = this.borrowRequests; // Reset to all data
  } else {
    this.dataSource.data = this.borrowRequests.filter(request =>
      request.borrower_name.toLowerCase().includes(term) ||
      request.borrower_department.toLowerCase().includes(term) ||
      (request.borrower_contact && request.borrower_contact.toLowerCase().includes(term)) ||
      (request.borrower_email && request.borrower_email.toLowerCase().includes(term))
    );
  }
}

  sortRequests() {
    this.filteredBorrowRequests.sort((a, b) => new Date(b.borrow_date).getTime() - new Date(a.borrow_date).getTime());
  }

  addNewBorrowRequest(newRequest: any) {
    this.filteredBorrowRequests = [newRequest, ...this.filteredBorrowRequests];
    this.sortRequests(); // Sort after adding
  }

  openDetails(request: any) {
    this.selectedRequest = request;
    this.showDetailsModal = true;
  }

  openEditDialog(request: any) {
    // Implement edit dialog logic
    console.log('Edit dialog opened for:', request);
  }

  openDeleteDialog(request: any) {
    // Implement delete dialog logic
    console.log('Delete dialog opened for:', request);
  }

  closeDetailsModal() {
    this.showDetailsModal = false;
    this.selectedRequest = null;
  }

  getImagePath(image: string | null | undefined): string {
    console.log("🖼 Image Path Received:", image);

    if (image) {
      // ✅ Ensure the image path is correctly formatted
      return image.startsWith("http") ? image : `assets/${image}`;
    }

    console.warn("⚠️ No Image Found, Using Default");
    return 'assets/no-image.png'; // ✅ Fallback image
  }

  sanitizeUrl(url: string): SafeResourceUrl {
    return this.sanitizer.bypassSecurityTrustResourceUrl(url);
  }

  isPdf(fileUrl: string): boolean {
    return fileUrl?.toLowerCase().endsWith('.pdf');
  }

  openDetailsModal(request: any) {
    this.selectedRequest = request;
    this.showDetailsModal = true;
  }

  async markAsReturned(requestId: string): Promise<void> {
  try {
      console.log(`🔍 Processing return for request ID: ${requestId}`);

      // 1. Get the borrow request from Supabase
      const { data: borrowRequest, error: requestError } = await this.supabaseService.from('borrow_requests')
        .select('*')
        .eq('id', requestId)
        .single();

      if (requestError || !borrowRequest) {
        throw new Error('Borrow request not found');
      }

      // 2. Get the borrowed equipment for this request from Supabase
      const { data: borrowedEquipment, error: equipmentError } = await this.supabaseService.from('borrow_request_equipment')
        .select('*')
        .eq('borrow_request_id', requestId);

      if (equipmentError || !borrowedEquipment || borrowedEquipment.length === 0) {
        throw new Error('No borrowed equipment found for this request');
      }

      console.log('📋 Borrowed equipment to return:', borrowedEquipment);

      // 3. Update borrow request status to 'Returned' in Supabase
      const now = new Date().toISOString();
      const { error: updateError } = await this.supabaseService.from('borrow_requests')
        .update({ 
          status: 'Returned',
          actual_return_date: now,
          return_date: now // Update expected return to actual
        })
        .eq('id', requestId);

      if (updateError) {
        throw new Error(`Failed to update borrow request: ${updateError.message}`);
      }

      // 4. Process each borrowed equipment
      for (const equipment of borrowedEquipment) {
        console.log(`🔄 Processing return for equipment ID: ${equipment.inhouse_equipment_id}`);

        // 5. Insert return movement record
        await this.supabaseService.insertEquipmentMovement({
          inhouse_equipment_id: equipment.inhouse_equipment_id,
          movement_type: 'returned',
          borrow_request_id: requestId,
          movement_date: now,
          employee_id: borrowRequest.user_id,
          status: 'returned',
          project_id: null
        });

        // 6. Increment equipment quantity back
        await this.supabaseService.incrementEquipmentQuantity(equipment.inhouse_equipment_id, equipment.quantity || 1);

        console.log(`✅ Equipment ${equipment.inhouse_equipment_id} returned successfully`);
      }

      // 7. Log the return activity
      await this.supabaseService.logActivity(
        'return',
        '',
        `${borrowRequest.borrower_name} returned ${borrowedEquipment.length} equipment(s)`
      );

      // 8. Refresh the data
    await this.fetchBorrowRequests();
    
      console.log('✅ Return process completed successfully');
    alert('Successfully marked as returned!');

  } catch (error) {
    console.error('❌ Return failed:', error);
    alert(`Return failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

  async refreshEquipmentList() {
    this.equipmentList = await this.supabaseService.getAvailableEquipment();
  }

  
  
  toggleActionMenu(requestId: string) {
    this.openMenuRequestId = this.openMenuRequestId === requestId ? null : requestId;
  }

  closeActionMenu() {
    this.openMenuRequestId = null;
  }

  onCustomPageSizeChange(event: Event) {
    this.rows = +(event.target as HTMLSelectElement).value;
    this.pageIndex = 0;
  }

  goToPage(page: number) {
    this.pageIndex = Math.max(0, Math.min(page, this.lastPage));
  }

  getPageStart(): number {
    return this.totalRequests === 0 ? 0 : this.pageIndex * this.rows + 1;
  }

  getPageEnd(): number {
    return Math.min((this.pageIndex + 1) * this.rows, this.totalRequests);
  }

  // Check if current user is the borrower of this request
  isCurrentUserBorrower(request: any): boolean {
    const isBorrower = this.userId === request.user_id;
    console.log(`🔍 User check - Current user: ${this.userId}, Request user: ${request.user_id}, Is borrower: ${isBorrower}`);
    return isBorrower;
  }
}
