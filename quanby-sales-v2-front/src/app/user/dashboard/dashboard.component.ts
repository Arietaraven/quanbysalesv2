import { Component, OnInit, AfterViewInit, ChangeDetectorRef, ViewChild, ElementRef, OnDestroy, Renderer2, Inject } from '@angular/core';
import { SupabaseService } from '../../services/supabase.service';
import { CostUpdateService } from '../../services/cost-update.service';
import { CommonModule, NgIf, NgFor } from '@angular/common';
import { SidebarComponent } from '../../nav/sidebar/sidebar.component';
import { BreadcrumbComponent } from '../../breadcrumb/breadcrumb.component';
import { MatCardModule } from '@angular/material/card';
import { MatSelectModule } from '@angular/material/select';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { Router } from '@angular/router';
import { RouterModule } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatNativeDateModule } from '@angular/material/core';
import { MatPaginatorModule } from '@angular/material/paginator';
import Chart from 'chart.js/auto';
import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';
import { FilterPipe } from './filter.pipe';
import { DOCUMENT } from '@angular/common';

// Define ChartOptions type for Chart.js
export type ChartOptions = {
  series: any[];
  chart: any;
  xaxis: any;
  stroke: any;
  tooltip: any;
  dataLabels: any;
  legend: any;
  fill: any;
  markers: any;
  yaxis: any;
  grid: any;
};

interface TimeframeOption {
  label: string;
  value: string;
}

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [
    CommonModule,
    NgFor,
    SidebarComponent,
    BreadcrumbComponent,
    MatCardModule,
    MatSelectModule,
    MatIconModule,
    MatProgressSpinnerModule,
    FormsModule,
    MatCheckboxModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatDatepickerModule,
    MatNativeDateModule,
    MatPaginatorModule,
    // FilterPipe
    RouterModule,
  ],
  templateUrl: './dashboard.component.html',
  styleUrls: ['./dashboard.component.css']
})
export class DashboardComponent implements OnInit, AfterViewInit, OnDestroy {
  isCollapsed = false;

  userEmail: string | null = null;
  userId: string | null = null;
  selectedEquipmentId: string | null = null;
  costHistory: any[] = [];
  equipmentList: any[] = [];
  costChart: Chart | null = null;
  totalEquipment: number = 0;
  recentActivities: any[] = [];
  paginatedActivities: any[] = [];
  currentPage: number = 0;
  pageSize: number = 3;
  totalPages: number = 0;
  borrowedEquipment: number = 0;
  totalSuppliers: number = 0;
  usedInProjects: number = 0;
  updatedEquipmentList: any[] = [];
  lowStockEquipment: any[] = [];
  lowStockCount: number = 0; // ✅ Declare the property
  totalPagesArray: (number | string)[] = [];
  filter = {
    startDate: '',
    endDate: '',
    message: ''
  };
  filteredActivities: any[] = [];
  selectedEquipmentSuppliers: {id: string, name: string}[] = [];
  selectedSuppliers: string[] = [];
  supplierColors: string[] = [];
  filteredCostHistory: any[] = [];

  selectedTimeframe = 'all';
  priceChangePercentage: number | null = null;
  currentAveragePrice: number | null = null;
  lowestPrice: number | null = null;
  highestPrice: number | null = null;
  currentPrice: number | null = null;
  lowestPriceDate: string | null = null;
  highestPriceDate: string | null = null;

  isLoading: boolean = true;

  // Historical data arrays
  supplierHistory: number[] = [];
  equipmentHistory: number[] = [];
  borrowedHistory: number[] = [];
  projectsHistory: number[] = [];

  // Add property to track if showing aggregate data
  isShowingAggregateData: boolean = false;

  rankedSuppliers: any[] = [];
  topSupplierName: string = '';
  rankingFilter: string = 'overall';
  lastUpdated: Date = new Date();
  isExporting: boolean = false; // Add loading state for export

  paginatedSuppliers: any[] = []; // Suppliers to display on current page
  itemsPerPage: number = 5;

  isLoaded = false;

  @ViewChild('costChart') costChartElement!: any;
  public chartOptions: Partial<ChartOptions> = {};

  legendSuppliers: string[] = [];

  declare chartColors: string[];

  equipmentDropdownFilter: string = '';

  dropdownOpen = false;
  private dropdownClickListener: any;

  // Add these properties for the Top Ranked Supplier card
  public topSupplierScore: number = 95; // Default demo value
  public topSupplierRank: number = 1;   // Default demo value
  public topSupplierDescription: string = 'Consistently delivers high quality and value.';

  exportDropdownOpen = false;
  rankingExportDropdownOpen = false;

  // Add supplier pagination state
  supplierCurrentPage: number = 0;
  supplierTotalPages: number = 0;

  private costUpdateSubscription?: any;

  constructor(
    private supabaseService: SupabaseService,
    private costUpdateService: CostUpdateService,
    private cdr: ChangeDetectorRef,
    private router: Router,
    private renderer: Renderer2,
    @Inject(DOCUMENT) private document: Document
  ) {}

  async ngOnInit() {
    this.loadUserEmail();
    const rawEquipmentList = await this.supabaseService.getForSaleEquipment() || [];

    // Group equipment by model while preserving all individual records
    const equipmentGroups = new Map<string, any[]>();
    rawEquipmentList.forEach(item => {
        const groupKey = item.model?.trim() || item.name?.trim() || 'uncategorized';
        if (!equipmentGroups.has(groupKey)) {
            equipmentGroups.set(groupKey, []);
        }
        equipmentGroups.get(groupKey)?.push(item);
    });

    this.equipmentList = Array.from(equipmentGroups.entries()).map(([model, items]) => ({
        id: items[0].id,
        model: model,
        name: items[0].name,
        allItems: items
    }));

    this.equipmentList.sort((a, b) => a.model.localeCompare(b.model));

    this.totalEquipment = rawEquipmentList.length;
    this.borrowedEquipment = await this.supabaseService.getBorrowedEquipmentCount();
    this.cdr.detectChanges();

    const suppliers = await this.supabaseService.getSuppliers();
    this.totalSuppliers = suppliers.length;
    this.usedInProjects = await this.supabaseService.getUsedInProjectsCount();

    // Fetch recent activities
    this.recentActivities = await this.supabaseService.getRecentActivities();

    // Sort activities by timestamp (newest first)
    this.recentActivities.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

    // Call the function to compute low-stock items
    this.computeLowStock();

    this.updatePagination();

    // Load other data
    await this.loadHistoricalData();
    await this.loadSupplierRanking();
    this.completeLoading();

    // Show aggregate data by default when no equipment is selected
    await this.loadAggregateCostData();

    if (this.isLoading) {
      this.renderer.addClass(this.document.body, 'no-scroll');
    }

    // Subscribe to cost update events
    this.costUpdateSubscription = this.costUpdateService.onCostUpdate().subscribe(event => {
      if (event) {
        console.log('Cost update detected in dashboard, refreshing data...');
        this.refreshDashboardData();
      }
    });
  }

  ngDoCheck() {
    if (this.isLoading) {
      this.renderer.addClass(this.document.body, 'no-scroll');
    } else {
      this.renderer.removeClass(this.document.body, 'no-scroll');
    }
  }

  ngOnDestroy() {
    if (this.dropdownClickListener) {
      document.removeEventListener('click', this.dropdownClickListener);
    }
    if (this.costUpdateSubscription) {
      this.costUpdateSubscription.unsubscribe();
    }
    this.renderer.removeClass(this.document.body, 'no-scroll');
  }

  // Method to refresh dashboard data when cost updates occur
  async refreshDashboardData(): Promise<void> {
    if (this.selectedEquipmentId) {
      // If a specific equipment is selected, refresh its cost history
      await this.fetchCostHistoryWithLatestSupplierName(this.selectedEquipmentId);
    } else {
      // If showing aggregate data, refresh aggregate cost data
      await this.loadAggregateCostData();
    }
  }

  navigateTo(route: string) {
    this.router.navigate([route]);
  }

  getActivityTypeClass(type: string): string {
    switch (type) {
      case 'info': return 'info';
      case 'success': return 'success';
      case 'warning': return 'warning';
      case 'error': return 'error';
      default: return 'info';
    }
  }

  exportChartData() {
    // Implement export functionality (CSV, PNG, etc.)
    console.log('Exporting chart data...');
    // You can implement actual export logic here
    // For example, export as CSV:
    this.exportAsCSV();
  }

  exportAsCSV() {
    const data = this.filteredCostHistory.length ? this.filteredCostHistory : this.costHistory;
    if (!data.length) {
      alert('No cost history data to export.');
      return;
    }

    const headers = ['Date', 'Supplier', 'Supplier Cost', 'SRP'];
    const csvRows = [];
    csvRows.push(headers.join(','));

    data.forEach(entry => {
      const row = [
        entry.date_updated,
        entry.supplier || 'N/A',
        entry.supplier_cost,
        entry.srp
      ];
      csvRows.push(row.join(','));
    });

    const csvContent = csvRows.join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv' });
    console.log('[Export] CSV Blob size:', blob.size);
    if (blob.size === 0) {
      console.warn('[Export] CSV Blob is empty!');
    }
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.setAttribute('hidden', '');
    a.setAttribute('href', url);
    a.setAttribute('download', `supplier_ranking_${new Date().toISOString().slice(0,10)}.csv`);
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);

