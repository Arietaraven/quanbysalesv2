import { Component, OnInit, ViewChild, AfterViewInit, ChangeDetectorRef } from '@angular/core';
import { ClientService } from '../../services/client.service';
import { DialogService, DynamicDialogRef } from 'primeng/dynamicdialog';
import { CommonModule } from '@angular/common';
import { SidebarComponent } from '../../nav/sidebar/sidebar.component';
import { ProjectDetailsComponent } from '../project-details/project-details.component';
import { MatTableModule } from '@angular/material/table';
import { MatPaginatorModule, MatPaginator, PageEvent } from '@angular/material/paginator';
import { MatChipsModule } from '@angular/material/chips';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatCardModule } from '@angular/material/card';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTableDataSource } from '@angular/material/table';
import { DialogModule } from 'primeng/dialog';
import { BreadcrumbComponent } from '../../breadcrumb/breadcrumb.component';
import { FormsModule } from '@angular/forms'; // <-- Add this import



interface PaginatedResponse {
  data: any[];
  total: number;
}

@Component({
  selector: 'app-client-list',
  standalone: true,
  imports: [
    CommonModule,
    SidebarComponent,
    MatTableModule,
    MatPaginatorModule,
    MatChipsModule,
    MatIconModule,
    MatButtonModule,
    MatTooltipModule,
    MatCardModule,
    MatProgressSpinnerModule,
    DialogModule,
    BreadcrumbComponent,
    FormsModule
  ],
  templateUrl: './client-list.component.html',
  styleUrls: ['./client-list.component.css'],
  providers: [DialogService]
})
export class ClientListComponent implements OnInit, AfterViewInit {
  dataSource: MatTableDataSource<any>;
  allClients: any[] = [];
  pageSize = 5;
  pageIndex = 0;
  totalItems = 0;
  loading: boolean = true;
  ref: DynamicDialogRef | undefined;
  displayedColumns: string[] = ['client', 'contact', 'address', 'projects', 'actions'];
  @ViewChild(MatPaginator) paginator!: MatPaginator;
  displayProjectDetails: boolean = false;
  selectedClient: any = null;
  selectedProjectIndex: number = 0;
  isCollapsed = false;
  openMenuClientId: string | null = null;
  private lastOpenTime = 0;
  clientSearchTerm: string = '';

  constructor(
    private clientService: ClientService,
    private dialogService: DialogService,
    private cdr: ChangeDetectorRef
  ) {
    this.dataSource = new MatTableDataSource<any>([]);
  }

  async ngOnInit(): Promise<void> {
     document.addEventListener('click', this.handleDocumentClick);
    // Initialize theme state
    this.initializeTheme();
    // Load all clients at once
    const response = await this.clientService.getProjectsGroupedByClient(0, 10000); // Large enough limit
    this.allClients = response.data.map((client, index) => ({
      client_name: client.client_name || client.name || '',
      client_email: client.client_email || client.email || '',
      client_phone: client.client_phone || client.phone || '',
      client_address: client.client_address || client.address || '',
      projects: client.projects || [],
      _uid: client.client_id || client.id || `temp-${index}-${Date.now()}`
    }));
    this.totalItems = this.allClients.length;
    this.loading = false;
  }

  ngAfterViewInit() {
    if (this.paginator) {
      // Subscribe to paginator events
      this.paginator.page.subscribe((event: PageEvent) => {
        this.pageSize = event.pageSize;
        this.pageIndex = event.pageIndex;
        // No data reload!
      });
    }
  }



toggleActionMenu(clientId: string): void {
  const now = Date.now();

  // Debounce rapid clicks
  if (now - this.lastOpenTime < 300) {
    return;
  }
  this.lastOpenTime = now;

  // Close if clicking the same menu
  if (this.openMenuClientId === clientId) {
    this.openMenuClientId = null;
  } else {
    this.openMenuClientId = clientId;
  }

  // Force change detection
  this.cdr.detectChanges();
}


closeActionMenu() {
  this.openMenuClientId = null;
}

  // Add method to initialize theme
  private initializeTheme() {
    const savedTheme = localStorage.getItem('theme');
    const currentTheme = savedTheme || 'light';
    document.documentElement.setAttribute('data-theme', currentTheme);
  }

