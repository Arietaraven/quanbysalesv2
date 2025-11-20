import { Component, OnInit, ViewChild, TemplateRef, AfterViewInit, ChangeDetectorRef,OnDestroy} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatDialog, MatDialogModule, MAT_DIALOG_DATA } from '@angular/material/dialog';
import { MatTableModule, MatTableDataSource } from '@angular/material/table';
import { MatPaginatorModule, MatPaginator, PageEvent } from '@angular/material/paginator';
import { MatSortModule, MatSort } from '@angular/material/sort';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatCardModule } from '@angular/material/card';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatMenuModule } from '@angular/material/menu';
import { MatChipsModule } from '@angular/material/chips';
import { SidebarComponent } from '../../nav/sidebar/sidebar.component';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatNativeDateModule } from '@angular/material/core';
import { BreadcrumbComponent } from '../../breadcrumb/breadcrumb.component';
import { environment } from '../../../environments/environment';
import { HttpClient } from '@angular/common/http';
// Add this import at the top (user must install html2pdf.js)
// import html2pdf from 'html2pdf.js';
import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';

interface DeliveryReceipt {
  id: string;
  project_id?: string;
  project_name: string;
  client_name: string;
  delivery_date: string;
  status: 'Delivering' | 'Delivered';
  attached_file?: string;
  received_by?: string;
  delivered_date?: string;
  delivered_time?: string;
}

interface FileDialogData {
  url: string;
}

@Component({
  selector: 'app-delivery-receipt',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    MatDialogModule,
    MatTableModule,
    MatPaginatorModule,
    MatSortModule,
    MatButtonModule,
    MatIconModule,
    MatInputModule,
    MatFormFieldModule,
    MatCardModule,
    MatTooltipModule,
    MatMenuModule,
    MatChipsModule,
    SidebarComponent,
    MatSnackBarModule,
    MatDatepickerModule,
    MatNativeDateModule,
    BreadcrumbComponent
  ],
  templateUrl: './delivery-receipt.component.html',
  styleUrls: ['./delivery-receipt.component.css']
})
export class DeliveryReceiptComponent implements OnInit, AfterViewInit,OnDestroy {
  private apiUrl = environment.API_URL; // Backend API base URL
  dataSource: MatTableDataSource<DeliveryReceipt>;
  loading: boolean = true;
  searchQuery: string = '';
  selectedReceipt: DeliveryReceipt | null = null;
  selectedUpdateFile: File | null = null;
  isCollapsed = false;

  // Modal state management
  showReceiptModal = false;
  showFileModal = false;
  selectedFileUrl = '';
    openMenuReceiptId: string | null = null;

  displayedColumns: string[] = ['project', 'client', 'delivery_date', 'status', 'attachment', 'actions'];
  pageIndex: number = 0;
  rows: number = 10;

  @ViewChild(MatPaginator) paginator!: MatPaginator;
  @ViewChild(MatSort) sort!: MatSort;

  // Computed properties for template
  getFilteredReceipts(): DeliveryReceipt[] {
    const term = this.searchQuery.trim().toLowerCase();
    if (!term) return this.dataSource.data;
    return this.dataSource.data.filter(
      receipt =>
        (receipt.project_name && receipt.project_name.toLowerCase().includes(term)) ||
        (receipt.client_name && receipt.client_name.toLowerCase().includes(term))
    );
  }

  getPaginatedReceipts(): DeliveryReceipt[] {
    const filtered = this.getFilteredReceipts();
    const start = this.pageIndex * this.rows;
    return filtered.slice(start, start + this.rows);
  }

  get totalReceipts(): number {
    return this.getFilteredReceipts().length;
  }

  get deliveredReceipts(): number {
    return this.getFilteredReceipts().filter(r => r.status === 'Delivered').length;
  }

  get lastPage(): number {
    return Math.max(Math.ceil(this.getFilteredReceipts().length / this.rows) - 1, 0);
  }

  constructor(
    public dialog: MatDialog,
    private snackBar: MatSnackBar,
    private sanitizer: DomSanitizer,
    private cdr: ChangeDetectorRef,
    private http: HttpClient // <-- Inject HttpClient
  ) {
    this.dataSource = new MatTableDataSource<DeliveryReceipt>([]);

    // Set up custom filter predicate
    this.dataSource.filterPredicate = (data: DeliveryReceipt, filter: string) => {
      const searchStr = filter.toLowerCase();
      return data.project_name.toLowerCase().includes(searchStr) ||
             data.client_name.toLowerCase().includes(searchStr) ||
             data.delivery_date.toLowerCase().includes(searchStr) ||
             data.status.toLowerCase().includes(searchStr);
    };

    // Initialize theme
    this.initializeTheme();
  }

