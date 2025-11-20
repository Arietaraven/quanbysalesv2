import { Component, OnInit, ViewChild, ChangeDetectorRef } from '@angular/core';
import { SupabaseAuthService } from '../../services/supabase-auth.service';
import { SupabaseService } from '../../services/supabase.service';
import { EquipmentEventService } from '../../services/equipment-quantity.service';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { SidebarComponent } from '../../nav/sidebar/sidebar.component';
import { DeliveryReceiptComponent } from '../delivery-receipt/delivery-receipt.component';
import { animate, style, transition, trigger, state, keyframes } from '@angular/animations';
import { ToastModule } from 'primeng/toast';
import { MessageService } from 'primeng/api';
import { BreadcrumbComponent } from '../../breadcrumb/breadcrumb.component';
import { environment } from '../../../environments/environment';
import { ToastService } from '../../services/toast.service';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { MatSnackBar } from '@angular/material/snack-bar';

interface ProjectMaterial {
  id?: string;
  equipment_id: string;
  quantity: number;
  name: string;
  model: string;
  brand: string;
  srp: number;
  supplier?: string;
  profitMargin?: number;
  cost?: number;
  actual_cost?: number;
  previousQuantity?: number;
  decremented?: boolean;
  status?: 'approved' | 'rejected';
  brochure_url?: string | null;
}

interface CreateProjectMaterial {
  equipmentId: string;
  quantity: number;
}

interface Equipment {
  id: string;
  name: string;
  description: string;
  quantity: number;
  status: string;
  condition?: string;
  items?: Equipment[];
  model?: string;
  brand?: string;
  supplier?: string;
  deleted_at?: string | null;
  srp: number;
  product_images: string[];
  brochure_url?: string | null;
}

interface Project {
    id: string;
  name: string;
  description: string;
  materials: ProjectMaterial[];
  client_name: string;
  client_phone?: string;
  client_address?: string;
  client_email?: string;
  fileUrl?: string[];
  file: File | null;
  delivered?: boolean;
  subtotal?: number;
  vat?: number;
  total?: number;
  delivery_status?: string;
}

const SUPABASE_URL = environment.SUPABASE_URL;
const SUPABASE_ANON_KEY = environment.SUPABASE_KEY;

interface PostgrestError {
  message: string;
  details: string;
  hint: string;
  code: string;
}

@Component({
  selector: 'app-project-materials',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    SidebarComponent,
    ToastModule,
    BreadcrumbComponent
  ],
  templateUrl: './project-materials.component.html',
  styleUrls: ['./project-materials.component.css'],
  providers: [MessageService],
  animations: [
    trigger('flyToSidebar', [
      state('normal', style({
        transform: 'scale(1)',
        opacity: 1
      })),
      state('flying', style({
        transform: 'scale(0.1) translateX(-500px) translateY(-200px)',
        opacity: 0
      })),
      transition('normal => flying', [
        animate('500ms ease-in', keyframes([
          style({ transform: 'scale(0.9) translateX(-50px)', offset: 0.3 }),
          style({ transform: 'scale(0.5) translateX(-200px) translateY(-50px)', offset: 0.6 }),
          style({ transform: 'scale(0.1) translateX(-500px) translateY(-200px)', opacity: 0, offset: 1.0 })
        ]))
      ])
    ])
  ]
})

export class ProjectMaterialsComponent implements OnInit {
    @ViewChild(DeliveryReceiptComponent) deliveryReceiptComponent!: DeliveryReceiptComponent;
  private supabase: SupabaseClient;
  userEmail: string | null = null;
  userId: string | null = null;
  isLoading: boolean = true;
  showModal: boolean = false;
  showEditModal: boolean = false;
  showDeleteModal: boolean = false;
  showEquipmentDetailsModal: boolean = false;
  projects: any[] = [];
  equipmentList: Equipment[] = [];
  filteredEquipmentList: Equipment[] = [];
  rawEquipmentList: Equipment[] = [];
  selectedEquipmentDetails: Equipment | null = null;
  selectedMaterials: any[] = [];
   editProject: { id: string; name: string; description: string; client_name?: string; client_address?: string; client_email?: string; client_phone?: string; materials: ProjectMaterial[]; file_url?: string[] | string } | null = null;
  showProjectDetailsModal: boolean = false;
  selectedProject: any = null;
  selectedEquipments: ProjectMaterial[] = [];
  viewedEquipments: string[] = [];
  selectedItems: string[] = [];
  currentDateTime: string = '';
  totalSrp: number = 0;
  myProjects: any[] = [];
  otherProjects: any[] = [];
  isDeleting = false;
  showToast = false;
  toastMessage = '';
  allChecked: boolean = false;
  searchTerm: string = '';
  showImageModal: boolean = false;
  selectedImageUrl: string = '';
  project: Project = {
    id: '',
    name: '',
    description: '',
    materials: [],
    client_name: '',
    client_phone: '',
    client_address: '',
    client_email: '',
    fileUrl: [],
    file: null,
    delivered: false,
    subtotal: 0,
    vat: 0,
    total: 0
  };
  showTemplatesModal = false;
  savedTemplates: { id: string; title: string; items: any[] }[] = [];
  rejectedItems: Set<string> = new Set();
  animationState = 'normal';
  isAnimating = false;
  isSidebarCollapsed: boolean = false
  isCollapsed = false;
  isDarkMode: boolean = false;
  openMenuProjectId: string | null = null;
  isDragOver: boolean = false;
  isModalLoading: boolean = false;
  isCreatingProject: boolean = false; // Add this property

  // Pagination state for My Projects
  myProjectsPageIndex = 0;
  myProjectsPageSize = 5;
  // Pagination state for Others Projects
  otherProjectsPageIndex = 0;
  otherProjectsPageSize = 5;

  projectSearchTerm: string = '';
  myProjectsSearchTerm: string = '';
  otherProjectsSearchTerm: string = '';

  private equipmentMap: { [id: string]: Equipment } = {};

  constructor(
    private supabaseService: SupabaseService,
    private equipmentEventService: EquipmentEventService,
    private messageService: MessageService,
    private cdr: ChangeDetectorRef,
    private toastService: ToastService,
    private snackBar: MatSnackBar
  ) {
    this.supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  }

  onSidebarCollapsed(collapsed: boolean) {
    this.isCollapsed = collapsed;
    this.cdr.detectChanges();
  }