  // Add method to handle theme changes from sidebar
  onSidebarThemeChange(theme: string) {
    // Update the document attribute to trigger CSS variable changes
    document.documentElement.setAttribute('data-theme', theme);
    this.cdr.detectChanges();
  }

  // Add method to handle sidebar collapse
  onSidebarCollapsed(collapsed: boolean) {
    this.isCollapsed = collapsed;
  }

    get lastPage(): number {
    return Math.max(Math.ceil(this.totalItems / this.pageSize) - 1, 0);
  }

  getPageStart(): number {
    return this.totalItems === 0 ? 0 : this.pageIndex * this.pageSize + 1;
  }

  getPageEnd(): number {
    return Math.min((this.pageIndex + 1) * this.pageSize, this.totalItems);
  }

  onCustomPageSizeChange(event: Event) {
    this.pageSize = +(event.target as HTMLSelectElement).value;
    this.pageIndex = 0;
    console.log('[onCustomPageSizeChange] New pageSize:', this.pageSize); // Debug log
    // this.loadProjects(); // This line is removed as per the new_code
  }

  goToPage(page: number) {
    this.pageIndex = Math.max(0, Math.min(page, this.lastPage));
    // this.loadProjects(); // This line is removed as per the new_code
  }

  getFilteredClients() {
    const term = this.clientSearchTerm.trim().toLowerCase();
    let filtered = this.allClients;
    if (term) {
      filtered = filtered.filter(
        client =>
          (client.client_name && client.client_name.toLowerCase().includes(term)) ||
          (client.client_email && client.client_email.toLowerCase().includes(term)) ||
          (client.client_phone && client.client_phone.toLowerCase().includes(term)) ||
          (client.client_address && client.client_address.toLowerCase().includes(term))
      );
    }
    this.totalItems = filtered.length;
    // Reset pageIndex if out of range
    const maxPage = Math.max(0, Math.ceil(filtered.length / this.pageSize) - 1);
    if (this.pageIndex > maxPage) {
      this.pageIndex = 0;
    }
    return filtered;
  }

  getPaginatedClients() {
    const filtered = this.getFilteredClients();
    const start = this.pageIndex * this.pageSize;
    return filtered.slice(start, start + this.pageSize);
  }

  onPageChange(event: PageEvent): void {
    this.pageSize = event.pageSize;
    this.pageIndex = event.pageIndex;
    // No data reload!
  }

  showClientDetails(client: any): void {
    this.selectedClient = client;
    this.selectedProjectIndex = 0;
    this.displayProjectDetails = true;
  }

  selectProject(index: number): void {
    this.selectedProjectIndex = index;
  }

  getSelectedProject(): any {
    if (!this.selectedClient?.projects?.length) return {};
    return this.selectedClient.projects[this.selectedProjectIndex] || this.selectedClient.projects[0];
  }

  closeProjectDetails(): void {
    this.displayProjectDetails = false;
    this.selectedClient = null;
    this.selectedProjectIndex = 0;
  }

  getTotalProjects(): number {
    return this.allClients.reduce((total, client) => total + (client.projects?.length || 0), 0);
  }

  getProjectCountClass(count: number): string {
    if (count === 0) return 'projects-badge-danger';
    if (count < 3) return 'projects-badge-warning';
    if (count < 5) return 'projects-badge-info';
    return 'projects-badge-success';
  }

  getProjectCountColor(count: number): string {
    if (count === 0) return 'danger';
    if (count < 3) return 'warning';
    if (count < 5) return 'info';
    return 'success';
  }

  getTotalProjectValue(): number {
    if (!this.selectedClient?.projects?.length) return 0;
    return this.selectedClient.projects.reduce((total: number, project: any) => total + (project.total || 0), 0);
  }

  getAverageProjectValue(): number {
    if (!this.selectedClient?.projects?.length) return 0;
    const totalValue = this.getTotalProjectValue();
    return totalValue / this.selectedClient.projects.length;
  }

 ngOnDestroy(): void {
    if (this.ref) {
      this.ref.close();
    }
    document.removeEventListener('click', this.handleDocumentClick);
  }

handleDocumentClick = (event: MouseEvent) => {
  if (!this.openMenuClientId) return;

  const target = event.target as HTMLElement;
  const clickedInside = target.closest('.action-menu-wrapper');

  if (!clickedInside) {
    this.closeActionMenu();
    this.cdr.detectChanges();
  }
};
}