  toggleActionMenu(receiptId: string) {
    this.openMenuReceiptId = this.openMenuReceiptId === receiptId ? null : receiptId;
  }

  closeActionMenu() {
    this.openMenuReceiptId = null;
  }

  async ngOnInit(): Promise<void> {
    document.addEventListener('click', this.handleDocumentClick);
    await this.loadReceipts();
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
    // Set up paginator and sort after view is initialized
    this.dataSource.paginator = this.paginator;
    this.dataSource.sort = this.sort;

    console.log('Paginator initialized:', this.paginator);
    console.log('Data source paginator:', this.dataSource.paginator);
  }

  async loadReceipts(): Promise<void> {
    this.loading = true;
    try {
      const response: any = await this.http.get(`${this.apiUrl}/delivery-receipts`).toPromise();
      const receipts = (response.deliveryReceipts || []).map((receipt: any) => ({
        ...receipt,
        attached_file: receipt.attached_file
          ? `${environment.SUPABASE_URL}/storage/v1/object/public/delivery_receipts/${receipt.attached_file}`
          : undefined
      }));
      this.dataSource.data = receipts;
      console.log('Loaded receipts:', receipts.length);
      console.log('Data source data length:', this.dataSource.data.length);
    } catch (error) {
      console.error('Error loading receipts:', error);
      this.snackBar.open('Failed to load delivery receipts', 'Close', { duration: 3000 });
    } finally {
      this.loading = false;
    }
  }

  filterReceipts(): void {
    this.dataSource.filter = this.searchQuery.trim().toLowerCase();
    this.pageIndex = 0; // Reset to first page on search
    console.log('Filter applied:', this.searchQuery);
    console.log('Filtered data length:', this.dataSource.filteredData.length);

    if (this.dataSource.paginator) {
      this.dataSource.paginator.firstPage();
    }
  }

  pageChange(event: PageEvent): void {
    this.rows = event.pageSize;
    this.pageIndex = event.pageIndex;
    console.log('Page changed:', event);
  }

  showReceiptDetails(receipt: DeliveryReceipt): void {
    this.selectedReceipt = { ...receipt }; // Create a copy to avoid direct modification
    this.showReceiptModal = true;
  }

  closeReceiptModal(): void {
    this.showReceiptModal = false;
    this.selectedReceipt = null;
    this.selectedUpdateFile = null;
  }

  isImage(url: string): boolean {
    return /\.(jpg|jpeg|png|gif)$/i.test(url);
  }

  isPdf(url: string): boolean {
    return /\.pdf$/i.test(url);
  }

  openFileDialog(url: string): void {
    this.selectedFileUrl = url;
    this.showFileModal = true;
  }

  closeFileModal(): void {
    this.showFileModal = false;
    this.selectedFileUrl = '';
  }

  sanitizeUrl(url: string): SafeResourceUrl {
    return this.sanitizer.bypassSecurityTrustResourceUrl(url);
  }

  onFileSelectedForUpdate(event: Event, receipt: DeliveryReceipt): void {
    const input = event.target as HTMLInputElement;
    if (!input.files || input.files.length === 0) {
      this.snackBar.open('No file selected', 'Close', { duration: 3000 });
      return;
    }

    const file = input.files[0];
    const allowedTypes = ['image/png', 'image/jpeg', 'image/jpg', 'application/pdf'];

    if (!allowedTypes.includes(file.type)) {
      this.snackBar.open('Invalid file type. Only images and PDFs are allowed', 'Close', { duration: 3000 });
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      this.snackBar.open('File size must be less than 2MB', 'Close', { duration: 3000 });
      return;
    }

    this.selectedUpdateFile = file;
  }