    // Fallback: Add a visible download link for 10 seconds
    const fallbackBlob = new Blob([csvContent], { type: 'text/csv' });
    const fallbackUrl = window.URL.createObjectURL(fallbackBlob);
    const fallbackCSV = document.createElement('a');
    fallbackCSV.href = fallbackUrl;
    fallbackCSV.download = a.getAttribute('download')!;
    fallbackCSV.textContent = 'Click here to download Supplier Ranking CSV';
    fallbackCSV.style.position = 'fixed';
    fallbackCSV.style.bottom = '32px';
    fallbackCSV.style.right = '32px';
    fallbackCSV.style.background = '#242770';
    fallbackCSV.style.color = 'white';
    fallbackCSV.style.padding = '12px 20px';
    fallbackCSV.style.borderRadius = '8px';
    fallbackCSV.style.zIndex = '9999';
    fallbackCSV.style.fontSize = '16px';
    fallbackCSV.style.boxShadow = '0 4px 16px rgba(36,39,112,0.15)';
    fallbackCSV.style.textDecoration = 'none';
    fallbackCSV.style.transition = 'opacity 0.3s';
    document.body.appendChild(fallbackCSV);
    setTimeout(() => {
      fallbackCSV.style.opacity = '0';
      setTimeout(() => {
        document.body.removeChild(fallbackCSV);
        window.URL.revokeObjectURL(fallbackUrl);
      }, 500);
    }, 10000);
  }

  getLatestSupplierPrice(supplierId: string): number | null {
    if (!this.costHistory.length) return null;
    const supplierName = this.selectedEquipmentSuppliers.find(s => s.id === supplierId)?.name;
    if (!supplierName) return null;

    const supplierEntries = this.costHistory
      .filter(entry => entry.supplier === supplierName)
      .sort((a, b) => new Date(b.date_updated).getTime() - new Date(a.date_updated).getTime());

    return supplierEntries[0]?.supplier_cost || null;
  }

  getLatestSrpPrice(): number | null {
    if (!this.costHistory.length) return null;

    const sorted = [...this.costHistory].sort((a, b) =>
      new Date(b.date_updated).getTime() - new Date(a.date_updated).getTime());

    return sorted[0]?.srp || null;
  }

  changeTimeframe(timeframe: string) {
    this.selectedTimeframe = timeframe;
    // this.updateChartWithTimeframe();
  }

  calculateChartStats(data: any[]) {
    if (data.length === 0) {
      this.priceChangePercentage = null;
      this.currentAveragePrice = null;
      this.lowestPrice = null;
      this.highestPrice = null;
      this.currentPrice = null;
      this.lowestPriceDate = null;
      this.highestPriceDate = null;
      return;
    }

    // Sort chronologically
    const sortedData = [...data].sort((a, b) =>
      new Date(a.date_updated).getTime() - new Date(b.date_updated).getTime());

    // Get first and last prices (using supplier cost)
    const firstPrice = sortedData[0].supplier_cost;
    const lastPrice = sortedData[sortedData.length - 1].supplier_cost;

    // Calculate percentage change
    this.priceChangePercentage = ((lastPrice - firstPrice) / firstPrice) * 100;

    // Calculate current average (average of last 3 entries)
    const lastThree = sortedData.slice(-3).map(entry => entry.supplier_cost);
    this.currentAveragePrice = lastThree.reduce((sum, price) => sum + price, 0) / lastThree.length;

    // Find lowest and highest prices
    const prices = sortedData.map(entry => entry.supplier_cost);
    this.lowestPrice = Math.min(...prices);
    this.highestPrice = Math.max(...prices);

    // Find dates for lowest and highest prices
    this.lowestPriceDate = sortedData.find(entry => entry.supplier_cost === this.lowestPrice)?.date_updated;
    this.highestPriceDate = sortedData.find(entry => entry.supplier_cost === this.highestPrice)?.date_updated;

    // Current price
    this.currentPrice = lastPrice;
  }

  getActivityIcon(type: string): string {
    switch (type) {
      case 'info': return 'fas fa-info-circle';
      case 'success': return 'fas fa-check-circle';
      case 'warning': return 'fas fa-exclamation-triangle';
      case 'error': return 'fas fa-times-circle';
      default: return 'fas fa-info-circle';
    }
  }

  onPageChange(event: any) {
    this.currentPage = event.pageIndex;
    this.pageSize = event.pageSize;
    this.updatePagination();
  }

  applyActivityFilter() {
    const { startDate, endDate, message } = this.filter;
    const start = startDate ? new Date(startDate) : null;
    const end = endDate ? new Date(endDate) : null;

    this.filteredActivities = this.recentActivities.filter(activity => {
      const activityDate = new Date(activity.timestamp);
      const messageMatch = message ? activity.message.toLowerCase().includes(message.toLowerCase()) : true;
      const startMatch = start ? activityDate >= start : true;
      const endMatch = end ? activityDate <= end : true;

      return messageMatch && startMatch && endMatch;
    });

    // Reset to first page after filtering
    this.currentPage = 0;

    this.updatePagination();
  }

  computeLowStock() {
    const groupedStock: { [key: string]: { model: string; stock: number } } = {};
    const lowStockThreshold = 3;

    // Group by model and sum quantities
    this.equipmentList.forEach(equipmentGroup => {
      equipmentGroup.allItems.forEach((item: any) => {
        const modelKey = item.model?.trim().toLowerCase() || 'uncategorized';

        if (!groupedStock[modelKey]) {
          groupedStock[modelKey] = {
            model: item.model || 'Unspecified Model',
            stock: 0
          };
        }

        groupedStock[modelKey].stock += Number(item.quantity) || 0;
      });
    });

    this.updatedEquipmentList = Object.values(groupedStock);
    this.lowStockEquipment = this.updatedEquipmentList.filter(item => item.stock < lowStockThreshold);
    this.lowStockCount = this.lowStockEquipment.length;
  }

  ngAfterViewInit() {
    this.initializeChart();
  }

  async loadUserEmail() {
    const user: any = await this.supabaseService.getUser();
    this.userEmail = user?.email || 'Guest';
  }

  async onEquipmentChange(event: any) {
    const selectedModel = event.target.value;
    this.costHistory = [];
    this.selectedEquipmentSuppliers = [];
    this.selectedSuppliers = [];

    if (!selectedModel) {
      await this.loadAggregateCostData();
      return;
    } else {
      this.isShowingAggregateData = false;
    }

    // Fetch the equipment by model to get its ID
    const { data: equipmentData, error: equipmentError } = await this.supabaseService
      .from('equipments')
      .select('*')
      .eq('model', selectedModel);

    if (equipmentError || !equipmentData || equipmentData.length === 0) {
      console.error('Error fetching equipment:', equipmentError);
      return;
    }

    // Use the first equipment's ID (or adjust as needed)
    const equipmentId = equipmentData[0].id;
    await this.fetchCostHistoryWithLatestSupplierName(equipmentId);
  }

  // Add this method to fetch cost history with the latest supplier name
  async fetchCostHistoryWithLatestSupplierName(selectedEquipmentId: string) {
    const { data, error } = await this.supabaseService
      .from('equipment_cost_history')
      .select('*, suppliers:supplier_id (supplier_name)')
      .eq('equipment_id', selectedEquipmentId)
      .order('date_updated', { ascending: true });

    if (error) {
      console.error('Error fetching cost history:', error);
      this.costHistory = [];
      this.selectedEquipmentSuppliers = [];
      return;
    }

    // Map to use the latest supplier name for display and flag legacy suppliers
    this.costHistory = (data || []).map(entry => ({
      ...entry,
      supplier_display_name: entry.suppliers?.supplier_name || entry.supplier,
      is_legacy_supplier: !entry.supplier_id || !entry.suppliers
    }));

    // Set unique suppliers for filter/legend
    const supplierNames = [...new Set(this.costHistory.map(item => item.supplier_display_name).filter(Boolean))];
    this.selectedEquipmentSuppliers = supplierNames.map(name => ({ id: name, name }));

    this.updateChart();
  }

  // Add method to clear selection and return to aggregate view
  clearEquipmentSelection() {
    console.log('Clearing equipment selection');
    this.selectedEquipmentId = null;
    this.loadAggregateCostData();
  }

  // Helper methods
  private findSupplierId(supplierName: string, suppliers: any[]): string | null {
    if (!supplierName) return null;
    const found = suppliers.find(s => s.name === supplierName);
    return found ? found.id : null;
  }

  private getUniqueSuppliers(costData: any[], allSuppliers: any[]): {id: string, name: string}[] {
    // Use supplier_display_name for legend/chart
    const supplierNames = [...new Set(costData.map(item => item.supplier_display_name).filter(Boolean))];
    return supplierNames.map(name => ({ id: name, name }));
  }

  private generateColorPalette(count: number): void {
    // Modern, professional color palette
    const professionalColors = [
      '#3B82F6', // Blue
      '#10B981', // Green
      '#F59E0B', // Amber
      '#EF4444', // Red
      '#8B5CF6', // Purple
      '#06B6D4', // Cyan
      '#F97316', // Orange
      '#EC4899', // Pink
      '#84CC16', // Lime
      '#6366F1', // Indigo
      '#14B8A6', // Teal
      '#F43F5E'  // Rose
    ];
    
    this.supplierColors = Array.from({length: count}, (_, i) => {
      return professionalColors[i % professionalColors.length];
    });
  }

  // Add these methods to your DashboardComponent
  toggleSupplierSelection(supplierId: string): void {
    if (this.selectedSuppliers.includes(supplierId)) {
      this.selectedSuppliers = this.selectedSuppliers.filter(id => id !== supplierId);
    } else {
      this.selectedSuppliers = [...this.selectedSuppliers, supplierId];
    }
    this.updateChart();
  }

  selectAllSuppliers(): void {
    this.selectedSuppliers = this.selectedEquipmentSuppliers.map(s => s.id);
    this.updateChart();
  }

  clearSupplierSelection(): void {
    this.selectedSuppliers = [];
    this.updateChart();
  }

  printRecentActivities() {
    const printWindow = window.open('', '', 'height=500,width=800');

    // Use recentActivities if no filter is applied
    const activitiesToPrint = this.filteredActivities.length ? this.filteredActivities : this.recentActivities;

    console.log(activitiesToPrint); // Debugging

    if (printWindow) {
      // Write initial HTML for the print window
      printWindow.document.write('<html><head><title>Recent Activities</title></head><body>');
      printWindow.document.write('<h2>Recent Activities</h2>');

      // Add activities to the print window
      activitiesToPrint.forEach(activity => {
        const formattedTimestamp = activity.timestamp ?
          new Date(activity.timestamp).toLocaleString('en-US', {
            weekday: 'short', year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: 'numeric', hour12: true
          }) : 'Unknown Time';

        printWindow.document.write(`
          <p><strong>Activity:</strong> ${activity.message}</p>
          <p><strong>Date:</strong> ${formattedTimestamp}</p>
          <hr>
        `);
      });

      // Close the document, allowing it to fully load
      printWindow.document.write('</body></html>');
      printWindow.document.close();

      // Delay the print action to ensure everything is rendered
      setTimeout(() => {
        printWindow.print();
      }, 500);
    } else {
      console.error('Failed to open print window');
    }
  }

  initializeChart() {
    const canvas = document.getElementById('costChart') as HTMLCanvasElement;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    
    // Modern, professional color scheme
    const gradientSupplier = ctx.createLinearGradient(0, 0, 0, 400);
    gradientSupplier.addColorStop(0, 'rgba(239, 68, 68, 0.15)');
    gradientSupplier.addColorStop(0.5, 'rgba(239, 68, 68, 0.08)');
    gradientSupplier.addColorStop(1, 'rgba(239, 68, 68, 0)');
    
    const gradientSRP = ctx.createLinearGradient(0, 0, 0, 400);
    gradientSRP.addColorStop(0, 'rgba(6, 182, 212, 0.15)');
    gradientSRP.addColorStop(0.5, 'rgba(6, 182, 212, 0.08)');
    gradientSRP.addColorStop(1, 'rgba(6, 182, 212, 0)');
    
    this.costChart = new Chart(ctx, {
      type: 'line',
      data: {
        labels: [],
        datasets: [
                      {
              label: 'Supplier Cost',
              data: [],
              borderColor: '#EF4444',
              backgroundColor: gradientSupplier,
              borderWidth: 2,
              tension: 0.2,
              fill: true,
              pointBackgroundColor: '#EF4444',
              pointBorderColor: '#ffffff',
              pointRadius: 3,
              pointHoverRadius: 5,
              pointBorderWidth: 2,
              pointHitRadius: 10
            },
            {
              label: 'Your Retail Price (SRP)',
              data: [],
              borderColor: '#06B6D4',
              backgroundColor: gradientSRP,
              borderWidth: 2,
              tension: 0.2,
              fill: true,
              pointBackgroundColor: '#06B6D4',
              pointBorderColor: '#ffffff',
              pointRadius: 3,
              pointHoverRadius: 5,
              pointBorderWidth: 2,
              pointHitRadius: 10
            }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          tooltip: {
            backgroundColor: 'rgba(17, 24, 39, 0.95)',
            titleColor: '#ffffff',
            bodyColor: '#e5e7eb',
            titleFont: { 
              size: 13, 
              weight: 'bold' 
            },
            bodyFont: { 
              size: 12 
            },
            padding: 12,
            displayColors: true,
            cornerRadius: 8,
            callbacks: {
              label: function (context) {
                const chart = context.chart;
                const supplierNames = (chart.options?.plugins?.tooltip as any)?._supplierNames
                  || (chart as any)._supplierNames
                  || (chart as any).config?._config?._supplierNames;
                const idx = context.dataIndex;
                let label = '';
                if (context.dataset.label === 'Supplier Cost') {
                  // Show supplier name for Supplier Cost
                  if (supplierNames && supplierNames[idx]) {
                    label = `Supplier: ${supplierNames[idx]} - ₱${Number(context.parsed.y).toLocaleString()}`;
                  } else {
                    label = `Supplier Cost: ₱${Number(context.parsed.y).toLocaleString()}`;
                  }
                } else if (context.dataset.label === 'SRP' || context.dataset.label === 'Your Retail Price (SRP)') {
                  label = `SRP: ₱${Number(context.parsed.y).toLocaleString()}`;
                } else {
                  label = `${context.dataset.label}: ₱${Number(context.parsed.y).toLocaleString()}`;
                }
                return label;
              }
            }
          },
          legend: {
            display: false
          }
        },
        scales: {
          y: {
            beginAtZero: false,
            grid: {
              color: 'rgba(156, 163, 175, 0.1)'
            },
            ticks: {
              font: {
                size: 11,
                family: 'Inter, system-ui, sans-serif'
              },
              color: '#6B7280',
              padding: 8,
              callback: function(value) {
                const numericValue = Number(value);
                if (numericValue >= 1_000_000) return `₱${(numericValue / 1_000_000).toFixed(1)}M`;
                if (numericValue >= 1_000) return `₱${(numericValue / 1_000).toFixed(1)}K`;
                return `₱${numericValue}`;
              }
            }
          },
          x: {
            grid: {
              display: false
            },
            ticks: {
              font: {
                size: 11,
                family: 'Inter, system-ui, sans-serif'
              },
              color: '#6B7280',
              padding: 8
            }
          }
        },
        elements: {
          line: {
            cubicInterpolationMode: 'monotone'
          }
        },
        interaction: {
          intersect: false,
          mode: 'index'
        }
      }
    });
  }

  updateChart() {
    console.log('updateChart called - isShowingAggregateData:', this.isShowingAggregateData);
    console.log('updateChart called - costHistory length:', this.costHistory.length);

    // For aggregate data, show all data without filtering
    let filteredCostHistory = this.costHistory;

    // Only filter by selected suppliers if NOT showing aggregate data
    if (!this.isShowingAggregateData) {
      filteredCostHistory = this.selectedSuppliers.length > 0
        ? this.costHistory.filter(entry =>
            this.selectedSuppliers.includes(
              this.selectedEquipmentSuppliers.find(s => s.name === entry.supplier_display_name)?.id || ''
            )
          )
        : this.costHistory;
    }

    if (!filteredCostHistory.length) {
      console.log('No filtered cost history data');
      return;
    }

    const labels = filteredCostHistory.map((entry: any) => {
      const date = new Date(entry.date_updated);
      return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    });
    // --- FIX: supplierCosts is array of numbers, supplierNames is parallel array ---
    const supplierCosts = filteredCostHistory.map((entry: any) => entry.supplier_cost);
    const supplierNames = filteredCostHistory.map((entry: any) => entry.supplier_display_name || entry.supplier || 'N/A');
    const srpCosts = filteredCostHistory.map((entry: any) => entry.srp);
    // Store supplierNames for tooltip access
    (this as any)._supplierNames = supplierNames;

    // If chart doesn't exist, create it
    if (!this.costChart) {
      const canvas = document.getElementById('costChart') as HTMLCanvasElement;
      if (!canvas) {
        console.log('Canvas not found');
        return;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        console.log('No context');
        return;
      }

      // Modern, professional color scheme
      const gradientSupplier = ctx.createLinearGradient(0, 0, 0, 400);
      gradientSupplier.addColorStop(0, 'rgba(239, 68, 68, 0.15)');
      gradientSupplier.addColorStop(0.5, 'rgba(239, 68, 68, 0.08)');
      gradientSupplier.addColorStop(1, 'rgba(239, 68, 68, 0)');
      
      const gradientSRP = ctx.createLinearGradient(0, 0, 0, 400);
      gradientSRP.addColorStop(0, 'rgba(6, 182, 212, 0.15)');
      gradientSRP.addColorStop(0.5, 'rgba(6, 182, 212, 0.08)');
      gradientSRP.addColorStop(1, 'rgba(6, 182, 212, 0)');

      this.costChart = new Chart(ctx, {
        type: 'line',
        data: {
          labels: labels,
          datasets: [
            {
              label: 'Supplier Cost',
              data: supplierCosts, // <-- now array of numbers
              borderColor: '#EF4444',
              backgroundColor: gradientSupplier,
              borderWidth: 2,
              tension: 0.2,
              fill: true,
              pointBackgroundColor: '#EF4444',
              pointBorderColor: '#ffffff',
              pointRadius: 3,
              pointHoverRadius: 5,
              pointBorderWidth: 2,
              pointHitRadius: 10
            },
            {
              label: 'SRP',
              data: srpCosts,
              borderColor: '#06B6D4',
              backgroundColor: gradientSRP,
              borderWidth: 2,
              tension: 0.2,
              fill: true,
              pointBackgroundColor: '#06B6D4',
              pointBorderColor: '#ffffff',
              pointRadius: 3,
              pointHoverRadius: 5,
              pointBorderWidth: 2,
              pointHitRadius: 10
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: {
            duration: 750,
            easing: 'easeInOutQuart'
          },
          plugins: {
            tooltip: {
              backgroundColor: 'rgba(17, 24, 39, 0.95)',
              titleColor: '#ffffff',
              bodyColor: '#e5e7eb',
              titleFont: { 
                size: 13, 
                weight: 'bold' 
              },
              bodyFont: { 
                size: 12 
              },
              padding: 12,
              displayColors: true,
              cornerRadius: 8,
              callbacks: {
                label: function(context) {
                  // Use the index to get the supplier name
                  const chart = context.chart;
                  const supplierNames = (chart.options?.plugins?.tooltip as any)?._supplierNames
                    || (chart as any)._supplierNames
                    || (chart as any).config?._config?._supplierNames;
                  const idx = context.dataIndex;
                  let label = '';
                  if (context.dataset.label === 'Supplier Cost') {
                    // Show supplier name for Supplier Cost
                    if (supplierNames && supplierNames[idx]) {
                      label = `Supplier: ${supplierNames[idx]} - ₱${Number(context.parsed.y).toLocaleString()}`;
                    } else {
                      label = `Supplier Cost: ₱${Number(context.parsed.y).toLocaleString()}`;
                    }
                  } else if (context.dataset.label === 'SRP' || context.dataset.label === 'Your Retail Price (SRP)') {
                    label = `SRP: ₱${Number(context.parsed.y).toLocaleString()}`;
                  } else {
                    label = `${context.dataset.label}: ₱${Number(context.parsed.y).toLocaleString()}`;
                  }
                  return label;
                },
                // Pass supplierNames to tooltip context
                afterBody: function(context) {
                  if (context && context.length && context[0].chart && (context[0].chart as any)._supplierNames) {
                    // TypeScript workaround: use type assertion and optional chaining
                    (((context[0].chart.options?.plugins?.tooltip as any) || {})._supplierNames) = (context[0].chart as any)._supplierNames;
                  }
                  return '';
                }
              }
            },
            legend: {
              display: false
            }
          },
          interaction: {
            intersect: false,
            mode: 'index'
          },
          scales: {
            y: {
              beginAtZero: false,
              grid: {
                color: 'rgba(156, 163, 175, 0.1)'
              },
              ticks: {
                font: {
                  size: 11,
                  family: 'Inter, system-ui, sans-serif'
                },
                color: '#6B7280',
                padding: 8,
                callback: function(value) {
                  const numericValue = Number(value);
                  if (numericValue >= 1_000_000) return `₱${(numericValue / 1_000_000).toFixed(1)}M`;
                  if (numericValue >= 1_000) return `₱${(numericValue / 1_000).toFixed(1)}K`;
                  return `₱${numericValue}`;
                }
              }
            },
            x: {
              grid: {
                display: false
              },
              ticks: {
                font: {
                  size: 11,
                  family: 'Inter, system-ui, sans-serif'
                },
                color: '#6B7280',
                padding: 8
              }
            }
          },
          elements: {
            line: {
              cubicInterpolationMode: 'monotone'
            }
          }
        }
      });
    } else {
      // Update existing chart data smoothly
      this.costChart.data.labels = labels;
      this.costChart.data.datasets[0].data = supplierCosts; // <-- now array of numbers
      this.costChart.data.datasets[1].data = srpCosts;
      // Update supplierNames for tooltip
      (((this.costChart.options?.plugins?.tooltip as any) || {})._supplierNames) = supplierNames;
      (this as any)._supplierNames = supplierNames;
      this.costChart.update('active');
    }

    this.filteredCostHistory = filteredCostHistory;
    console.log('Chart updated successfully');
  }

  updatePagination() {
    const source = this.filteredActivities.length ? this.filteredActivities : this.recentActivities;

    // ✅ Sort by descending timestamp
    source.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

    this.totalPages = Math.ceil(source.length / this.pageSize);

    // ✅ Ensure the current page never exceeds total pages
    if (this.currentPage >= this.totalPages) {
      this.currentPage = Math.max(0, this.totalPages - 1);
    }

    this.paginatedActivities = source.slice(
      this.currentPage * this.pageSize,
      (this.currentPage + 1) * this.pageSize
    );
  }

  // ✅ Go to Next Page
  nextPage() {
    if (this.currentPage < this.totalPages - 1) {
      this.currentPage++;
      this.updatePagination();
    }
  }

  // ✅ Go to Previous Page
  prevPage() {
    if (this.currentPage > 0) {
      this.currentPage--;
      this.updatePagination();
    }
  }

  // ✅ Jump to a Specific Page
  goToPage(page: number | "...") {
    if (typeof page === "number" && page >= 0 && page < this.totalPages) {
      this.currentPage = page;
      this.updatePagination();
    }
  }

  completeLoading() {
    this.isLoading = false;
    this.isLoaded = true;
    this.cdr.detectChanges();
  }

  async loadHistoricalData() {
    // Get last 7 days of data
    const today = new Date();
    const dates = Array.from({length: 7}, (_, i) => {
      const date = new Date();
      date.setDate(today.getDate() - (6 - i));
      return date.toISOString().split('T')[0];
    });

    // Mock data for demonstration - replace with actual API calls
    this.supplierHistory = dates.map(() => Math.floor(Math.random() * 20) + 10);
    this.equipmentHistory = dates.map(() => Math.floor(Math.random() * 50) + 30);
    this.borrowedHistory = dates.map(() => Math.floor(Math.random() * 15) + 5);
    this.projectsHistory = dates.map(() => Math.floor(Math.random() * 25) + 15);
  }

  async loadSupplierRanking() {
    try {
      // Fetch all suppliers and their products
      const { data: suppliers, error: supError } = await this.supabaseService
        .from('suppliers')
        .select('*');

      if (supError) throw supError;

      const { data: equipments, error: eqError } = await this.supabaseService
        .from('equipments')
        .select('id, supplier, supplier_cost, quantity, status');

      if (eqError) throw eqError;

      // Calculate scores for each supplier
      const ranked = suppliers.map(supplier => {
        const supplierProducts = equipments.filter(e => e.supplier === supplier.supplier_name);

        // Calculate avgPrice ONCE
        const avgPrice = supplierProducts.reduce((sum, p) => sum + (p.supplier_cost || 0), 0) /
                         (supplierProducts.length || 1);

        // Price score (lower average is better, but with more realistic scoring)
        let priceScore = 10;
        if (avgPrice > 0) {
          // Score based on price competitiveness
          // Lower prices get higher scores, but not linearly
          if (avgPrice < 1000) priceScore = 10;
          else if (avgPrice < 5000) priceScore = 9;
          else if (avgPrice < 10000) priceScore = 8;
          else if (avgPrice < 20000) priceScore = 7;
          else if (avgPrice < 50000) priceScore = 6;
          else priceScore = 5;
        } else {
          priceScore = 5; // No products = neutral score
        }

        // Inventory score - more sophisticated calculation
        const totalStock = supplierProducts.reduce((sum, p) => sum + (p.quantity || 0), 0);
        const productsWithStock = supplierProducts.filter(p => (p.quantity || 0) > 0).length;
        const totalProducts = supplierProducts.length;

        let inventoryScore = 5; // Base score

        if (totalProducts > 0) {
          // Score based on percentage of products with stock
          const stockPercentage = (productsWithStock / totalProducts) * 100;
          if (stockPercentage >= 80) inventoryScore += 3;
          else if (stockPercentage >= 60) inventoryScore += 2;
          else if (stockPercentage >= 40) inventoryScore += 1;

          // Bonus for total stock quantity
          if (totalStock >= 100) inventoryScore += 2;
          else if (totalStock >= 50) inventoryScore += 1;
          else if (totalStock >= 10) inventoryScore += 0.5;
        }

        inventoryScore = Math.min(10, Math.max(0, inventoryScore));

        // Reliability score - use a deterministic calculation based on supplier data
        // For now, use a combination of factors that would indicate reliability
        const hasProducts = supplierProducts.length > 0;
        const hasStock = supplierProducts.some(p => (p.quantity || 0) > 0);

        // Base reliability on having products, stock, and reasonable pricing
        let reliabilityScore = 5; // Base score
        if (hasProducts) reliabilityScore += 2;
        if (hasStock) reliabilityScore += 2;
        if (avgPrice > 0 && avgPrice < 10000) reliabilityScore += 1; // Reasonable price range

        // Add a small deterministic variation based on supplier name hash
        const nameHash = supplier.supplier_name.split('').reduce((a: number, b: string) => a + b.charCodeAt(0), 0);
        const variation = (nameHash % 20) / 10; // 0-2 point variation
        reliabilityScore += variation;

        // Overall score with proper weighting
        const overallScore = (priceScore * 0.35) + (inventoryScore * 0.35) + (reliabilityScore * 0.30);

        return {
          ...supplier,
          price_score: Math.min(10, Math.max(0, priceScore)),
          inventory_score: Math.min(10, Math.max(0, inventoryScore)),
          reliability_score: Math.min(10, Math.max(0, reliabilityScore)),
          overall_score: Math.min(10, Math.max(0, overallScore))
        };
      });

      // Sort by overall score
      this.rankedSuppliers = ranked.sort((a, b) => b.overall_score - a.overall_score);

      // Update top supplier information
      if (this.rankedSuppliers.length > 0) {
        const topSupplier = this.rankedSuppliers[0];
        this.topSupplierName = topSupplier.supplier_name || 'N/A';
        this.topSupplierScore = Math.round(topSupplier.overall_score * 10) / 10; // Round to 1 decimal
        this.topSupplierRank = 1;
        this.topSupplierDescription = `Score: ${this.topSupplierScore}/10 - ${topSupplier.contact_person ? 'Contact: ' + topSupplier.contact_person : 'No contact info'}`;
      } else {
        this.topSupplierName = 'N/A';
        this.topSupplierScore = 0;
        this.topSupplierRank = 0;
        this.topSupplierDescription = 'No suppliers available';
      }

      this.lastUpdated = new Date();
      this.updateSupplierPagination(); // <-- Add this
    } catch (error) {
      console.error('Error loading supplier ranking:', error);
    }
  }

  updateSupplierRanking() {
    switch(this.rankingFilter) {
      case 'price':
        this.rankedSuppliers.sort((a, b) => b.price_score - a.price_score);
        break;
      case 'inventory':
        this.rankedSuppliers.sort((a, b) => b.inventory_score - a.inventory_score);
        break;
      case 'reliability':
        this.rankedSuppliers.sort((a, b) => b.reliability_score - a.reliability_score);
        break;
      default:
        this.rankedSuppliers.sort((a, b) => b.overall_score - a.overall_score);
    }
    this.updateSupplierPagination(); // <-- Add this
  }

  // Supplier pagination logic
  updateSupplierPagination() {
    this.supplierTotalPages = Math.ceil(this.rankedSuppliers.length / this.itemsPerPage);
    if (this.supplierCurrentPage >= this.supplierTotalPages) {
      this.supplierCurrentPage = Math.max(0, this.supplierTotalPages - 1);
    }
    const start = this.supplierCurrentPage * this.itemsPerPage;
    const end = start + this.itemsPerPage;
    this.paginatedSuppliers = this.rankedSuppliers.slice(start, end);
  }

  supplierPrevPage() {
    if (this.supplierCurrentPage > 0) {
      this.supplierCurrentPage--;
      this.updateSupplierPagination();
    }
  }
  supplierNextPage() {
    if (this.supplierCurrentPage < this.supplierTotalPages - 1) {
      this.supplierCurrentPage++;
      this.updateSupplierPagination();
    }
  }
  goToSupplierPage(page: number) {
    if (page >= 0 && page < this.supplierTotalPages) {
      this.supplierCurrentPage = page;
      this.updateSupplierPagination();
    }
  }

  viewSupplierDetails(supplierId: number) {
    this.router.navigate(['/supplier-profile', supplierId]);
  }

  scrollToRanking() {
    document.getElementById('supplier-ranking')?.scrollIntoView({ behavior: 'smooth' });
  }

  // Improved download helper method
  private downloadPDF(pdfBytes: Uint8Array, filename: string): boolean {
    try {
      console.log('📥 Attempting to download PDF:', filename);

      // Create blob
      const blob = new Blob([pdfBytes], { type: 'application/pdf' });
      console.log('📦 Blob created, size:', blob.size);

      // Method 1: Try using URL.createObjectURL
      const url = URL.createObjectURL(blob);
      console.log('🔗 Object URL created:', url);

      // Create download link
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      link.style.display = 'none';

      // Add to DOM
      document.body.appendChild(link);
      console.log('📎 Link added to DOM');

      // Trigger download
      link.click();
      console.log('🖱️ Click triggered');

      // Cleanup - delay URL revocation to ensure download completes
      document.body.removeChild(link);
      setTimeout(() => {
        URL.revokeObjectURL(url);
        console.log('🧹 URL revoked');
      }, 5000); // Increased to 5 seconds to ensure download completes

             console.log('✅ Download process completed');
       this.showDownloadNotification(true, filename);
       return true;

    } catch (error: any) {
      console.error('❌ Download failed:', error);

      // Method 2: Try alternative download method
      try {
        console.log('🔄 Trying alternative download method...');
        const blob = new Blob([pdfBytes], { type: 'application/pdf' });
        const url = window.URL.createObjectURL(blob);

        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        link.target = '_blank';
        link.style.display = 'none';

        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);

        setTimeout(() => {
          window.URL.revokeObjectURL(url);
        }, 1000);

                 console.log('✅ Alternative download method completed');
         this.showDownloadNotification(true, filename);
         return true;

      } catch (altError: any) {
        console.error('❌ Alternative download also failed:', altError);

        // Method 3: Open in new window
        try {
          console.log('🔄 Trying to open PDF in new window...');
          const blob = new Blob([pdfBytes], { type: 'application/pdf' });
          const url = URL.createObjectURL(blob);

          const newWindow = window.open(url, '_blank');
          if (newWindow) {
                         console.log('✅ PDF opened in new window');
             this.showDownloadNotification(true, filename);
             setTimeout(() => {
               URL.revokeObjectURL(url);
             }, 5000);
             return true;
          } else {
            console.error('❌ Failed to open new window');
            return false;
          }
                 } catch (windowError: any) {
           console.error('❌ Window method failed:', windowError);

           // Method 4: Try force download with base64
           const forceResult = this.forceDownload(pdfBytes, filename);
           if (!forceResult) {
             this.showDownloadNotification(false, filename);
           }
           return forceResult;
         }
       }
     }
   }

  // Test method to verify PDF generation (for debugging)
  async testPDFGeneration() {
    try {
      console.log('🧪 Testing PDF generation...');

      if (!this.rankedSuppliers || this.rankedSuppliers.length === 0) {
        console.log('❌ No supplier data available for testing');
        return;
      }

      // Create a simple test PDF
      const pdfDoc = await PDFDocument.create();
      const page = pdfDoc.addPage([595, 842]);

      const helvetica = await pdfDoc.embedFont(StandardFonts.Helvetica);

      page.drawText('Test PDF Generation', {
        x: 50,
        y: 750,
        size: 20,
        font: helvetica,
        color: rgb(0, 0, 0),
      });

      page.drawText(`Generated at: ${new Date().toLocaleString()}`, {
        x: 50,
        y: 720,
        size: 12,
        font: helvetica,
        color: rgb(0.3, 0.3, 0.3),
      });

      page.drawText(`Suppliers count: ${this.rankedSuppliers.length}`, {
        x: 50,
        y: 690,
        size: 12,
        font: helvetica,
        color: rgb(0.3, 0.3, 0.3),
      });

      const pdfBytes = await pdfDoc.save();
      console.log('✅ Test PDF generated successfully:', pdfBytes.length, 'bytes');

      // Try to download the test PDF
      const blob = new Blob([pdfBytes], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);

      const link = document.createElement('a');
      link.href = url;
      link.download = 'test_supplier_ranking.pdf';
      link.style.display = 'none';

      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      setTimeout(() => URL.revokeObjectURL(url), 100);

      console.log('✅ Test PDF download attempted');

    } catch (error) {
      console.error('❌ Test PDF generation failed:', error);
    }
  }

  async exportRankingPDF() {
    try {
      console.log('[Export] Supplier Ranking PDF triggered. Exporting', this.rankedSuppliers?.length || 0, 'suppliers.');

      if (!this.rankedSuppliers || this.rankedSuppliers.length === 0) {
        alert('No supplier ranking data to export.');
        return;
      }

      // Create a new PDF document
      const pdfDoc = await PDFDocument.create();
      let page = pdfDoc.addPage([595, 842]); // A4 size

      // Set up fonts
      const helveticaBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
      const helvetica = await pdfDoc.embedFont(StandardFonts.Helvetica);

      // Add title
      page.drawText('Supplier Ranking Report', {
        x: 50,
        y: 780,
        size: 20,
        font: helveticaBold,
        color: rgb(0, 0.2, 0.4),
      });

      // Add date
      page.drawText(`Generated on ${new Date().toLocaleDateString()}`, {
        x: 50,
        y: 750,
        size: 12,
        font: helvetica,
        color: rgb(0.3, 0.3, 0.3),
      });

      // Add summary
      page.drawText(`Total Suppliers: ${this.rankedSuppliers.length}`, {
        x: 50,
        y: 720,
        size: 12,
        font: helvetica,
        color: rgb(0.3, 0.3, 0.3),
      });

      // Simple table - just list suppliers
      let y = 680;
      this.rankedSuppliers.forEach((supplier, index) => {
        if (y < 50) {
          // Add new page if we run out of space
          page = pdfDoc.addPage([595, 842]);
          y = 780;
        }

        const rank = index + 1;
        const supplierName = supplier.supplier_name || 'N/A';
        const overallScore = (supplier.overall_score || 0).toFixed(1);

        page.drawText(`${rank}. ${supplierName} - Score: ${overallScore}/10`, {
          x: 50,
          y,
          size: 10,
          font: helvetica,
          color: rgb(0, 0, 0),
        });

        y -= 20;
      });

      // Save the PDF
      const pdfBytes = await pdfDoc.save();

      // Use the exact same download approach as the working cost history export
      const blob = new Blob([pdfBytes], { type: 'application/pdf' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `supplier_ranking_${new Date().toISOString().slice(0,10)}.pdf`;
      a.click();
      window.URL.revokeObjectURL(url);

      console.log('✅ PDF export completed successfully');
    } catch (error: any) {
      console.error('❌ Error exporting PDF:', error);
      alert('Failed to export supplier ranking as PDF. Please try again. Error: ' + (error?.message || 'Unknown error'));
    }
  }

  exportRankingCSV() {
    console.log('[Export] Supplier Ranking CSV triggered. Exporting', this.rankedSuppliers.length, 'suppliers.');
    if (!this.rankedSuppliers.length) {
      alert('No supplier ranking data to export.');
      return;
    }
    const headers = [
      'Rank', 'Supplier', 'Contact Person', 'Avg. Price Score', 'Inventory Score', 'Reliability', 'Overall'
    ];
    const csvRows = [];
    csvRows.push(headers.join(','));
    this.rankedSuppliers.forEach((supplier, i) => {
      const row = [
        i + 1,
        supplier.supplier_name,
        supplier.contact_person,
        supplier.price_score,
        supplier.inventory_score,
        supplier.reliability_score,
        supplier.overall_score
      ];
      csvRows.push(row.join(','));
    });
    const csvContent = csvRows.join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv' });
    console.log('[Export] CSV Blob size:', blob.size);
    if (blob.size === 0) {
      console.warn('[Export] CSV Blob is empty!');
    }
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.setAttribute('hidden', '');
    a.setAttribute('href', url);
    a.setAttribute('download', `supplier_ranking_${new Date().toISOString().slice(0,10)}.csv`);
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);

    // Fallback: Add a visible download link for 10 seconds
    const fallbackBlob = new Blob([csvContent], { type: 'text/csv' });
    const fallbackUrl = window.URL.createObjectURL(fallbackBlob);
    const fallbackCSV = document.createElement('a');
    fallbackCSV.href = fallbackUrl;
    fallbackCSV.download = a.getAttribute('download')!;
    fallbackCSV.textContent = 'Click here to download Supplier Ranking CSV';
    fallbackCSV.style.position = 'fixed';
    fallbackCSV.style.bottom = '32px';
    fallbackCSV.style.right = '32px';
    fallbackCSV.style.background = '#242770';
    fallbackCSV.style.color = 'white';
    fallbackCSV.style.padding = '12px 20px';
    fallbackCSV.style.borderRadius = '8px';
    fallbackCSV.style.zIndex = '9999';
    fallbackCSV.style.fontSize = '16px';
    fallbackCSV.style.boxShadow = '0 4px 16px rgba(36,39,112,0.15)';
    fallbackCSV.style.textDecoration = 'none';
    fallbackCSV.style.transition = 'opacity 0.3s';
    document.body.appendChild(fallbackCSV);
    setTimeout(() => {
      fallbackCSV.style.opacity = '0';
      setTimeout(() => {
        document.body.removeChild(fallbackCSV);
        window.URL.revokeObjectURL(fallbackUrl);
      }, 500);
    }, 10000);
  }

  private async createPDFTable(pdfDoc: PDFDocument, page: any) {
    try {
      console.log('📋 Creating PDF table...');

      // Get page dimensions
      const pageWidth = 595;
      const pageHeight = 842;
      const margin = 20;
      const rowHeight = 25;
      const headerHeight = 20;
      const columnWidths = [35, 100, 60, 60, 60, 60, 80, 90, 120]; // Adjusted widths
      const tableTop = 680; // Moved up to accommodate summary

      const helveticaBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
      const helvetica = await pdfDoc.embedFont(StandardFonts.Helvetica);

      // Draw table headers
      const headers = [
        "Rank", "Supplier", "Price", "Inventory",
        "Reliability", "Overall", "Contact", "Phone", "Email"
      ];

      console.log('📊 Drawing table headers...');

      let x = margin;
      headers.forEach((header, i) => {
        // Draw header background
        page.drawRectangle({
          x,
          y: tableTop - headerHeight,
          width: columnWidths[i],
          height: headerHeight,
          color: rgb(0.2, 0.4, 0.6),
          borderColor: rgb(0.8, 0.8, 0.8),
          borderWidth: 0.5,
        });

        // Draw header text
        page.drawText(header, {
          x: x + 3,
          y: tableTop - headerHeight + 3,
          size: 8,
          font: helveticaBold,
          color: rgb(1, 1, 1),
          maxWidth: columnWidths[i] - 6,
        });

        x += columnWidths[i];
      });

      // Draw table rows
      let currentY = tableTop - headerHeight - rowHeight;
      let pageCount = 1;
      let currentPage = page;

      console.log(`📝 Drawing ${this.rankedSuppliers.length} supplier rows...`);

      for (let index = 0; index < this.rankedSuppliers.length; index++) {
        const supplier = this.rankedSuppliers[index];

        // Check if we need a new page
        if (currentY < margin + rowHeight) {
          console.log(`📄 Adding new page ${pageCount + 1}...`);
          currentPage = pdfDoc.addPage([pageWidth, pageHeight]);
          pageCount++;
          currentY = pageHeight - margin - headerHeight;

          // Redraw headers on new page
          x = margin;
          headers.forEach((header, i) => {
            currentPage.drawRectangle({
              x,
              y: currentY,
              width: columnWidths[i],
              height: headerHeight,
              color: rgb(0.2, 0.4, 0.6),
              borderColor: rgb(0.8, 0.8, 0.8),
              borderWidth: 0.5,
            });

            currentPage.drawText(header, {
              x: x + 3,
              y: currentY + 3,
              size: 8,
              font: helveticaBold,
              color: rgb(1, 1, 1),
              maxWidth: columnWidths[i] - 6,
            });

            x += columnWidths[i];
          });

          currentY -= rowHeight;
        }

        x = margin;
        const rowData = [
          (index + 1).toString(),
          supplier.supplier_name || 'N/A',
          (supplier.price_score || 0).toFixed(1),
          (supplier.inventory_score || 0).toFixed(1),
          (supplier.reliability_score || 0).toFixed(1),
          (supplier.overall_score || 0).toFixed(1),
          supplier.contact_person || 'N/A',
          supplier.phone || 'N/A',
          supplier.email || 'N/A'
        ];

        // Alternate row colors
        const rowColor = index % 2 === 0 ? rgb(0.95, 0.95, 0.95) : rgb(1, 1, 1);

        // Draw row background
        currentPage.drawRectangle({
          x,
          y: currentY,
          width: columnWidths.reduce((a, b) => a + b, 0),
          height: rowHeight,
          color: rowColor,
          borderColor: rgb(0.8, 0.8, 0.8),
          borderWidth: 0.5,
        });

        // Draw cell content
        rowData.forEach((cell, i) => {
          // Highlight overall score
          const isOverall = i === 5;
          const cellColor = isOverall ? rgb(0.8, 0, 0) : rgb(0, 0, 0);
          const cellFont = isOverall ? helveticaBold : helvetica;

          // Truncate long text
          let displayText = cell;
          if (i === 1 && cell.length > 15) { // Supplier name
            displayText = cell.substring(0, 12) + '...';
          } else if (i === 6 && cell.length > 12) { // Contact person
            displayText = cell.substring(0, 10) + '...';
          } else if (i === 7 && cell.length > 12) { // Phone
            displayText = cell.substring(0, 10) + '...';
          } else if (i === 8 && cell.length > 20) { // Email
            displayText = cell.substring(0, 17) + '...';
          }

          currentPage.drawText(displayText, {
            x: x + 3,
            y: currentY + 3,
            size: 7,
            font: cellFont,
            color: cellColor,
            maxWidth: columnWidths[i] - 6,
          });

          x += columnWidths[i];
        });

        currentY -= rowHeight;
      }

      console.log(`✅ PDF table created with ${pageCount} page(s)`);
    } catch (error) {
      console.error('❌ Error creating PDF table:', error);
      throw error;
    }
  }

  onSidebarCollapsed(collapsed: boolean) {
    this.isCollapsed = collapsed;
    this.cdr.detectChanges();
  }

  // Add method to load aggregate cost data
  async loadAggregateCostData() {
    try {
      console.log('Loading aggregate cost data...');

      // Only use for-sale equipment for aggregate data
      const equipmentList = await this.supabaseService.getForSaleEquipment();
      console.log('Equipment list for aggregate:', equipmentList);

      const equipmentWithCost = equipmentList.filter(equipment => equipment.supplier_cost && equipment.supplier_cost > 0);
      console.log('Equipment with cost:', equipmentWithCost);

      if (!equipmentWithCost || equipmentWithCost.length === 0) {
        console.log('No equipment with cost data found for aggregate view');
        this.costHistory = [];
        this.selectedEquipmentSuppliers = [{ id: 'aggregate', name: 'Overall Cost Trend' }];
        this.selectedSuppliers = ['aggregate'];
        this.supplierColors = ['#66BBDE'];
        this.isShowingAggregateData = true;
        console.log('Setting empty aggregate data, isShowingAggregateData:', this.isShowingAggregateData);
        this.updateChart();
        return;
      }

      // Create aggregate data points by month
      const monthlyData = new Map<string, { totalCost: number, totalSrp: number, count: number }>();

      equipmentWithCost.forEach(equipment => {
        const date = new Date(equipment.date_acquired || equipment.created_at || new Date());
        const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;

        if (!monthlyData.has(monthKey)) {
          monthlyData.set(monthKey, { totalCost: 0, totalSrp: 0, count: 0 });
        }

        const monthData = monthlyData.get(monthKey)!;
        monthData.totalCost += equipment.supplier_cost || 0;
        monthData.totalSrp += equipment.srp || 0;
        monthData.count += 1;
      });

      const sortedMonths = Array.from(monthlyData.keys()).sort();
      const aggregateCostData = sortedMonths.map(monthKey => {
        const monthData = monthlyData.get(monthKey)!;
        return {
          date_updated: `${monthKey}-01`,
          supplier_cost: monthData.totalCost,
          srp: monthData.totalSrp,
          supplier: 'Aggregate',
          entry_type: 'aggregate',
          equipment_id: 'aggregate'
        };
      });

      console.log('Aggregate cost data created:', aggregateCostData);

      this.costHistory = aggregateCostData;
      this.selectedEquipmentSuppliers = [{ id: 'aggregate', name: 'Overall Cost Trend' }];
      this.selectedSuppliers = ['aggregate'];
      this.supplierColors = ['#66BBDE'];
      this.isShowingAggregateData = true;

      console.log('Final state - costHistory:', this.costHistory);
      console.log('Final state - isShowingAggregateData:', this.isShowingAggregateData);
      console.log('Final state - selectedSuppliers:', this.selectedSuppliers);

      // Force change detection and update chart
      this.cdr.detectChanges();
      setTimeout(() => {
        this.updateChart();
      }, 100);

    } catch (error) {
      console.error('Error loading aggregate cost data:', error);
      this.costHistory = [];
      this.isShowingAggregateData = true;
      this.updateChart();
    }
  }

  // Helper method to get recent cost history for more granular data
  async getRecentCostHistory() {
    try {
      const { data: recentHistory, error } = await this.supabaseService
        .from('equipment_cost_history')
        .select('supplier_cost, srp, date_updated, supplier')
        .order('date_updated', { ascending: false })
        .limit(20); // Get last 20 entries

      if (error) {
        console.error('Error fetching recent cost history:', error);
        return [];
      }

      return recentHistory.map(entry => ({
        ...entry,
        supplier: entry.supplier || 'Recent Update',
        entry_type: 'recent'
      }));
    } catch (error) {
      console.error('Error in getRecentCostHistory:', error);
      return [];
    }
  }

  onThemeChange(theme: string) {
    // Handle theme changes from sidebar
    this.cdr.detectChanges();
  }

  // Add method to handle theme changes from sidebar
  onSidebarThemeChange(theme: string) {
    // Update the document attribute to trigger CSS variable changes
    document.documentElement.setAttribute('data-theme', theme);
    this.cdr.detectChanges();
    this.updateChart();
  }

  // Date picker helper methods
  onDateInputClick(event: Event) {
    console.log('Date input clicked:', event);
    const target = event.target as HTMLInputElement;
    if (target.type === 'date') {
      // Force the date picker to show
      target.showPicker?.();
      console.log('Attempting to show date picker for:', target.id);
    }
  }

  onDateInputFocus(event: Event) {
    console.log('Date input focused:', event);
    const target = event.target as HTMLInputElement;
    if (target.type === 'date') {
      // Ensure proper z-index when focused
      target.style.zIndex = '99999';
      console.log('Date input focused, z-index set to 99999 for:', target.id);

      // Change icon color when input is focused
      const wrapper = target.closest('.date-input-wrapper');
      if (wrapper) {
        const icon = wrapper.querySelector('.date-icon') as HTMLElement;
        if (icon) {
          icon.style.color = '#66BBDE';
        }
      }
    }
  }

  onDateInputBlur(event: Event) {
    console.log('Date input blurred:', event);
    const target = event.target as HTMLInputElement;
    if (target.type === 'date') {
      // Reset icon color when input loses focus
      const wrapper = target.closest('.date-input-wrapper');
      if (wrapper) {
        const icon = wrapper.querySelector('.date-icon') as HTMLElement;
        if (icon) {
          // Reset to default color based on theme
          const isDarkMode = document.documentElement.getAttribute('data-theme') === 'dark';
          icon.style.color = isDarkMode ? 'var(--dark-text-secondary)' : 'var(--text-secondary)';
        }
      }
    }
  }

  onDateInputMouseEnter(event: Event) {
    const target = event.target as HTMLElement;
    const wrapper = target.closest('.date-input-wrapper');
    if (wrapper) {
      const icon = wrapper.querySelector('.date-icon') as HTMLElement;
      const input = wrapper.querySelector('.date-input') as HTMLInputElement;
      if (icon && input && !input.matches(':focus')) {
        icon.style.color = '#66BBDE';
      }
    }
  }

  onDateInputMouseLeave(event: Event) {
    const target = event.target as HTMLElement;
    const wrapper = target.closest('.date-input-wrapper');
    if (wrapper) {
      const icon = wrapper.querySelector('.date-icon') as HTMLElement;
      const input = wrapper.querySelector('.date-input') as HTMLInputElement;
      if (icon && input && !input.matches(':focus')) {
        // Reset to default color based on theme
        const isDarkMode = document.documentElement.getAttribute('data-theme') === 'dark';
        icon.style.color = isDarkMode ? 'var(--dark-text-secondary)' : 'var(--text-secondary)';
      }
    }
  }

  // Add method to initialize theme
  private initializeTheme() {
    const savedTheme = localStorage.getItem('theme');
    const currentTheme = savedTheme || 'light';
    document.documentElement.setAttribute('data-theme', currentTheme);
  }

  // Utility to prevent page scroll when mouse is over the chart


  toggleDropdown() {
    this.dropdownOpen = !this.dropdownOpen;
  }

  closeDropdown() {
    setTimeout(() => { this.dropdownOpen = false; }, 120); // allow click to register
  }

  selectEquipment(equipmentId: string) {
    this.selectedEquipmentId = equipmentId;
    this.dropdownOpen = false;
    this.onEquipmentChange({ value: equipmentId });
  }

  getSelectedEquipmentLabel(): string {
    if (!this.selectedEquipmentId) return 'Select Equipment';
    const equipment = this.equipmentList.find(e => e.id === this.selectedEquipmentId);
    return equipment ? equipment.model : 'Select Equipment';
  }

  // Add missing methods
  exportChartAsPng() {
    if (this.costChart) {
      const canvas = document.getElementById('costChart') as HTMLCanvasElement;
      if (canvas) {
        const link = document.createElement('a');
        link.download = 'cost_history_chart.png';
        link.href = canvas.toDataURL();
        link.click();
      }
    }
  }

  toggleExportDropdown(event: MouseEvent) {
    event.stopPropagation();
    this.exportDropdownOpen = !this.exportDropdownOpen;
    if (this.exportDropdownOpen) {
      setTimeout(() => {
        document.addEventListener('click', this.closeExportDropdownOnOutside);
      });
    }
  }

  closeExportDropdown() {
    this.exportDropdownOpen = false;
    document.removeEventListener('click', this.closeExportDropdownOnOutside);
  }

  closeExportDropdownOnOutside = (event: MouseEvent) => {
    this.exportDropdownOpen = false;
    document.removeEventListener('click', this.closeExportDropdownOnOutside);
  };

  getExportFileName(ext: string): string {
    // Equipment name/model
    let equipment = 'Aggregate';
    if (!this.isShowingAggregateData && this.equipmentList && this.equipmentList.length) {
      const selectedModel = this.selectedEquipmentId || (this.costHistory[0]?.equipment_id && this.equipmentList.find(e => e.id === this.costHistory[0].equipment_id)?.model);
      if (selectedModel) equipment = selectedModel;
    }
    // Supplier name
    let supplier = 'AllSuppliers';
    if (this.selectedSuppliers && this.selectedSuppliers.length === 1) {
      supplier = this.selectedSuppliers[0];
    } else if (this.selectedEquipmentSuppliers.length === 1) {
      supplier = this.selectedEquipmentSuppliers[0].name;
    } else if (this.isShowingAggregateData) {
      supplier = 'Aggregate';
    }
    return `${equipment}_${supplier}_cost_history.${ext}`.replace(/\s+/g, '_');
  }

  async exportAsPDF() {
    try {
      this.isExporting = true;
      // Check for data
      if (!this.costHistory || this.costHistory.length === 0) {
        alert('No cost history data to export.');
        this.isExporting = false;
        return;
      }
      // Check for chart
      const canvas = document.getElementById('costChart') as HTMLCanvasElement;
      if (!canvas) {
        alert('Chart is not rendered or not found. Please make sure the chart is visible before exporting.');
        this.isExporting = false;
        return;
      }
      const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib');
      const pdfDoc = await PDFDocument.create();
      let page = pdfDoc.addPage([595, 842]); // A4 size
      const helveticaFont = await pdfDoc.embedFont(StandardFonts.Helvetica);
      let y = 800;
      const left = 40;
      const lineHeight = 18;

      // 1. Add Chart Image
      try {
        const chartDataUrl = canvas.toDataURL('image/png');
        const pngImageBytes = await fetch(chartDataUrl).then(res => res.arrayBuffer());
        const pngImage = await pdfDoc.embedPng(pngImageBytes);
        const imgWidth = 480;
        const imgHeight = (pngImage.height / pngImage.width) * imgWidth;
        page.drawImage(pngImage, {
          x: left,
          y: y - imgHeight,
          width: imgWidth,
          height: imgHeight
        });
        y -= imgHeight + 20;
      } catch (imgErr) {
        // If chart image fails, continue with text export
        page.drawText('Chart image could not be included.', { x: left, y, size: 12, font: helveticaFont, color: rgb(1,0,0) });
        y -= lineHeight * 2;
      }

      // 2. Add Legend
      if (this.selectedEquipmentSuppliers && this.selectedEquipmentSuppliers.length > 0) {
        page.drawText('Legend:', { x: left, y, size: 12, font: helveticaFont });
        y -= lineHeight;
        this.selectedEquipmentSuppliers.forEach((supplier, i) => {
          // Draw color box
          let color = this.supplierColors[i];
          let rgbColor: [number, number, number] = [0, 0, 0]; // default black

          if (typeof color !== 'string' || !color) {
            color = '#000';
          }

          try {
            if (color.startsWith('hsl')) {
              // hsl(x, y%, z%)
              const match = color.match(/hsl\\((\\d+),\\s*(\\d+)%?,\\s*(\\d+)%?\\)/i);
              if (match) {
                const h = Number(match[1]);
                const s = Number(match[2]);
                const l = Number(match[3]);
                // HSL to RGB conversion
                const a = s / 100 * Math.min(l / 100, 1 - l / 100);
                const f = (n: number, k = (n + h / 30) % 12) => l / 100 - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
                rgbColor = [f(0), f(8), f(4)].map(x => Math.round(x * 255)) as [number, number, number];
                if (rgbColor.some(v => isNaN(v))) throw new Error('NaN in HSL->RGB');
              } else {
                throw new Error('HSL regex failed');
              }
            } else if (color.startsWith('#')) {
              const hex = color.replace('#', '');
              if (hex.length === 6) {
                rgbColor = [
                  parseInt(hex.substring(0, 2), 16),
                  parseInt(hex.substring(2, 4), 16),
                  parseInt(hex.substring(4, 6), 16)
                ];
                if (rgbColor.some(v => isNaN(v))) throw new Error('NaN in HEX->RGB');
              } else {
                throw new Error('HEX length not 6');
              }
            } else {
              // fallback for unknown color format
              rgbColor = [0, 0, 0];
            }
          } catch (e) {
            rgbColor = [0, 0, 0]; // fallback to black
          }
          page.drawRectangle({ x: left, y: y-2, width: 16, height: 16, color: rgb(rgbColor[0]/255, rgbColor[1]/255, rgbColor[2]/255) });
          page.drawText(supplier.name, { x: left+22, y: y, size: 11, font: helveticaFont });
          y -= lineHeight;
        });
        y -= 10;
      }

      // 3. Title and Info
      page.drawText('Cost History Export', { x: left, y, size: 18, font: helveticaFont });
      y -= lineHeight * 2;
      const equipment = this.getExportFileName('').split('_')[0];
      const supplier = this.getExportFileName('').split('_')[1];
      page.drawText(`Equipment: ${equipment}`, { x: left, y, size: 12, font: helveticaFont });
      y -= lineHeight;
      page.drawText(`Supplier: ${supplier}`, { x: left, y, size: 12, font: helveticaFont });
      y -= lineHeight * 2;

      // 4. Cost history entries as text
      for (const entry of this.costHistory) {
        if (y < 60) {
          page.drawText('...continued on next page...', { x: left, y, size: 10, font: helveticaFont });
          page = pdfDoc.addPage([595, 842]);
          y = 800;
        }
        page.drawText(`Date: ${entry.date_updated}`, { x: left, y, size: 11, font: helveticaFont });
        y -= lineHeight;
        page.drawText(`Supplier: ${entry.supplier_display_name || 'N/A'}`, { x: left, y, size: 11, font: helveticaFont });
        y -= lineHeight;
        page.drawText(`Supplier Cost: ${entry.supplier_cost}`, { x: left, y, size: 11, font: helveticaFont });
        y -= lineHeight;
        page.drawText(`SRP: ${entry.srp}`, { x: left, y, size: 11, font: helveticaFont });
        y -= lineHeight;
        page.drawText('-----------------------------', { x: left, y, size: 10, font: helveticaFont });
        y -= lineHeight;
      }
      const pdfBytes = await pdfDoc.save();
      // Use robust download helper
      const filename = this.getExportFileName('pdf');
      const downloadSuccess = this.downloadPDF(pdfBytes, filename);
      if (!downloadSuccess) {
        alert('PDF was generated but could not be downloaded. Please check your browser settings.');
      }
    } catch (err: any) {
      console.error('❌ Error exporting cost history PDF:', err);
      alert('Failed to export cost history as PDF. Please try again. Error: ' + (err?.message || 'Unknown error'));
    } finally {
      this.isExporting = false;
    }
  }

  exportAsText() {
    let text = `Cost History Export\n`;
    const equipment = this.getExportFileName('').split('_')[0];
    const supplier = this.getExportFileName('').split('_')[1];
    text += `Equipment: ${equipment}\nSupplier: ${supplier}\n\n`;
    for (const entry of this.costHistory) {
      text += `Date: ${entry.date_updated}\n`;
      text += `Supplier: ${entry.supplier_display_name || 'N/A'}\n`;
      text += `Supplier Cost: ${entry.supplier_cost}\n`;
      text += `SRP: ${entry.srp}\n`;
      text += `-----------------------------\n`;
    }
    const blob = new Blob([text], { type: 'text/plain' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = this.getExportFileName('txt');
    a.click();
    window.URL.revokeObjectURL(url);
  }

  toggleRankingExportDropdown(event: MouseEvent) {
    event.stopPropagation();
    this.rankingExportDropdownOpen = !this.rankingExportDropdownOpen;
    if (this.rankingExportDropdownOpen) {
      setTimeout(() => {
        document.addEventListener('click', this.closeRankingExportDropdownOnOutside);
      });
    }
  }

  closeRankingExportDropdown() {
    this.rankingExportDropdownOpen = false;
    document.removeEventListener('click', this.closeRankingExportDropdownOnOutside);
  }

  closeRankingExportDropdownOnOutside = (event: MouseEvent) => {
    const target = event.target as HTMLElement;
    if (!target.closest('.export-dropdown-wrapper')) {
      this.closeRankingExportDropdown();
    }
  };

  // Add a simple test method for debugging PDF generation
  async testSimplePDF() {
    try {
      console.log('🧪 Testing simple PDF generation...');

      // Check browser compatibility
      this.checkBrowserCompatibility();

      // Create a simple PDF
      const pdfDoc = await PDFDocument.create();
      const page = pdfDoc.addPage([595, 842]);

      const helvetica = await pdfDoc.embedFont(StandardFonts.Helvetica);

      page.drawText('Simple PDF Test', {
        x: 50,
        y: 750,
        size: 20,
        font: helvetica,
        color: rgb(0, 0, 0),
      });

      page.drawText(`Generated at: ${new Date().toLocaleString()}`, {
        x: 50,
        y: 720,
        size: 12,
        font: helvetica,
        color: rgb(0.3, 0.3, 0.3),
      });

      page.drawText(`Suppliers count: ${this.rankedSuppliers?.length || 0}`, {
        x: 50,
        y: 690,
        size: 12,
        font: helvetica,
        color: rgb(0.3, 0.3, 0.3),
      });

      const pdfBytes = await pdfDoc.save();
      console.log('✅ Simple PDF generated successfully:', pdfBytes.length, 'bytes');

      // Download the test PDF using improved method
      const downloadSuccess = this.downloadPDF(pdfBytes, 'simple_test.pdf');

      if (downloadSuccess) {
        console.log('✅ Simple PDF download completed');
      } else {
        console.error('❌ Simple PDF download failed');
        alert('PDF generation succeeded but download failed. Check browser settings or try opening in a new window.');
      }

      return downloadSuccess;

    } catch (error) {
      console.error('❌ Simple PDF generation failed:', error);
      alert('Simple PDF test failed: ' + error);
      return false;
    }
  }

  // Simplified export method as fallback
  async exportRankingPDFSimple() {
    try {
      console.log('[Export] Simple Supplier Ranking PDF triggered.');

      if (!this.rankedSuppliers || this.rankedSuppliers.length === 0) {
        alert('No supplier ranking data to export.');
        return;
      }

      // Create a new PDF document
      const pdfDoc = await PDFDocument.create();
      let page = pdfDoc.addPage([595, 842]); // A4 size

      // Set up fonts
      const helveticaBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
      const helvetica = await pdfDoc.embedFont(StandardFonts.Helvetica);

      // Add title
      page.drawText('Supplier Ranking Report', {
        x: 50,
        y: 780,
        size: 20,
        font: helveticaBold,
        color: rgb(0, 0.2, 0.4),
      });

      // Add date
      page.drawText(`Generated on ${new Date().toLocaleDateString()}`, {
        x: 50,
        y: 750,
        size: 12,
        font: helvetica,
        color: rgb(0.3, 0.3, 0.3),
      });

      // Add summary
      page.drawText(`Total Suppliers: ${this.rankedSuppliers.length}`, {
        x: 50,
        y: 720,
        size: 12,
        font: helvetica,
        color: rgb(0.3, 0.3, 0.3),
      });

      // Simple table - just list suppliers
      let y = 680;
      this.rankedSuppliers.forEach((supplier, index) => {
        if (y < 50) {
          // Add new page if we run out of space
          page = pdfDoc.addPage([595, 842]);
          y = 780;
        }

        const rank = index + 1;
        const supplierName = supplier.supplier_name || 'N/A';
        const overallScore = (supplier.overall_score || 0).toFixed(1);

        page.drawText(`${rank}. ${supplierName} - Score: ${overallScore}/10`, {
          x: 50,
          y,
          size: 10,
          font: helvetica,
          color: rgb(0, 0, 0),
        });

        y -= 20;
      });

      // Save the PDF
      const pdfBytes = await pdfDoc.save();
      console.log(`📦 Simple PDF bytes generated: ${pdfBytes.length} bytes`);

      // Download using improved method
      const filename = `supplier_ranking_simple_${new Date().toISOString().slice(0,10)}.pdf`;
      const downloadSuccess = this.downloadPDF(pdfBytes, filename);

      if (downloadSuccess) {
        console.log('✅ Simple PDF export completed successfully');
      } else {
        console.error('❌ Simple PDF export failed');
        alert('PDF generation succeeded but download failed. Check browser settings or try opening in a new window.');
      }
    } catch (error: any) {
      console.error('❌ Error exporting simple PDF:', error);
      alert('Failed to export simple PDF. Error: ' + (error?.message || 'Unknown error'));
    }
  }

  // Browser compatibility check
  private checkBrowserCompatibility(): void {
    console.log('🔍 Checking browser compatibility...');
    console.log('User Agent:', navigator.userAgent);
    console.log('Platform:', navigator.platform);
    console.log('Blob support:', typeof Blob !== 'undefined');
    console.log('URL.createObjectURL support:', typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function');
    console.log('Download attribute support:', 'download' in document.createElement('a'));

    // Check if we're in a secure context (HTTPS)
    console.log('Secure context:', window.isSecureContext);

    // Check if we're in an iframe
    console.log('In iframe:', window !== window.top);

    // Check browser-specific features
    if (navigator.userAgent.includes('Chrome')) {
      console.log('Chrome version detected');
    } else if (navigator.userAgent.includes('Firefox')) {
      console.log('Firefox version detected');
    } else if (navigator.userAgent.includes('Safari')) {
      console.log('Safari version detected');
    } else if (navigator.userAgent.includes('Edge')) {
      console.log('Edge version detected');
    }
  }

  // Alternative download method for browsers that block automatic downloads
  private forceDownload(pdfBytes: Uint8Array, filename: string): boolean {
    try {
      console.log('🔄 Trying force download method...');

      // Convert to base64
      const base64 = btoa(String.fromCharCode(...pdfBytes));
      const dataUrl = `data:application/pdf;base64,${base64}`;

      // Create link with data URL
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = filename;
      link.style.display = 'none';

      // Add to DOM and trigger
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

             console.log('✅ Force download method completed');
       this.showDownloadNotification(true, filename);
       return true;

    } catch (error: any) {
      console.error('❌ Force download failed:', error);
      return false;
    }
  }

  // User notification helper
  private showDownloadNotification(success: boolean, filename: string): void {
    if (success) {
      // Create a temporary notification
      const notification = document.createElement('div');
      notification.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        background: #4CAF50;
        color: white;
        padding: 15px 20px;
        border-radius: 5px;
        box-shadow: 0 4px 8px rgba(0,0,0,0.2);
        z-index: 10000;
        font-family: Arial, sans-serif;
        font-size: 14px;
        max-width: 300px;
      `;
      notification.innerHTML = `
        <div style="display: flex; align-items: center;">
          <span style="margin-right: 10px;">✅</span>
          <div>
            <strong>Download Successful!</strong><br>
            ${filename} is being downloaded.
          </div>
        </div>
      `;

      document.body.appendChild(notification);

      // Remove after 5 seconds
      setTimeout(() => {
        if (notification.parentNode) {
          notification.parentNode.removeChild(notification);
        }
      }, 5000);

    } else {
      // Show error notification
      const notification = document.createElement('div');
      notification.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        background: #f44336;
        color: white;
        padding: 15px 20px;
        border-radius: 5px;
        box-shadow: 0 4px 8px rgba(0,0,0,0.2);
        z-index: 10000;
        font-family: Arial, sans-serif;
        font-size: 14px;
        max-width: 300px;
      `;
      notification.innerHTML = `
        <div style="display: flex; align-items: center;">
          <span style="margin-right: 10px;">❌</span>
          <div>
            <strong>Download Failed</strong><br>
            Check browser settings or try again.
          </div>
        </div>
      `;

      document.body.appendChild(notification);

      // Remove after 8 seconds
      setTimeout(() => {
        if (notification.parentNode) {
          notification.parentNode.removeChild(notification);
        }
      }, 8000);
    }
  }

  // File upload dialog test handler
  onDashboardFileChange(event: Event, method: string) {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files.length > 0) {
      console.log(`[File Upload Test - ${method}] File(s) selected:`, input.files);
    } else {
      console.log(`[File Upload Test - ${method}] No file selected`);
    }
  }

  // Add a helper to check if a supplier is legacy (no supplier_id or no joined supplier)
  isLegacySupplier(entry: any): boolean {
    return !entry.supplier_id || !entry.suppliers;
  }

  // Helper to check if a supplier name is legacy (for legend display)
  isLegacySupplierByName(supplierName: string): boolean {
    const entry = this.costHistory.find(e => e.supplier_display_name === supplierName);
    return !!entry && !!entry.is_legacy_supplier;
  }
}