  onThemeChange(theme: string) {
    this.cdr.detectChanges();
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
    this.initializeTheme();
    document.addEventListener('click', this.handleDocumentClick);
    try {
      const user = await this.supabaseService.getCurrentUser();
      if (user) {
        this.userId = user.id;
        this.userEmail = user.email;
        await this.fetchEquipment();
        await this.fetchProjects();
        this.updateDateTime();
      } else {
        this.showErrorToast('User not authenticated, skipping data fetch');
        this.userId = null;
        this.userEmail = null;
      }
    } catch (error) {
      this.showErrorToast('Error in ngOnInit: ' + (error instanceof Error ? error.message : error));
    } finally {
      setTimeout(() => {
        this.isLoading = false;
      }, 1000);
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

  toggleActionMenu(projectId: string) {
    this.openMenuProjectId = this.openMenuProjectId === projectId ? null : projectId;
    this.updateTableOverflow();
  }

  closeActionMenu() {
    if (this.openMenuProjectId !== null) {
      this.openMenuProjectId = null;
      this.updateTableOverflow();
    }
  }

  private updateTableOverflow(): void {
    const container = document.querySelector('app-project-materials .modern-table-container');
    if (container) {
      if (this.openMenuProjectId !== null) {
        container.classList.add('overflow-visible');
      } else {
        container.classList.remove('overflow-visible');
      }
    }
  }

  updateDateTime() {
    const now = new Date();
    this.currentDateTime = now.toLocaleString();
  }
  showSuccessToast(message: string) {
    this.snackBar.open(message, 'Close', {
      duration: 3500,
      horizontalPosition: 'right',
      verticalPosition: 'top',
      panelClass: ['success-snackbar']
    });
  }

  showErrorToast(message: string) {
    this.snackBar.open(message, 'Close', {
      duration: 3500,
      horizontalPosition: 'right',
      verticalPosition: 'top',
      panelClass: ['error-snackbar']
    });
  }

  async openTemplatesModal() {
  this.showTemplatesModal = true;
  await this.fetchSavedTemplates('', []);
}

  closeTemplatesModal() {
    this.showTemplatesModal = false;
  }

  async fetchSavedTemplates(title: string, items: any[]) {
  try {
     const entry = { title, items, timestamp: new Date().toISOString() };
    const templates = await this.supabaseService.getSavedEquipment();
    this.savedTemplates = (templates || []).map((template: any) => ({
      id: template.id,
      title: template.title,
      items: template.items
    }));
  } catch (error) {
    console.error('❌ Failed to fetch saved templates from Supabase:', error);
    this.savedTemplates = [];
  }
}


  applyTemplateToProject(template: { id: string; title: string; items: any[] }) {
  this.selectedEquipments = template.items.map(item => {
    const eq = this.equipmentList.find(e => e.id === item.id) || {
      srp: 0,
      supplier: '',
      brochure_url: null,
      brand: '',
      model: ''
    };

    return {
      equipment_id: item.id,
      name: item.name,
      model: item.model || eq.model || '',
      brand: item.brand || eq.brand || '',
      supplier: item.supplier || eq.supplier || '',
      srp: eq.srp,
      quantity: item.quantity,
      profitMargin: item.profitMargin ?? 20,
      brochure_url: eq.brochure_url || null
    };
  });

  this.selectedItems = this.selectedEquipments.map(e => e.equipment_id);
  this.project.materials = [...this.selectedEquipments];
  this.closeTemplatesModal();
}

  async fetchEquipment() {
    try {
        this.showSuccessToast('Fetching available equipment...');

        const { data: allEquipment, error: allError } = await this.supabase
            .from('equipments')
            .select('*');

        if (allError) throw allError;
        // this.showSuccessToast('ALL equipment (including deleted) loaded.');

        // Build equipmentMap from allEquipment (not just rawEquipmentList)
        this.equipmentMap = {};
        allEquipment.forEach(e => {
          this.equipmentMap[e.id] = e;
        });

        // Fetch equipment from both equipments and inhouse tables
        const { data: rawEquipmentList, error } = await this.supabase
        .from('equipments')
        .select('id, name, quantity, description, srp, brand, model, supplier, product_images, brochure_url, deleted_at')
        .is('deleted_at', null);

        if (error) throw error;

        // Also fetch from inhouse table
        const { data: inhouseEquipmentList, error: inhouseError } = await this.supabase
        .from('inhouse')
        .select('id, name, quantity, description, srp, brand, model, supplier, product_images, brochure_url, deleted_at')
        .is('deleted_at', null);

        if (inhouseError) {
            console.error('Error fetching inhouse equipment:', inhouseError);
        }

        // Combine equipment from both tables
        const combinedEquipment = [...(rawEquipmentList || []), ...(inhouseEquipmentList || [])];

        if (combinedEquipment.length === 0) {
            this.showErrorToast('No equipment found in database!');
            this.equipmentList = [];
            this.rawEquipmentList = [];
            return;
        }

        // Use the actual current quantity from the database instead of calculating
        // The backend already decrements the actual quantity when materials are added to projects
        const availableEquipment = combinedEquipment
            .map(equipment => {
                // Use the actual current quantity from the database
                const finalQuantity = equipment.quantity;

                // this.showSuccessToast(`${equipment.name} (${equipment.model}): Available=${finalQuantity}`);

                return {
                    ...equipment,
                    quantity: finalQuantity,
                    srp: equipment.srp ?? 0,
                    status: finalQuantity > 0 ? 'available' : 'out-of-stock',
                    originalQuantity: equipment.quantity
                };
            })
            .filter(equipment => {
                const keep = equipment.quantity > 0;
                if (!keep) {
                    this.showErrorToast(`Filtered out: ${equipment.name} - Not enough available quantity.`);
                }
                return keep;
            });

        // this.showSuccessToast('Available equipment after filtering.');

        const groupedEquipmentMap = new Map<string, Equipment>();
        const duplicateCheck = new Map<string, number>();

        for (const equipment of availableEquipment) {
            const strictKey = `${equipment.id}-${equipment.name}-${equipment.model}-${equipment.brand}`.toLowerCase();

            const similarKey = `${equipment.name}-${equipment.model}-${equipment.brand}`.toLowerCase();
            duplicateCheck.set(similarKey, (duplicateCheck.get(similarKey) || 0) + 1);

            if (groupedEquipmentMap.has(strictKey)) {
                this.showErrorToast(`🤔 Duplicate equipment detected: ${strictKey}`);
                continue;
            }

            groupedEquipmentMap.set(strictKey, {
                ...equipment,
                items: [equipment]
            });
        }

        duplicateCheck.forEach((count, key) => {
            if (count > 1) {
                // this.showSuccessToast(`🔍 Found ${count} similar items for: ${key}`);
            }
        });

        this.equipmentList = Array.from(groupedEquipmentMap.values());
        this.rawEquipmentList = availableEquipment;

        // this.showSuccessToast('Final grouped equipment list loaded.');
        console.log('✅ Final grouped equipment list:', this.equipmentList);
        console.log('🔢 Total available items:', this.equipmentList.length);

        if (this.equipmentList.length <= 2) {
            this.showErrorToast('Unexpected low item count! Check equipment database.');

            this.showErrorToast('🔄 TEMPORARY: Showing all items regardless of quantity');
            this.equipmentList = rawEquipmentList.map(e => ({
                ...e,
                status: 'available'
            }));
        }

    } catch (error) {
        this.showErrorToast('Failed to load equipment.');
        setTimeout(() => this.showToast = false, 5000);
    }
}

async fetchProjects() {
  try {
    // this.showSuccessToast('[fetchProjects] userId: ' + this.userId);
    const allProjects = await this.supabaseService.getAllProjects();
    this.myProjects = allProjects.filter((p: any) => p.user_id === this.userId);
    this.otherProjects = allProjects.filter((p: any) => p.user_id !== this.userId);

    const enrichMaterials = async (project: any) => {
      const materials = await this.supabaseService.getProjectMaterials(project.id);
      // Fetch equipment details for each material
      const enrichedMaterials = await Promise.all(materials.map(async (material: any) => {
        let equipmentDetails = null;
        try {
          const inhouseResult = await this.supabaseService.getInHouseEquipmentById(material.equipment_id);
          if (inhouseResult.data) {
            equipmentDetails = inhouseResult.data;
          } else {
            equipmentDetails = await this.supabaseService.getEquipmentDetailsById(material.equipment_id);
          }
        } catch (error) {
          console.error(`Error fetching equipment details for ID ${material.equipment_id}:`, error);
        }
        return {
          ...material,
          name: equipmentDetails?.name || 'Unknown Equipment',
          model: equipmentDetails?.model || 'N/A',
          brand: equipmentDetails?.brand || 'N/A',
          supplier: equipmentDetails?.supplier || 'N/A',
          cost: equipmentDetails?.srp || 0,
          srp: equipmentDetails?.srp || 0,
          quantity: material.quantity,
          profitMargin: material.profitMargin ?? 20,
          actual_cost: material.actual_cost, // Use the stored value only!
          // actual_cost: ((equipmentDetails?.srp || 0) * material.quantity) * (1 + ((material.profitMargin ?? 20) / 100)),
          status: material.status || 'approved' // Preserve the status from database
        };
      }));
      return {
        ...project,
        materials: enrichedMaterials
      };
    };
    this.myProjects = await Promise.all(this.myProjects.map(enrichMaterials));
    this.otherProjects = await Promise.all(this.otherProjects.map(enrichMaterials));
    // this.showSuccessToast('[fetchProjects] myProjects:');
    // this.showSuccessToast('[fetchProjects] otherProjects:');
    // Always update the main projects array
    this.projects = [...this.myProjects, ...this.otherProjects];
  } catch (error) {
    this.showErrorToast('Error fetching projects: ' + (error instanceof Error ? error.message : error));
    this.myProjects = [];
    this.otherProjects = [];
    this.projects = [];
  }
}

  async submitProject() {
    if (this.isCreatingProject) return; // Prevent multiple submissions

    this.isCreatingProject = true; // Start loading
    try {
      console.log('🔍 Debug: selectedEquipments length:', this.selectedEquipments.length);
      console.log('🔍 Debug: selectedEquipments:', this.selectedEquipments);
      
      // Debug: Check quantities before project creation
      for (const material of this.selectedEquipments) {
        const currentQuantity = await this.supabaseService.getEquipmentQuantity(material.equipment_id);
        console.log(`📊 Before project creation - Equipment ${material.equipment_id}: ${currentQuantity} units available`);
      }
      
      this.project.materials = [...this.selectedEquipments];

      // Calculate totals using only approved materials for financial calculations
      const approvedEquipments = this.project.materials.filter(m => m.status !== 'rejected');
      const subtotal = approvedEquipments.reduce((sum, item) => sum + this.getActualCost(item), 0);
      const vat = subtotal * 0.12;
      const total = subtotal + vat;
      const projectData = {
        name: this.project.name,
        description: this.project.description,
        client_name: this.project.client_name,
        client_address: this.project.client_address,
        client_email: this.project.client_email,
        client_phone: this.project.client_phone,
        user_id: this.userId,
        subtotal,
        vat,
        total,
        file_url: JSON.stringify(this.project.fileUrl ?? []),
        delivery_status: 'pending'
      };
      const createdProject = await this.supabaseService.createProject(projectData);
      if (createdProject) {
        console.log('🔍 Debug: Project created with ID:', createdProject.id);
        
        // Log activity for project creation
        await this.supabaseService.logActivity(
          'project_created',
          createdProject.id,
          `Project "${createdProject.name}" was created.`
        );
        
        // Save project materials to the project_materials table
        const materialsToInsert = this.selectedEquipments.map(material => ({
          equipment_id: material.equipment_id,
          quantity: material.quantity,
          profit_margin: material.profitMargin || 20,
          actual_cost: this.getActualCost(material),
          status: material.status || 'approved'
        }));
        console.log('🔍 Debug: Materials to insert:', materialsToInsert);
        
        await this.supabaseService.addProjectMaterials(createdProject.id, materialsToInsert);
        console.log('🔍 Debug: Materials saved successfully');
        console.log('🔄 Stock decrement should have been triggered for each material');
        
        // Debug: Check quantities after project creation
        for (const material of this.selectedEquipments) {
          const currentQuantity = await this.supabaseService.getEquipmentQuantity(material.equipment_id);
          console.log(`📊 After project creation - Equipment ${material.equipment_id}: ${currentQuantity} units available`);
        }
        
        // Notify equipment event service about the equipment used in this project
        const equipmentIds = this.selectedEquipments.map(material => material.equipment_id);
        this.equipmentEventService.notifyProjectUsage(equipmentIds);
        
        // Add the new project to the myProjects array so it appears immediately
        this.myProjects.unshift(createdProject);
        this.showSuccessToast('🎉 Project created successfully!');
        
        // Refresh equipment list to show updated quantities immediately
        await this.fetchEquipment();
        
        // Refresh projects to ensure materials are properly loaded
        await this.fetchProjects();
        
        // Close modal after everything is saved
        this.closeModal();
      }
    } catch (error) {
      console.error('❌ Error in submitProject:', error);
      this.showErrorToast('Failed to create project. Please try again.');
    } finally {
      this.isCreatingProject = false; // Stop loading
    }
  }

  async saveEditedProject() {
    if (!this.editProject) return;
    const projectId = this.editProject.id;
    const allMaterials = this.editProject.materials; // Save ALL materials, not just approved ones
    try {
      console.log('🔍 Debug: Updating project:', projectId);
      console.log('🔍 Debug: Materials to update:', allMaterials);
      
      // Debug: Check quantities before project update
      for (const material of allMaterials) {
        const currentQuantity = await this.supabaseService.getEquipmentQuantity(material.equipment_id);
        console.log(`📊 Before project update - Equipment ${material.equipment_id}: ${currentQuantity} units available`);
      }
      
      // 1️⃣ Calculate totals using only approved materials for financial calculations
      const approvedMaterials = allMaterials.filter(m => m.status !== 'rejected');
      const subtotal = approvedMaterials.reduce((sum, item) => sum + this.getActualCost(item), 0);
      const vat = subtotal * 0.12;
      const total = subtotal + vat;

      // Update project details using backend API
      await this.supabaseService.updateProject(projectId, {
        name: this.editProject.name,
        description: this.editProject.description,
        client_name: this.editProject.client_name,
        client_address: this.editProject.client_address,
        client_email: this.editProject.client_email,
        client_phone: this.editProject.client_phone,
        subtotal,
        vat,
        total,
        file_url: JSON.stringify(this.editProject.file_url ?? []),
      });

      // Use the new intelligent update method instead of delete-then-insert
      const materialsToUpdate = allMaterials.map(material => ({
        equipment_id: material.equipment_id,
        quantity: material.quantity,
        profit_margin: material.profitMargin || 20,
        actual_cost: this.getActualCost(material),
        status: material.status || 'approved'
      }));
      
      await this.supabaseService.updateProjectMaterials(projectId, materialsToUpdate);
      
      // Debug: Check quantities after project update
      for (const material of allMaterials) {
        const currentQuantity = await this.supabaseService.getEquipmentQuantity(material.equipment_id);
        console.log(`📊 After project update - Equipment ${material.equipment_id}: ${currentQuantity} units available`);
      }
      
      // Notify equipment event service about the equipment used in this project update
      const equipmentIds = allMaterials.map(material => material.equipment_id);
      this.equipmentEventService.notifyMaterialUpdate(equipmentIds);
      
      this.showSuccessToast('✅ Project successfully updated!');
      this.closeEditModal();
      await this.fetchProjects();
      await this.fetchEquipment();
    } catch (error) {
      this.showErrorToast('❌ Error updating project: ' + (error instanceof Error ? error.message : error));
    }
  }

  async deleteProject(projectId: string | null) {
    this.isModalLoading = true;
    try {
      if (!projectId) {
        this.showErrorToast('❌ Unable to delete project. Invalid project ID.');
        return;
      }
      
      // Get project materials before deletion to notify about quantity restoration
      const projectMaterials = await this.supabaseService.getProjectMaterials(projectId);
      const equipmentIds = projectMaterials.map((material: any) => material.equipment_id);
      
      await this.supabaseService.deleteProject(projectId);
      
      // Notify equipment event service about the equipment quantities being restored
      if (equipmentIds.length > 0) {
        this.equipmentEventService.notifyProjectDeletion(equipmentIds);
      }
      
      this.projects = this.projects.filter(project => project.id !== projectId);
      await this.fetchProjects();
      await this.fetchEquipment();
    } catch (error) {
      this.showErrorToast('❌ Error deleting project: ' + (error instanceof Error ? error.message : error));
    } finally {
      this.isModalLoading = false;
    }
  }

  async viewProject(project: any) {
    this.isModalLoading = true;
    try {
      const fullProject = await this.supabaseService.getProjectById(project.id);
      const materials = await this.supabaseService.getProjectMaterials(project.id);

      // Enrich materials with equipment details (fetch from backend)
      const enrichedMaterials = materials.map((material: any) => {
        const equipmentDetails = this.equipmentMap[material.equipment_id];
        return {
          ...material,
          name: equipmentDetails?.name || 'Unknown Equipment',
          model: equipmentDetails?.model || 'N/A',
          brand: equipmentDetails?.brand || 'N/A',
          srp: equipmentDetails?.srp || 0,
          supplier: equipmentDetails?.supplier || 'Unknown Supplier',
          cost: material.cost || equipmentDetails?.srp || 0,
          profit_margin: material.profit_margin || 20,
          actual_cost: material.actual_cost !== undefined ? material.actual_cost : (material.cost || equipmentDetails?.srp || 0) * material.quantity * (1 + (material.profit_margin || 20) / 100),
          status: material.status || 'approved' // Preserve the status from database
        };
      });

      this.selectedProject = {
        ...fullProject,
        materials: enrichedMaterials,
        file_url: (() => {
          if (Array.isArray(fullProject.file_url)) return fullProject.file_url;
          if (typeof fullProject.file_url === 'string') {
            try {
              const parsed = JSON.parse(fullProject.file_url);
              if (Array.isArray(parsed)) return parsed;
              if (parsed) return [parsed];
            } catch {
              if (fullProject.file_url) return [fullProject.file_url];
            }
          }
          return [];
        })(),
        subtotal: fullProject.subtotal,
        vat: fullProject.vat,
        total: fullProject.total
      };
      this.showProjectDetailsModal = true;
    } catch (error) {
      this.showErrorToast('❌ Error viewing project: ' + (error instanceof Error ? error.message : error));
    } finally {
      this.isModalLoading = false;
    }
  }

 async markAsDelivered(project: Project) {
  try {
    const updatedStatus = 'delivering';
    await this.supabaseService.updateProject(project.id, { delivery_status: updatedStatus });
    project.delivery_status = updatedStatus;

    // Log activity for project delivery
    await this.supabaseService.logActivity(
      'project_delivering',
      project.id,
      `Project "${project.name}" is now out for delivery.`
    );

    // Create a delivery receipt so it appears in the Delivery Receipts table
    await this.supabaseService.createDeliveryReceipt({
      project_id: project.id,
      project_name: project.name,
      client_name: project.client_name,
      delivery_date: new Date().toISOString().split('T')[0], // today's date
      status: 'Delivering',
      attached_file: null
    });

    this.snackBar.open(
      `🚚 Project "${project.name}" is now out for delivery! The client will be notified once it is delivered.`,
      'Close',
      {
        duration: 3500,
        horizontalPosition: 'right',
        verticalPosition: 'top',
        panelClass: ['success-snackbar']
      }
    );
    this.closeProjectDetailsModal();
  } catch (error) {
    this.snackBar.open('Failed to mark project as delivering. Please try again.', 'Close', {
      duration: 3500,
      horizontalPosition: 'right',
      verticalPosition: 'top',
      panelClass: ['error-snackbar']
    });
  }
}

  getTotalSrp(project: { materials: ProjectMaterial[] }): number {
  return project.materials.reduce((sum: number, material: ProjectMaterial) =>
    sum + ((material.srp || 0) * material.quantity),
    0
  );
}


getTotalSelectedSrp(): number {
    const total = this.selectedEquipments.reduce((sum, item) => {
        if (item.status === 'rejected') {
            return sum;
        }

        const srp = item.srp ?? 0;
        const quantity = item.quantity ?? 0;
        const margin = item.profitMargin ?? 20;

        const baseCost = srp * quantity;
        const profit = baseCost * (margin / 100);
        const actualCost = baseCost + profit;

        return sum + actualCost;
    }, 0);

    return total;
}




openModal() {
    this.showModal = true;

    this.filteredEquipmentList = [...this.equipmentList];

    console.log('✅ Selected Equipments BEFORE opening modal:', this.selectedEquipments);

    if (this.selectedEquipments.length === 0) {
      console.log('⚠️ No previously selected equipment. Initializing an empty list.');
      this.selectedEquipments = [];
    } else {
      console.log('✅ Restoring selected equipments:', this.selectedEquipments);
    }

    this.project.materials = [...this.selectedEquipments];

    console.log("🛠️ Project Materials after openModal:", this.project.materials);
  }

  closeModal() {
    this.showModal = false;
    this.resetForm();
  }

  async editProjectModal(project: any) {
    this.isModalLoading = true;
    await this.fetchEquipment();
    try {
        console.log(`🔄 Fetching materials for project: ${project.id}`);
        const materials = await this.supabaseService.getProjectMaterials(project.id);
        console.log('📦 Raw materials from backend:', materials);
        const enrichedMaterials = materials.map((material: any) => {
            const equipmentDetails = this.equipmentMap[material.equipment_id];
            return {
                ...material,
                name: equipmentDetails?.name || 'Unknown Equipment',
                model: equipmentDetails?.model || 'N/A',
                brand: equipmentDetails?.brand || 'N/A',
                supplier: equipmentDetails?.supplier || 'N/A',
                cost: equipmentDetails?.srp || 0,
                srp: equipmentDetails?.srp || 0,
                quantity: material.quantity,
                profitMargin: material.profitMargin ?? 20,
                actual_cost: ((equipmentDetails?.srp || 0) * material.quantity) * (1 + ((material.profitMargin ?? 20) / 100)),
                status: material.status || 'approved' // Preserve the status from database
            };
        });
        // Deduplicate by equipment_id
        const dedupedMaterials = Array.from(new Map(enrichedMaterials.map(m => [m.equipment_id, m])).values());
        this.editProject = {
          id: project.id,
          name: project.name,
          description: project.description,
          client_name: project.client_name,
          client_address: project.client_address,
          client_email: project.client_email,
          client_phone: project.client_phone,
          materials: dedupedMaterials,
          file_url: (() => {
            if (Array.isArray(project.file_url)) return project.file_url;
            if (typeof project.file_url === 'string') {
              try {
                const parsed = JSON.parse(project.file_url);
                if (Array.isArray(parsed)) return parsed;
                if (parsed) return [parsed];
              } catch {
                if (project.file_url) return [project.file_url];
              }
            }
            return [];
          })()
        };
        this.filteredEquipmentList = [...this.equipmentList];
        this.showEditModal = true;
    } catch (error) {
        console.error('❌ Error fetching project materials:', error);
        this.showErrorToast('❌ Failed to load project for editing');
    } finally {
      this.isModalLoading = false;
    }
}

  closeEditModal() {
    this.showEditModal = false;
  }



  confirmDeleteProject(project: any) {
    if (!project?.id) {
        console.error('❌ Error: Project ID is missing.');
        alert('❌ Unable to delete project. Invalid project.');
        return;
    }
    this.selectedProject = project;
    this.showDeleteModal = true;

    console.log(`⚠ Confirming deletion for project: ${project.name || 'Unnamed Project'}`);
}


  openDeleteModal(project: any) {
    this.selectedProject = project;
    this.showDeleteModal = true;
  }

  closeDeleteModal() {
    this.showDeleteModal = false;
    this.selectedProject = null;
  }

  updateTotalSrp() {
    console.log("📌 Calculating Total SRP for selected items...");
    this.selectedEquipments.forEach(item => {
        console.log(`➡️ ${item.name}: SRP = ${item.srp}, Quantity = ${item.quantity}`);
    });

    this.totalSrp = this.selectedEquipments.reduce((sum, item) =>
        sum + ((item.srp ?? 0) * item.quantity), 0
    );

    console.log("✅ Total SRP Calculated:", this.totalSrp);
}

toggleFullEquipmentSelection(equipment: Equipment) {
  console.log("🛠️ Toggling full selection for:", equipment);

  const existingIndex = this.selectedEquipments.findIndex(eq => eq.equipment_id === equipment.id);

  if (existingIndex === -1) {
      this.selectedEquipments.push({
          equipment_id: equipment.id,
          name: equipment.name,
          model: equipment.model || 'N/A',
          brand: equipment.brand || 'N/A',
          quantity: 1,
          srp: equipment.srp ?? 0,
          supplier: equipment.supplier || 'N/A',
          brochure_url: equipment.brochure_url || null
      });
  } else {
      this.selectedEquipments.splice(existingIndex, 1);
  }

  this.updateTotalSrp();
}

toggleEquipment(equipment: Equipment) {
    if (this.showEditModal && this.editProject) {
        const index = this.editProject.materials.findIndex(eq => eq.equipment_id === equipment.id);
        if (index !== -1) {
            // Deselect: remove from array
            this.editProject.materials.splice(index, 1);
        } else {
            // Select: add to array
            this.editProject.materials.push({
                equipment_id: equipment.id,
                name: equipment.name,
                model: equipment.model || 'N/A',
                brand: equipment.brand || 'N/A',
                supplier: equipment.supplier || 'N/A',
                cost: equipment.srp || 0,
                quantity: 1,
                srp: equipment.srp ?? 0,
                profitMargin: 20,
                actual_cost: this.calculateActualCost(equipment.srp ?? 0, 20)
            });
        }
    } else {
        const index = this.selectedEquipments.findIndex(eq => eq.equipment_id === equipment.id);
        if (index === -1) {
            this.selectedEquipments.push({
                equipment_id: equipment.id,
                name: equipment.name,
                model: equipment.model || 'N/A',
                brand: equipment.brand || 'N/A',
                supplier: equipment.supplier || 'N/A',
                cost: equipment.srp || 0,
                quantity: 1,
                srp: equipment.srp ?? 0,
                profitMargin: 20,
                actual_cost: this.calculateActualCost(equipment.srp ?? 0, 20)
            });
        } else {
            this.selectedEquipments.splice(index, 1);
        }
    }
}

private calculateActualCost(srp: number, profitMargin: number): number {
    return srp * (1 + (profitMargin / 100));
}


removeSelectedEquipment(equipmentId: string) {
  if (this.showEditModal && this.editProject) {
      const index = this.editProject.materials.findIndex(item => item.equipment_id === equipmentId);
      if (index !== -1) {
          const removedItem = this.editProject.materials[index];

          this.editProject.materials.splice(index, 1);
          console.log("✅ Equipment removed from editProject.materials:", equipmentId);
          console.log("✅ Updated editProject.materials:", this.editProject.materials);

          const equipment = this.equipmentList.find(e => e.id === equipmentId);
          if (equipment) {
              equipment.quantity += removedItem.quantity;
              console.log(`♻️ Restored stock for ${removedItem.name}: +${removedItem.quantity}`);
          }

          this.editProject = { ...this.editProject };
      }
  } else {
      const index = this.selectedEquipments.findIndex(item => item.equipment_id === equipmentId);
      if (index !== -1) {
          const removedItem = this.selectedEquipments[index];

          this.selectedEquipments.splice(index, 1);
          console.log("✅ Equipment removed from selectedEquipments:", equipmentId);
          console.log("✅ Updated selectedEquipments:", this.selectedEquipments);

          const equipment = this.equipmentList.find(e => e.id === equipmentId);
          if (equipment) {
              equipment.quantity += removedItem.quantity;
              console.log(`♻️ Restored stock for ${removedItem.name}: +${removedItem.quantity}`);
          }
      }
  }

  this.fetchEquipment();
}


async validateQuantity(material: ProjectMaterial) {
  const equipment = this.getEquipmentById(material.equipment_id);
  if (!equipment) return;

  const previousQuantity = material.previousQuantity ?? material.quantity;

  if (material.quantity < 1) {
    material.quantity = 1;
  }

  if (material.quantity > equipment.quantity + previousQuantity) {
    alert(`❌ Not enough stock! Available: ${equipment.quantity + previousQuantity}`);
    material.quantity = equipment.quantity + previousQuantity;
  }

  const quantityDifference = previousQuantity - material.quantity;

  console.log('Previous quantity:', previousQuantity);
  console.log('New quantity:', material.quantity);
  console.log('Quantity difference:', quantityDifference);

  if (quantityDifference > 0) {
    try {
      await this.supabaseService.decrementEquipmentQuantityProject(
        material.equipment_id,
        quantityDifference
      );
      console.log(`✅ Decremented stock by ${quantityDifference}`);
    } catch (error) {
      console.error('Error decrementing stock:', error);
    }
  }

  material.previousQuantity = material.quantity;
}

storePreviousQuantity(material: ProjectMaterial) {
  if (material.previousQuantity == null) {
    material.previousQuantity = material.quantity;
  }
}

addDeliveryReceipt(projectId: string, projectName: string, clientName: string, deliveryDate: string) {
  const deliveryReceipt = {
    project_id: projectId,
    project_name: projectName,
    client_name: clientName,
    delivery_date: deliveryDate,
    status: 'Delivering',
    attached_file: null,
  };

  this.supabase
    .from('delivery_receipts')
    .insert([deliveryReceipt])
    .select()
    .then(({ data, error }) => {
      if (error) {
        console.error('Error inserting delivery receipt:', error.message);
        return;
      }
      console.log('✅ Delivery receipt added:', data);
    });
}


  async handleFileUpload(event: any) {
    const files = event.target.files;
    this.processProjectFiles(files);
  }

  processProjectFiles(fileList: FileList) {
    if (!fileList) return;
    if (!Array.isArray(this.project.fileUrl)) this.project.fileUrl = [];
    for (let i = 0; i < fileList.length; i++) {
      const file = fileList[i];
      // Simulate upload by creating an object URL
      const url = URL.createObjectURL(file);
      this.project.fileUrl.push(url);
    }
  }

  removeProjectFile(index: number) {
    if (Array.isArray(this.project.fileUrl)) {
      this.project.fileUrl.splice(index, 1);
    }
  }

getFileType(url: string): 'image' | 'pdf' | 'other' {
  if (url.match(/\.(jpeg|jpg|gif|png|webp)$/i)) return 'image';
  if (url.match(/\.pdf$/i)) return 'pdf';
  return 'other';
}

isArray(val: any): boolean {
  return Array.isArray(val);
}

async handleEditFileUpload(event: any) {
  const files: FileList = event.target.files;
  if (!files || files.length === 0) return;

  const bucketName = 'project-files';
  const uploadedUrls: string[] = [];

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    const fileName = `projects/${Date.now()}_${file.name}`;
    try {
      const { data, error } = await this.supabase.storage.from(bucketName).upload(fileName, file);
      if (error) {
        console.error('❌ Error uploading file:', error);
        alert('❌ Failed to upload file: ' + file.name);
        continue;
      }

      const { data: publicData } = this.supabase.storage.from(bucketName).getPublicUrl(fileName);
      if (publicData) {
        uploadedUrls.push(publicData.publicUrl);
        console.log('✅ File uploaded successfully:', publicData.publicUrl);
      } else {
        console.error('❌ Failed to retrieve public URL for:', file.name);
      }
    } catch (err) {
      console.error('❌ Unexpected error during file upload:', err);
    }
  }

  this.editProject!.file_url = [...(this.editProject!.file_url || []), ...uploadedUrls];
}

rejectEquipment(equipment: any) {
    equipment.status = 'rejected';
    const eq = this.equipmentList.find(e => e.id === equipment.equipment_id);
    if (eq) {
        eq.quantity += equipment.quantity;
    }
    console.log(`❌ Rejected equipment: ${equipment.name}`);
}

approveEquipment(equipment: any) {
    equipment.status = 'approved';
    const eq = this.equipmentList.find(e => e.id === equipment.equipment_id);
    if (eq && eq.quantity >= equipment.quantity) {
        eq.quantity -= equipment.quantity;
    }
    console.log(`✅ Approved equipment: ${equipment.name}`);
}

  getTotalMaterials(projects: any[]): number {
    return projects.reduce((total, project) => total + (project.materials?.length || 0), 0);
  }

  getMaterialsCountClass(count: number): string {
    if (count === 0) return 'materials-badge-danger';
    if (count < 3) return 'materials-badge-warning';
    if (count < 5) return 'materials-badge-info';
    return 'materials-badge-success';
  }

  getTotalProjectValue(project: any): number {
    if (!project?.materials?.length) return 0;
    return project.materials.reduce((total: number, material: any) => {
      const actualCost = material.actual_cost || this.getActualCost(material);
      return total + actualCost;
    }, 0);
  }

  getStatusSeverity(status: string | undefined): string {
    if (!status) return 'primary';

    switch(status.toLowerCase()) {
      case 'delivered': return 'success';
      case 'delivering': return 'info';
      case 'pending': return 'warning';
      case 'cancelled': return 'danger';
      default: return 'primary';
    }
  }

  getDisplayStatus(status: string | undefined): string {
    if (!status) return 'Pending';

    const statusMap: {[key: string]: string} = {
      'delivered': 'Delivered',
      'completed': 'Completed',
      'in progress': 'In Progress',
      'delivering': 'Delivering',
      'pending': 'Pending',
      'not yet delivered': 'Not Yet Delivered',
      'cancelled': 'Cancelled',
      'rejected': 'Rejected'
    };

    return statusMap[status.toLowerCase()] || status;
  }

  getEquipmentById(equipmentId: string): Equipment | null {
    return this.equipmentList.find(e => e.id === equipmentId)
        || this.rawEquipmentList.find(e => e.id === equipmentId)
        || null;
}


viewEquipmentDetails(equipment: Equipment) {
  console.log("🔍 Viewing equipment details:", equipment);

  this.selectedEquipmentDetails = equipment;
  this.showEquipmentDetailsModal = true;

  if (!this.viewedEquipments.includes(equipment.id)) {
    this.viewedEquipments.push(equipment.id);
  }
}


closeEquipmentDetailsModal() {
  this.showEquipmentDetailsModal = false;

  if (!this.selectedEquipmentDetails) return;

  console.log("🛠️ Closing Equipment Details Modal. Selected equipment:", this.selectedEquipmentDetails);

  if (!this.isEquipmentSelected(this.selectedEquipmentDetails.id)) {
      this.selectedEquipments.push({
          equipment_id: this.selectedEquipmentDetails.id,
          name: this.selectedEquipmentDetails.name,
          model: this.selectedEquipmentDetails.model || 'N/A',
          brand: this.selectedEquipmentDetails.brand || 'N/A',
          quantity: 1,
          srp: this.selectedEquipmentDetails.srp ?? 0
      });

      console.log(`✅ Equipment added from modal: ${this.selectedEquipmentDetails.name}`);
  }

  this.updateTotalSrp();

  this.selectedEquipmentDetails = null;
}

  findMaterialIndex(equipmentId: string): number {
    return this.project.materials.findIndex((m: ProjectMaterial) => m.equipment_id === equipmentId);
  }

  findEditMaterialIndex(equipmentId: string): number {
    if (!this.editProject) return -1;
    return this.editProject.materials.findIndex((m: ProjectMaterial) => m.equipment_id === equipmentId);
  }

  selectIndividualEquipment(equipmentId: string, materialIndex: number) {
    if (materialIndex === -1) return;

    if (this.showEditModal && this.editProject) {
      const material = this.editProject.materials[materialIndex];
      material.equipment_id = equipmentId;
      if (!material.quantity || material.quantity <= 0) {
        material.quantity = 1;
      }
    } else {
      const material = this.project.materials[materialIndex];
      material.equipment_id = equipmentId;
      if (!material.quantity || material.quantity <= 0) {
        material.quantity = 1;
      }
    }

    this.closeEquipmentDetailsModal();
  }

  toggleEquipmentItem(item: Equipment) {
    console.log("🛠️ Toggling equipment item:", item);

    if (this.showEditModal && this.editProject) {
        if (!this.editProject) return;

        const existingIndex = this.editProject.materials.findIndex(m => m.equipment_id === item.id);

        if (existingIndex !== -1) {
            this.editProject.materials.splice(existingIndex, 1);
        } else {
            this.editProject.materials.push({
                equipment_id: item.id,
                name: item.name,
                model: item.model || 'N/A',
                brand: item.brand || 'N/A',
                supplier: item.supplier || 'N/A',
                cost: item.srp || 0,
                quantity: 1,
                srp: item.srp ?? 0,
                profitMargin: 20,
                actual_cost: this.calculateActualCost(item.srp ?? 0, 20)
            });
        }
    } else {
        const existingIndex = this.selectedEquipments.findIndex(eq => eq.equipment_id === item.id);

        if (existingIndex !== -1) {
            this.selectedEquipments.splice(existingIndex, 1);
        } else {
            this.selectedEquipments.push({
                equipment_id: item.id,
                name: item.name,
                model: item.model || 'N/A',
                brand: item.brand || 'N/A',
                supplier: item.supplier || 'N/A',
                cost: item.srp || 0,
                quantity: 1,
                srp: item.srp ?? 0,
                profitMargin: 20,
                actual_cost: this.calculateActualCost(item.srp ?? 0, 20)
            });
        }
    }

    const totalItems = this.selectedEquipmentDetails?.items?.length ?? 0;
    const selectedItemsCount = this.showEditModal && this.editProject
        ? this.editProject.materials.length
        : this.selectedEquipments.length;

    this.allChecked = totalItems > 0 && selectedItemsCount === totalItems;
    this.updateTotalSrp();
}


isEquipmentSelected(equipmentId: string): boolean {
  return !!this.selectedEquipments.find(m => m.equipment_id === equipmentId);
}

addToSelectedEquipments(item: Equipment) {
    const exists = this.selectedEquipments.some(eq => eq.equipment_id === item.id);
    if (!exists) {
        this.selectedEquipments.push({
            equipment_id: item.id,
            name: item.name || 'Unknown',
            model: item.model || 'N/A',
            brand: item.brand || 'N/A',
            supplier: item.supplier || 'N/A',
            cost: item.srp || 0,
            quantity: 1,
            srp: item.srp || 0,
            profitMargin: 20,
            actual_cost: this.calculateActualCost(item.srp || 0, 20)
        });
    }
}

  removeFromSelectedEquipments(itemId: string) {
    const index = this.selectedEquipments.findIndex(eq => eq.equipment_id === itemId);
    if (index !== -1) {
      this.selectedEquipments.splice(index, 1);
    }
  }

  getGroupedSelectedEquipments() {
    const groupedEquipments = new Map<string, {
        name: string;
        model: string;
        brand: string;
        totalQuantity: number;
        srp: number;
    }>();

    for (const equipment of this.selectedEquipments) {
        const key = `${equipment.name}-${equipment.model}-${equipment.brand}`.toLowerCase();

        if (!groupedEquipments.has(key)) {
            groupedEquipments.set(key, {
                name: equipment.name || 'Unknown Equipment',
                model: equipment.model || 'N/A',
                brand: equipment.brand || 'N/A',
                totalQuantity: equipment.quantity,
                srp: equipment.srp || 0
            });
        } else {
            const current = groupedEquipments.get(key)!;
            current.totalQuantity += equipment.quantity;
            current.srp = Math.max(current.srp, equipment.srp || 0);
        }
    }

    return Array.from(groupedEquipments.values());
}

  filterEquipmentList() {
    const term = this.searchTerm.toLowerCase();

    this.filteredEquipmentList = this.equipmentList.filter(equipment => {
      console.log('Checking:', equipment);
      return (
        equipment.name?.toLowerCase().includes(term) ||
        equipment.model?.toLowerCase().includes(term) ||
        equipment.brand?.toLowerCase().includes(term) ||
        equipment.supplier?.toLowerCase().includes(term)
      );
    });
  }


getTotalProjectCost(): number {
    if (!this.selectedProject?.materials) return 0;

    const subtotal = this.selectedProject.materials.reduce((total: number, material: ProjectMaterial) => {
        return total + (material.actual_cost || this.getActualCost(material));
    }, 0);

    return subtotal * 1.12;
}



  getActualCost(selected: ProjectMaterial): number {
    const quantity = selected.quantity || 0;
    const cost = selected.cost || selected.srp || 0;

    const margin = selected.profitMargin ?? 20;

    const baseCost = cost * quantity;
    const profit = baseCost * (margin / 100);
    return baseCost + profit;
  }


  updateActualCostInEdit(material: any): void {
    const quantity = material.quantity || 0;
    const cost = material.cost || 0;
    const margin = material.profitMargin ?? 20;
    const baseCost = cost * quantity;
    const profit = baseCost * (margin / 100);
    material.actual_cost = baseCost + profit;
  }


    calculateVAT(): number {
  const subtotal = this.getTotalSelectedSrp();
  return subtotal * 0.12;
}

calculateTotalWithVAT(): number {
  const subtotal = this.getTotalSelectedSrp();
  return subtotal * 1.12;
}


  resetForm() {
    this.project = {
      id: '',
      name: '',
      description: '',
      materials: [],
      client_name: '',
      client_phone: '',
      client_address: '',
      client_email: '',
      fileUrl: [],
      file: null,
      delivered: false,
      subtotal: 0,
      vat: 0,
      total: 0
    };
    this.selectedEquipments = [];
  }

expandDescription(project: any) {
  project.expanded = !project.expanded;
}

  closeProjectDetailsModal() {
    this.showProjectDetailsModal = false;
  }

  rejectMaterialInEdit(material: any) {
    material.status = 'rejected';
  }

  approveMaterialInEdit(material: any) {
    material.status = 'approved';
  }

  get editProjectFileUrls(): string[] {
  if (!this.editProject || !this.editProject.file_url) return [];
  if (Array.isArray(this.editProject.file_url)) return this.editProject.file_url;
  if (typeof this.editProject.file_url === 'string') {
    try {
      const parsed = JSON.parse(this.editProject.file_url);
      if (Array.isArray(parsed)) return parsed;
      if (parsed) return [parsed];
    } catch {
      return [this.editProject.file_url];
    }
  }
  return [];
}

removeEditFile(index: number) {
  if (!this.editProject) return;
  const urls = this.editProjectFileUrls;
  urls.splice(index, 1);
  this.editProject.file_url = [...urls];
}

viewFileAttached(url: string) {
  window.open(url, '_blank');
}

closeImageModal() {
  this.showImageModal = false;
}

// Helper for edit mode checkbox checked state
isEquipmentSelectedInEdit(equipmentId: string): boolean {
  return !!(this.editProject && this.editProject.materials && this.editProject.materials.some(m => m.equipment_id === equipmentId));
}

// Edit mode financial summary methods
getEditProjectSubtotal(): number {
  if (!this.editProject) return 0;
  return this.editProject.materials
    .filter(m => m.status !== 'rejected')
    .reduce((sum, item) => sum + this.getActualCost(item), 0);
}

getEditProjectVAT(): number {
  return this.getEditProjectSubtotal() * 0.12;
}

getEditProjectTotal(): number {
  return this.getEditProjectSubtotal() * 1.12;
}

handleFileDrop(event: DragEvent) {
  event.preventDefault();
  this.isDragOver = false;
  if (!event.dataTransfer?.files) return;
  this.processProjectFiles(event.dataTransfer.files);
}

onDragOver(event: DragEvent) {
  event.preventDefault();
  this.isDragOver = true;
}

onDragLeave(event: DragEvent) {
  event.preventDefault();
  this.isDragOver = false;
}

// Method to handle numeric-only input for phone numbers
onPhoneInput(event: Event) {
  const target = event.target as HTMLInputElement;
  const value = target.value;
  // Remove all non-numeric characters except + (for country code)
  const numericValue = value.replace(/[^\d+]/g, '');
  // Ensure only one + at the beginning
  const cleanValue = numericValue.replace(/\+/g, (match, index) => index === 0 ? '+' : '');

  // Limit to 11 digits (excluding the + symbol)
  const digitsOnly = cleanValue.replace(/\+/g, '');
  if (digitsOnly.length > 11) {
    const limitedValue = cleanValue.startsWith('+') ? '+' + digitsOnly.substring(0, 11) : digitsOnly.substring(0, 11);
    target.value = limitedValue;

    // Update the model
    if (target.getAttribute('data-model') === 'project') {
      this.project.client_phone = limitedValue;
    } else if (target.getAttribute('data-model') === 'editProject') {
      if (this.editProject) {
        this.editProject.client_phone = limitedValue;
      }
    }
    return;
  }

  target.value = cleanValue;

  // Update the model
  if (target.getAttribute('data-model') === 'project') {
    this.project.client_phone = cleanValue;
  } else if (target.getAttribute('data-model') === 'editProject') {
    if (this.editProject) {
      this.editProject.client_phone = cleanValue;
    }
  }
}

// Method to get the current character count for phone number
getPhoneCharCount(phoneValue: string | undefined): number {
  if (!phoneValue) return 0;
  // Count only digits, excluding the + symbol
  return phoneValue.replace(/\+/g, '').length;
}

downloadProjectAsPDF() {
  if (!this.selectedProject) return;
  const doc = new jsPDF();
  let y = 15;
  doc.setFontSize(18);
  doc.text(this.selectedProject.name || 'Project Details', 14, y);
  y += 10;
  doc.setFontSize(12);
  doc.text(`Delivery Status: ${this.getDisplayStatus(this.selectedProject.delivery_status) || 'Active'}`, 14, y);
  y += 10;
  doc.text('Client Information:', 14, y);
  y += 7;
  doc.setFontSize(10);

  // Helper for multi-line address/email
  function drawField(label: string, value: string | undefined, y: number) {
    doc.setFont('helvetica', 'bold');
    doc.text(`${label}:`, 16, y);
    doc.setFont('helvetica', 'normal');
    const lines = doc.splitTextToSize(String(value ?? 'N/A'), 120);
    lines.forEach((line: string, i: number) => {
      doc.text(line, 50, y + i * 5);
    });
    return y + (lines.length * 5);
  }

  y = drawField('Client Name', this.selectedProject.client_name, y);
  y = drawField('Client Address', this.selectedProject.client_address, y);
  y = drawField('Client Email', this.selectedProject.client_email, y);
  y = drawField('Client Phone', this.selectedProject.client_phone, y);
  y += 4;

  doc.setFontSize(12);
  doc.text('Project Description:', 14, y);
  y += 7;
  doc.setFontSize(10);
  doc.text(this.selectedProject.description || 'No description available', 16, y, { maxWidth: 180 });
  y += 12;
  doc.setFontSize(12);
  doc.text('Financial Summary:', 14, y);
  y += 7;
  doc.setFontSize(10);
  doc.text(`Subtotal: ${this.selectedProject.subtotal ? this.selectedProject.subtotal.toLocaleString('en-US', { style: 'currency', currency: 'PHP' }) : 'N/A'}`, 16, y);
  y += 6;
  doc.text(`VAT: ${this.selectedProject.vat ? this.selectedProject.vat.toLocaleString('en-US', { style: 'currency', currency: 'PHP' }) : 'N/A'}`, 16, y);
  y += 6;
  doc.text(`Total: ${this.selectedProject.total ? this.selectedProject.total.toLocaleString('en-US', { style: 'currency', currency: 'PHP' }) : 'N/A'}`, 16, y);
  y += 10;
  doc.setFontSize(12);
  doc.text('Materials Used:', 14, y);
  y += 5;

  const materials = (this.selectedProject.materials || []).map((mat: any) => [
    mat.name || 'N/A',
    mat.quantity || 0,
    mat.srp ? mat.srp.toLocaleString('en-US', { style: 'currency', currency: 'PHP' }) : 'N/A',
    mat.actual_cost ? mat.actual_cost.toLocaleString('en-US', { style: 'currency', currency: 'PHP' }) : 'N/A',
    mat.status === 'rejected' ? 'REJECTED' : 'APPROVED',
    mat.status === 'rejected'
  ]);

  autoTable(doc, {
    head: [['Material Name', 'Quantity', 'SRP (each)', 'Total', 'Status']],
    body: materials,
    startY: y + 2,
    styles: { fontSize: 10 },
    headStyles: { fillColor: [59, 130, 246] },
    margin: { left: 14, right: 14 },
    didParseCell: function (data) {
      // Red row background for rejected
      if (Array.isArray(data.row.raw) && data.row.raw[5]) {
        data.cell.styles.textColor = [220, 38, 38]; // red
        data.cell.styles.fontStyle = 'italic';
        if (data.column.index === 4) { // Status column
          data.cell.styles.fillColor = [220, 38, 38]; // red background
          data.cell.styles.textColor = [255, 255, 255]; // white text
        }
      }
    },
    didDrawCell: function (data) {
      // Draw strikethrough for all columns if rejected
      if (Array.isArray(data.row.raw) && data.row.raw[5]) {
        const { cell, doc } = data;
        const y = cell.y + cell.height / 2;
        doc.setDrawColor(220, 38, 38);
        doc.setLineWidth(0.5);
        doc.line(cell.x + 2, y, cell.x + cell.width - 2, y);
      }
    }
  });

  doc.save(`${this.selectedProject.name || 'project-details'}.pdf`);
}

  getFilteredMyProjects() {
    const term = this.myProjectsSearchTerm.trim().toLowerCase();
    if (!term) return this.myProjects;
    return this.myProjects.filter(
      p =>
        (p.name && p.name.toLowerCase().includes(term)) ||
        (p.client_name && p.client_name.toLowerCase().includes(term))
    );
  }
  getFilteredOtherProjects() {
    const term = this.otherProjectsSearchTerm.trim().toLowerCase();
    if (!term) return this.otherProjects;
    return this.otherProjects.filter(
      p =>
        (p.name && p.name.toLowerCase().includes(term)) ||
        (p.client_name && p.client_name.toLowerCase().includes(term))
    );
  }

  getPaginatedMyProjects() {
    const filtered = this.getFilteredMyProjects();
    const start = this.myProjectsPageIndex * this.myProjectsPageSize;
    return filtered.slice(start, start + this.myProjectsPageSize);
  }
  getPaginatedOtherProjects() {
    const filtered = this.getFilteredOtherProjects();
    const start = this.otherProjectsPageIndex * this.otherProjectsPageSize;
    return filtered.slice(start, start + this.otherProjectsPageSize);
  }

  onMyProjectsPageChange(page: number) {
    this.myProjectsPageIndex = page;
  }
  onOtherProjectsPageChange(page: number) {
    this.otherProjectsPageIndex = page;
  }

  getMyProjectsPageEnd(): number {
    return Math.min((this.myProjectsPageIndex + 1) * this.myProjectsPageSize, this.myProjects.length);
  }
  getMyProjectsLastPage(): number {
    return Math.floor((this.myProjects.length - 1) / this.myProjectsPageSize);
  }
  getOtherProjectsPageEnd(): number {
    return Math.min((this.otherProjectsPageIndex + 1) * this.otherProjectsPageSize, this.otherProjects.length);
  }
  getOtherProjectsLastPage(): number {
    return Math.floor((this.otherProjects.length - 1) / this.otherProjectsPageSize);
  }
}