  async saveUpdatedFile(receipt: DeliveryReceipt): Promise<void> {
    if (!this.selectedUpdateFile) return;

    try {
      const fileName = `${Date.now()}_${this.selectedUpdateFile.name}`;
      const filePath = fileName;

      // Upload the file (simulate or implement as needed)
      // If you have a backend endpoint for file upload, use it here. Otherwise, skip this block.
      // Example (if you have a backend endpoint):
      // await this.http.post(`${this.apiUrl}/delivery-receipts/${receipt.id}/upload`, { fileName, filePath, file: this.selectedUpdateFile }).toPromise();
      // For now, skip error destructuring.

      // Update the receipt record
      await this.http.put(`${this.apiUrl}/delivery-receipts/${receipt.id}`, {
        attached_file: fileName,
        received_by: receipt.received_by,
        delivered_date: receipt.delivered_date,
        delivered_time: receipt.delivered_time,
        status: 'Delivered'
      }).toPromise();

      // --- Update the project status to 'delivered' ---
      if (receipt.project_id) {
        await this.http.put(`${this.apiUrl}/projects/${receipt.project_id}/delivery-status`, {
          delivery_status: 'delivered'
        }).toPromise();
      }

      // --- Log activity for delivery ---
      await this.http.post(`${this.apiUrl}/activities`, {
      activity_type: 'project_delivered',
      project_id: receipt.project_id,
      message: `Project "${receipt.project_name}" delivered to ${receipt.received_by} on ${receipt.delivered_date}.`
    }).toPromise();

      this.snackBar.open('Delivery receipt updated successfully!', 'Close', { duration: 3000 });
      this.selectedUpdateFile = null;
      await this.loadReceipts();
      this.closeReceiptModal();
    } catch (error) {
      console.error('Error updating receipt:', error);
      this.snackBar.open('Failed to update delivery receipt', 'Close', { duration: 3000 });
    }
  }

  getStatusColor(status: string): string {
    return status === 'Delivered' ? 'primary' : 'accent';
  }

  getStatusClass(status: string): string {
  switch (status.toLowerCase()) {
    case 'delivered':
      return 'status-delivered';
    case 'pending':
      return 'status-pending';
    case 'processing':
      return 'status-processing';
    case 'cancelled':
      return 'status-cancelled';
    default:
      return 'status-pending';
  }
}

getStatusIcon(status: string): string {
  switch (status.toLowerCase()) {
    case 'delivered':
      return 'check_circle';
    case 'pending':
      return 'pending';
    case 'processing':
      return 'autorenew';
    case 'cancelled':
      return 'cancel';
    default:
      return 'hourglass_empty';
  }
}

getFileIcon(fileName: string): string {
  if (this.isImage(fileName)) {
    return 'image';
  } else if (this.isPdf(fileName)) {
    return 'picture_as_pdf';
  }
  return 'insert_drive_file';
}

onSidebarCollapsed(collapsed: boolean) {
  this.isCollapsed = collapsed;
  this.cdr.detectChanges();
}

// Add method to handle theme changes from sidebar
onSidebarThemeChange(theme: string) {
  // Update the document attribute to trigger CSS variable changes
  document.documentElement.setAttribute('data-theme', theme);
  this.cdr.detectChanges();
}

// Add method to initialize theme
private initializeTheme() {
  const savedTheme = localStorage.getItem('theme');
  const currentTheme = savedTheme || 'light';
  document.documentElement.setAttribute('data-theme', currentTheme);
}

// --- FULLY BACKEND-DRIVEN: Create a new delivery receipt ---
async createReceipt(receipt: DeliveryReceipt): Promise<void> {
  try {
    const response: any = await this.http.post(`${this.apiUrl}/delivery-receipts`, receipt).toPromise();
    this.snackBar.open('Delivery receipt created!', 'Close', { duration: 3000 });
    await this.loadReceipts();
  } catch (error) {
    console.error('Error creating receipt:', error);
    this.snackBar.open('Failed to create delivery receipt', 'Close', { duration: 3000 });
  }
}

// --- FULLY BACKEND-DRIVEN: Delete a delivery receipt ---
async deleteReceipt(id: string): Promise<void> {
  try {
    await this.http.delete(`${this.apiUrl}/delivery-receipts/${id}`).toPromise();
    this.snackBar.open('Delivery receipt deleted!', 'Close', { duration: 3000 });
    await this.loadReceipts();
  } catch (error) {
    console.error('Error deleting receipt:', error);
    this.snackBar.open('Failed to delete delivery receipt', 'Close', { duration: 3000 });
  }
}

onCustomPageSizeChange(event: Event) {
  this.rows = +(event.target as HTMLSelectElement).value;
  this.pageIndex = 0;
}

goToPage(page: number) {
  this.pageIndex = Math.max(0, Math.min(page, this.lastPage));
}

getPageStart(): number {
  return this.totalReceipts === 0 ? 0 : this.pageIndex * this.rows + 1;
}

getPageEnd(): number {
  return Math.min((this.pageIndex + 1) * this.rows, this.totalReceipts);
}

printReceiptModal() {
  const printContents = document.getElementById('printable-receipt-modal')?.innerHTML;
  if (!printContents) return;
  const printWindow = window.open('', '', 'height=900,width=700');
  if (!printWindow) return;
  printWindow.document.write(`
    <html>
      <head>
        <title>Delivery Receipt</title>
        <style>
          body { font-family: 'Inter', Arial, sans-serif; margin: 0; padding: 0; background: #f8fafc; color: #222; }
          .receipt-container { max-width: 600px; margin: 2rem auto; background: #fff; border-radius: 12px; box-shadow: 0 2px 12px rgba(36,39,112,0.08); border: 1.5px solid #e2e8f0; padding: 2.5rem 2.5rem 2rem 2.5rem; }
          .receipt-header { display: flex; align-items: center; gap: 1.5rem; border-bottom: 2px solid #e2e8f0; padding-bottom: 1.2rem; margin-bottom: 1.5rem; }
          .receipt-logo { width: 70px; height: 70px; object-fit: contain; border-radius: 8px; }
          .receipt-business { flex: 1; }
          .receipt-title { font-size: 2rem; font-weight: 800; color: #242770; margin: 0; letter-spacing: -0.01em; }
          .receipt-address { font-size: 1rem; color: #64748b; margin: 0.2rem 0 0 0; font-weight: 500; }
          .receipt-divider { border-top: 1.5px dashed #e2e8f0; margin: 1.5rem 0; }
          .receipt-section-title { font-size: 1.1rem; font-weight: 700; color: #242770; margin-bottom: 0.7rem; margin-top: 1.2rem; letter-spacing: 0.01em; }
          .info-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px 24px; }
          .info-item { margin-bottom: 0.2rem; }
          .info-label { font-size: 0.97rem; color: #64748b; font-weight: 600; }
          .info-value { font-size: 1.08rem; font-weight: 600; color: #222; }
          .status-badge { display: inline-flex; align-items: center; gap: 0.4rem; font-size: 1rem; font-weight: 700; color: #16a34a; }
          .receipt-footer { margin-top: 2.5rem; border-top: 1.5px solid #e2e8f0; padding-top: 1.5rem; display: flex; justify-content: space-between; align-items: flex-end; }
          .receipt-signature { text-align: right; margin-top: 2.5rem; }
          .signature-line { border-bottom: 1.5px solid #222; width: 220px; margin-bottom: 0.3rem; height: 2rem; }
          .signature-label { font-size: 0.97rem; color: #64748b; font-weight: 500; }
          .receipt-date { font-size: 0.97rem; color: #64748b; font-weight: 500; }
          .receipt-id { font-size: 0.97rem; color: #64748b; font-weight: 500; text-align: right; }
          .print-btn { display: block; margin: 2rem auto 0 auto; padding: 0.7rem 2rem; font-size: 1.1rem; background: #242770; color: #fff; border: none; border-radius: 8px; font-weight: 700; cursor: pointer; }
          @media print { .print-btn { display: none !important; } }
        </style>
      </head>
      <body>
        <div class="receipt-container">
          <div class="receipt-header">
            <img src="/images/quanby.png" class="receipt-logo" alt="Quanby Logo" />
            <div class="receipt-business">
              <div class="receipt-title">Quanby Solutions</div>
              <div class="receipt-address">123 Business St, Makati City, PH<br>+63 900 000 0000 &bull; support@quanby.com</div>
            </div>
            <div class="receipt-id">Receipt #: ${this.selectedReceipt?.id || ''}</div>
          </div>
          <div class="receipt-section-title">Project & Client</div>
          <div class="info-grid">
            <div class="info-item"><span class="info-label">Project Name</span><div class="info-value">${this.selectedReceipt?.project_name || ''}</div></div>
            <div class="info-item"><span class="info-label">Client</span><div class="info-value">${this.selectedReceipt?.client_name || ''}</div></div>
          </div>
          <div class="receipt-divider"></div>
          <div class="receipt-section-title">Delivery Details</div>
          <div class="info-grid">
            <div class="info-item"><span class="info-label">Expected Delivery</span><div class="info-value">${this.selectedReceipt?.delivery_date || 'Not specified'}</div></div>
            <div class="info-item"><span class="info-label">Status</span><div class="info-value"><span class="status-badge">${this.selectedReceipt?.status || ''}</span></div></div>
            <div class="info-item"><span class="info-label">Received By</span><div class="info-value">${this.selectedReceipt?.received_by || 'Not specified'}</div></div>
            <div class="info-item"><span class="info-label">Delivered Date</span><div class="info-value">${this.selectedReceipt?.delivered_date || 'Not delivered'}</div></div>
            <div class="info-item"><span class="info-label">Delivered Time</span><div class="info-value">${this.selectedReceipt?.delivered_time || 'Not specified'}</div></div>
          </div>
          <div class="receipt-footer">
            <div class="receipt-date">Date Issued: ${new Date().toLocaleDateString()}</div>
            <div class="receipt-signature">
              <div class="signature-line"></div>
              <div class="signature-label">Signature over Printed Name</div>
            </div>
          </div>
          <button class="print-btn" onclick="window.print()">Print</button>
        </div>
        <script>window.focus(); setTimeout(() => { window.print(); }, 300);</script>
      </body>
    </html>
  `);
  printWindow.document.close();
}

async downloadReceiptPdf() {
  if (!this.selectedReceipt) {
    this.snackBar.open('No receipt selected', 'Close', { duration: 3000 });
    return;
  }
  try {
    // Dynamically import pdf-lib only when needed
    const { PDFDocument, rgb, StandardFonts } = await import('pdf-lib');
    const pdfDoc = await PDFDocument.create();
    const page = pdfDoc.addPage([595, 842]); // A4 size
    const helvetica = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const helveticaBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
    let y = 800;
    const left = 50;
    const right = 545;
    const colGap = 30;
    const colWidth = 220;
    const labelColor = rgb(0.39, 0.46, 0.55); // #64748b
    const titleColor = rgb(0.14, 0.15, 0.44); // #242770
    const badgeDelivered = rgb(0.09, 0.64, 0.29); // #16a34a
    const badgeDelivering = rgb(0.85, 0.47, 0.02); // #d97706
    const dividerColor = rgb(0.89, 0.91, 0.94); // #e2e8f0
    const sectionTitleSize = 14;
    const labelSize = 11;
    const valueSize = 12;
    const sectionGap = 28;
    const rowGap = 18;
    const iconOffset = 18;

    // Header: Logo, Business Info, Receipt ID
    let logoHeight = 0;
    try {
      const logoUrl = '/images/quanby.png';
      const logoBytes = await fetch(logoUrl).then(res => res.arrayBuffer());
      const logoImg = await pdfDoc.embedPng(logoBytes);
      const imgWidth = 60, imgHeight = 60;
      page.drawImage(logoImg, { x: left, y: y - imgHeight + 10, width: imgWidth, height: imgHeight });
      logoHeight = imgHeight;
    } catch (e) {
      logoHeight = 0;
    }
    // Business Info (centered)
    page.drawText('Quanby Solutions', {
      x: left + 90,
      y: y,
      size: 18,
      font: helveticaBold,
      color: titleColor,
    });
    page.drawText('123 Business St, Makati City, PH', {
      x: left + 90,
      y: y - 16,
      size: 10,
      font: helvetica,
      color: labelColor,
    });
    page.drawText('+63 900 000 0000 • support@quanby.com', {
      x: left + 90,
      y: y - 28,
      size: 10,
      font: helvetica,
      color: labelColor,
    });
    // Receipt ID (right)
    page.drawText(`Receipt #: ${this.selectedReceipt.id}`, {
      x: right - 120,
      y: y,
      size: 10,
      font: helvetica,
      color: labelColor,
    });
    y -= Math.max(logoHeight, 50) + 10;
    // Dashed divider
    for (let i = left; i < right; i += 8) {
      page.drawLine({ start: { x: i, y: y }, end: { x: i + 4, y: y }, thickness: 1, color: dividerColor });
    }
    y -= sectionGap;

    // Project Information Section
    page.drawText('Project Information', { x: left, y, size: sectionTitleSize, font: helveticaBold, color: titleColor });
    // Info grid
    y -= rowGap;
    // Project Name
    page.drawText('Project Name', { x: left, y, size: labelSize, font: helveticaBold, color: labelColor });
    page.drawText(this.selectedReceipt.project_name || '', { x: left + colWidth, y, size: valueSize, font: helvetica });
    // Client
    page.drawText('Client', { x: left + colWidth + colGap, y, size: labelSize, font: helveticaBold, color: labelColor });
    page.drawText(this.selectedReceipt.client_name || '', { x: left + 2 * colWidth + colGap, y, size: valueSize, font: helvetica });
    y -= rowGap;
    // Status
    page.drawText('Status', { x: left, y, size: labelSize, font: helveticaBold, color: labelColor });
    // Status badge
    const status = this.selectedReceipt.status || '';
    let badgeColor = badgeDelivering;
    if (status === 'Delivered') badgeColor = badgeDelivered;
    page.drawRectangle({ x: left + colWidth, y: y - 2, width: 70, height: 16, color: badgeColor, borderColor: badgeColor });
    page.drawText(status, { x: left + colWidth + 8, y: y, size: 11, font: helveticaBold, color: rgb(1,1,1) });
    y -= sectionGap;
    // Dashed divider
    for (let i = left; i < right; i += 8) {
      page.drawLine({ start: { x: i, y: y }, end: { x: i + 4, y: y }, thickness: 1, color: dividerColor });
    }
    y -= sectionGap;

    // Delivery Details Section
    page.drawText('Delivery Details', { x: left, y, size: sectionTitleSize, font: helveticaBold, color: titleColor });
    y -= rowGap;
    // Expected Delivery
    page.drawText('Expected Delivery', { x: left, y, size: labelSize, font: helveticaBold, color: labelColor });
    page.drawText(this.selectedReceipt.delivery_date || 'Not specified', { x: left + colWidth, y, size: valueSize, font: helvetica });
    // Received By
    page.drawText('Received By', { x: left + colWidth + colGap, y, size: labelSize, font: helveticaBold, color: labelColor });
    page.drawText(this.selectedReceipt.received_by || 'Not specified', { x: left + 2 * colWidth + colGap, y, size: valueSize, font: helvetica });
    y -= rowGap;
    // Delivered Date
    page.drawText('Delivered Date', { x: left, y, size: labelSize, font: helveticaBold, color: labelColor });
    page.drawText(this.selectedReceipt.delivered_date || 'Not delivered', { x: left + colWidth, y, size: valueSize, font: helvetica });
    // Delivered Time
    page.drawText('Delivered Time', { x: left + colWidth + colGap, y, size: labelSize, font: helveticaBold, color: labelColor });
    page.drawText(this.selectedReceipt.delivered_time || 'Not specified', { x: left + 2 * colWidth + colGap, y, size: valueSize, font: helvetica });
    y -= sectionGap;
    // Dashed divider
    for (let i = left; i < right; i += 8) {
      page.drawLine({ start: { x: i, y: y }, end: { x: i + 4, y: y }, thickness: 1, color: dividerColor });
    }
    y -= sectionGap;

    // Footer: Date Issued and Signature
    page.drawText(`Date Issued: ${new Date().toLocaleDateString()}`, {
      x: left,
      y,
      size: 11,
      font: helvetica,
      color: labelColor,
    });
    // Signature line (right)
    page.drawLine({ start: { x: right - 240, y: y + 8 }, end: { x: right - 40, y: y + 8 }, thickness: 1.5, color: rgb(0.13,0.13,0.13) });
    page.drawText('Signature over Printed Name', {
      x: right - 200,
      y: y - 10,
      size: 10,
      font: helvetica,
      color: labelColor,
    });

    // Save and download
    const pdfBytes = await pdfDoc.save();
    this.downloadPDF(pdfBytes, `DeliveryReceipt_${this.selectedReceipt.id}.pdf`);
  } catch (err: any) {
    console.error('Error exporting delivery receipt PDF:', err);
    this.snackBar.open('Failed to export delivery receipt as PDF', 'Close', { duration: 3000 });
  }
}

private downloadPDF(pdfBytes: Uint8Array, filename: string): boolean {
  try {
    const blob = new Blob([pdfBytes], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 5000);
    return true;
  } catch (error) {
    console.error('Download failed:', error);
    return false;
  }
}
}
