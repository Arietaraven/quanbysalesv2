import { Component, OnInit, Inject, ChangeDetectorRef, ViewChild, ViewChildren, QueryList, ElementRef } from '@angular/core';
import { MatDialogRef, MAT_DIALOG_DATA } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import QRCode from 'qrcode';
import JsBarcode from 'jsbarcode';
import { SupabaseService } from '../../services/supabase.service';
import { FormsModule } from '@angular/forms';
import { NgIf, CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { trigger, state, style, transition, animate } from '@angular/animations';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import * as tf from '@tensorflow/tfjs';
import * as use from '@tensorflow-models/universal-sentence-encoder';
import { MatSnackBarModule } from '@angular/material/snack-bar';
import { SessionExpiredDialogComponent } from '../../session-expired-dialog/session-expired-dialog.component';
import { MatDialog } from '@angular/material/dialog';

// Add this at the top of the file, outside the class
function isFile(obj: any): obj is File {
  return typeof File !== 'undefined' && obj instanceof File;
}

interface InhouseEquipment {
  id?: string;
  name: string;
  quantity: number;
  box_quantity?: number;
  images: string[];
  serial_number: string;
  qr_code: string;
  barcode: string;
  date_acquired: string;
  product_type: string;
  brand: string;
  model: string;
  condition: string;
  damaged: boolean;
  repair_logs: any[];
  return_slip: string | File;
  inactive_reason?: string;
  inactive_location?: string;
  status?: string;
  // Add new properties
  property_number?: string;
  size?: string;
  color?: string;
  software_name?: string;
  subscription_expiry?: string;
}

interface CategoryContext {
  [key: string]: string;
}

interface CategorySpecs {
  [key: string]: string[];
}


// New interface for package/bundle equipment
interface PackageEquipment {
  id?: string;
  package_name: string;
  package_description: string;
  package_srp: number;
  package_supplier_cost: number;
  package_quantity: number;
  package_location: string;
  package_supplier: string;
  package_images: string[];
  package_brochure?: File | null;
  package_brochure_url: string;
  package_condition: string;
  package_damaged: boolean;
  package_repair_logs: any[];
  package_return_slip: string | File;
  package_ownership_type: string;
  package_category: string;
  package_variety: string;
  package_date_acquired: string;
  package_lifespan_months: number;
  package_barcode: string;
  package_qr_code: string;
  package_box_quantity: number;
  // Individual items in the package
  package_items: PackageItem[];
}

interface PackageItem {
  id?: string;
  item_name: string;
  item_category: string;
  item_brand: string;
  item_model: string;
  item_quantity: number;
  item_images: string[];
  item_condition: string;
  item_damaged: boolean;
  item_repair_logs: any[];
  item_return_slip: string | File;
  item_location: string;
  item_date_acquired: string;
  item_lifespan_months: number;
  item_barcode: string;
  item_qr_code: string;
  item_box_quantity: number;
  item_ownership_type: string;
  item_variety: string;
  item_brochure?: File | null;
  item_brochure_url: string;
  customBrand?: string;
  customModel?: string;
}

@Component({
  selector: 'app-add-equipment',
  standalone: true,
  imports: [FormsModule, CommonModule, NgIf, MatDialogModule, MatIconModule, MatProgressSpinnerModule,  MatSnackBarModule],
  templateUrl: './add-equipment.component.html',
  styleUrls: ['./add-equipment.component.css'],
  animations: [
  trigger('dialogContainer', [
    transition(':enter', [
      style({ opacity: 0, transform: 'scale(0.9) translateY(20px)' }),
      animate('200ms ease-out',
        style({ opacity: 1, transform: 'scale(1) translateY(0)' })
      )
    ]),
    transition(':leave', [
      animate('150ms ease-in',
        style({ opacity: 0, transform: 'scale(0.95) translateY(10px)' })
      )
    ])
  ])
]
})

export class AddEquipmentComponent implements OnInit {
  isEditMode = false;
  suppliers: any[] = [];
  equipmentId: string | null = null;
  supplierEquipments: any[] = [];
  isFormOpen = false;
  selectedFormType: string = 'pcParts';
  today: string = new Date().toISOString().split('T')[0];
  newRepairLogVisible = false;
  newRepairLog = { date: '', description: '' };
  isSubmitting = false;
  dragOver: { [key: number]: boolean } = {};
  dragOverId: string | null = null;

  // Add these properties
  isLoading = false;
  loadingMessage = 'Adding equipment...';

  // Add uploading states for different upload areas
  uploadingStates = {
    images: {} as { [key: number]: boolean },
    inhouseImages: {} as { [key: number]: boolean },
    brochures: {} as { [key: number]: boolean },
    returnSlips: {} as { [key: number]: boolean },
    inhouseReturnSlips: {} as { [key: number]: boolean },
    packageImages: {} as { [key: number]: boolean },
    packageBrochures: {} as { [key: number]: boolean } // <-- add this line
  };

  // Add file tracking for brochures and return slips
  uploadedFiles = {
    brochures: {} as { [key: number]: { name: string; size: string; url: string } },
    returnSlips: {} as { [key: number]: { name: string; size: string; url: string } },
    inhouseReturnSlips: {} as { [key: number]: { name: string; size: string; url: string } }
  };

  // Package/Bundle equipment properties
  packageDataArray: PackageEquipment[] = [{
    package_name: '',
    package_description: '',
    package_srp: 0,
    package_supplier_cost: 0,
    package_quantity: 0,
    package_location: '',
    package_supplier: '',
    package_images: [],
    package_brochure: null,
    package_brochure_url: '',
    package_condition: '',
    package_damaged: false,
    package_repair_logs: [],
    package_return_slip: '',
    package_ownership_type: 'private',
    package_category: 'Package',
    package_variety: '',
    package_date_acquired: new Date().toISOString().split('T')[0],
    package_lifespan_months: 12,
    package_barcode: '',
    package_qr_code: '',
    package_box_quantity: 0,
    package_items: [{
      item_name: '',
      item_category: '',
      item_brand: '',
      item_model: '',
      item_quantity: 1,
      item_images: [],
      item_condition: '',
      item_damaged: false,
      item_repair_logs: [],
      item_return_slip: '',
      item_location: '',
      item_date_acquired: new Date().toISOString().split('T')[0],
      item_lifespan_months: 12,
      item_barcode: '',
      item_qr_code: '',
      item_box_quantity: 0,
      item_ownership_type: 'private',
      item_variety: '',
      item_brochure: null,
      item_brochure_url: ''
    }]
  }];

  pcPartsDataArray = [{
    category: '',
    name: '',
    model: '',
    brand: '',
    supplier: '',
    cost: 0,
    quantity: 0,
    images: [] as string[]
  }];

  inhouseEquipment: any = {
    name: '',
    brand: '',       // Add this
    model: '',       // Add this
    quantity: 1,
    serial_number: '',
    qr_code: '',
    barcode: '',
    images: [] as string[],
    date_acquired: new Date().toISOString().split('T')[0],
    product_type: 'operational_equipment'
  };

inhouseEquipmentArray: InhouseEquipment[] = [{
  name: '',
  quantity: 1,
  box_quantity: 0,
  images: [],
  serial_number: '',
  qr_code: '',
  barcode: '',
  date_acquired: new Date().toISOString().split('T')[0],
  product_type: 'operational_equipment',
  brand: '',
  model: '',
  condition: '',
  damaged: false,
  repair_logs: [],
  return_slip: '',
  // Add any other required properties from your interface
}];

  productCategories = [
    { value: 'operational_equipment', label: 'Operational Equipment' },
    { value: 'supplies', label: 'Supplies' },
    { value: 'software_subscriptions', label: 'Software/Subscriptions' },
    { value: 'operational_assets', label: 'Operational Assets' },
    { value: 'others', label: 'Others' }
  ];

  pcPartCategories: string[] = [
    'CPU', 'CPU Cooler', 'Motherboard', 'Memory', 'Storage', 'Video Card', 'Case',
    'Power Supply', 'Operating System', 'Monitor',
    'Expansion Cards / Networking - Sound Cards',
    'Expansion Cards / Networking - Wired Network Adapters',
    'Expansion Cards / Networking - Wireless Network Adapters',
    'Peripherals - Headphones', 'Peripherals - Keyboards', 'Peripherals - Mice',
    'Peripherals - Speakers', 'Peripherals - Webcams',
    'Accessories / Other',
    'Others'
  ];

  // 🔹 Equipment Data Array
  equipmentDataArray = [{
    serial_no: '',
    name: '',
    model: '',
    brand: '',
    supplier: '',
    supplier_cost: 0,
    srp: 0,
    quantity: 0,
    box_quantity: 0,
    location: '',
    description: '',
    variety: '',
    qr_code: '',
    product_images: [] as string[],
    repair_logs: [] as any[],
    return_slip: '',
    damaged: false,
    condition: '',
    date_acquired: '',  // 🔹 New field
    lifespan_months: 12, // 🔹 Default lifespan of 12 months
    barcode: '',
    item_type: 'Expendable',
    category: '',
    brochure: null as File | null,
    brochure_url: '',
    ownership_type: 'private'
  }];

  private model: any;
  private isModelLoading = false;

  // Add these category descriptions
private categoryDescriptions: { [key: string]: string } = {
  'CPU': 'high-performance central processing unit designed for optimal computing power and multitasking capabilities',
  'CPU Cooler': 'efficient thermal solution for maintaining optimal processor temperatures with advanced cooling technology',
  'Motherboard': 'advanced system board providing essential connectivity and expansion options with modern interface support',
  'Memory': 'high-speed RAM module for smooth multitasking and enhanced system performance with reliable data handling',
  'Storage': 'reliable data storage solution with optimized read/write speeds and secure data management',
  'Video Card': 'powerful graphics processing unit for superior visual performance and gaming capabilities',
  'Case': 'durable computer chassis with excellent airflow and component compatibility for optimal system cooling',
  'Power Supply': 'stable and efficient power delivery unit with protection features and reliable voltage regulation',
  'Operating System': 'comprehensive software platform providing user interface and system management capabilities',
  'Monitor': 'high-quality display panel with crisp image reproduction and eye-care technology',
  'Expansion Cards / Networking - Sound Cards': 'advanced audio processing card for superior sound quality and audio management',
  'Expansion Cards / Networking - Wired Network Adapters': 'reliable ethernet connectivity solution for stable network performance',
  'Expansion Cards / Networking - Wireless Network Adapters': 'high-speed wireless connectivity solution with broad compatibility',
  'Peripherals - Headphones': 'comfortable audio device with precise sound reproduction and noise isolation',
  'Peripherals - Keyboards': 'responsive input device with ergonomic design and customizable features',
  'Peripherals - Mice': 'precise pointing device with ergonomic comfort and adjustable sensitivity',
  'Peripherals - Speakers': 'clear audio output device with balanced sound reproduction and rich bass response',
  'Peripherals - Webcams': 'high-definition video capture device with clear communications and low-light performance',
  'Accessories / Other': 'essential computing accessories designed for enhanced functionality and user experience'
};

private featuresByCategory: { [key: string]: string[] } = {
  'CPU': [
    'multiple processing cores for parallel computing',
    'advanced cache system for quick data access',
    'integrated graphics capabilities',
    'power-efficient design',
    'overclocking support',
    'compatible with latest motherboard sockets'
  ],
  'CPU Cooler': [
    'efficient heat dissipation design',
    'quiet operation technology',
    'customizable RGB lighting',
    'compact form factor',
    'easy installation mechanism',
    'compatible with multiple CPU sockets'
  ],
  'Motherboard': [
    'multiple PCIe expansion slots',
    'advanced BIOS features',
    'robust power delivery system',
    'high-speed RAM support',
    'integrated audio solution',
    'multiple storage connectors'
  ],
  'Memory': [
    'high-frequency operation',
    'low latency timings',
    'XMP profile support',
    'heat spreader design',
    'stable performance',
    'compatibility with latest platforms'
  ],
  'Storage': [
    'high data transfer speeds',
    'large storage capacity',
    'reliable data protection',
    'advanced caching system',
    'durable construction',
    'power loss protection'
  ],
  'Video Card': [
    'powerful graphics processor',
    'high-speed memory interface',
    'advanced cooling system',
    'multiple display support',
    'ray tracing capabilities',
    'efficient power consumption'
  ],
  'Monitor': [
    'high refresh rate display',
    'wide color gamut support',
    'adaptive sync technology',
    'ergonomic stand design',
    'multiple input ports',
    'built-in speakers'
  ],
  'Peripherals - Mice': [
    'ergonomic design for comfortable extended use',
    'precise optical/laser sensor tracking',
    'adjustable DPI settings',
    'programmable macro buttons',
    'durable switches rated for millions of clicks',
    'customizable RGB lighting'
  ],
  'Peripherals - Keyboards': [
    'mechanical/membrane key switches',
    'anti-ghosting capability',
    'customizable backlighting',
    'multimedia control keys',
    'built-in wrist rest',
    'spill-resistant design'
  ],
  'Peripherals - Headphones': [
    'high-fidelity audio drivers',
    'comfortable ear cushions',
    'noise isolation technology',
    'detachable microphone',
    'inline volume controls',
    'durable construction'
  ],
  'Peripherals - Speakers': [
    'clear audio reproduction',
    'powerful bass response',
    'multiple input options',
    'built-in amplifier',
    'compact design',
    'wireless connectivity'
  ],
  'Peripherals - Webcams': [
    'HD/4K video capture',
    'auto-focus capability',
    'low-light performance',
    'built-in microphone',
    'wide-angle lens',
    'privacy shutter'
  ]
};

private categorySearchTerms: { [key: string]: string[] } = {
  'CPU': [
    'processor', 'gaming cpu', 'desktop cpu', 'workstation processor',
    'intel', 'amd', 'ryzen', 'core i7', 'core i9', 'threadripper',
    'multi core', 'processing power', 'computer processor'
  ],
  'Memory': [
    'ram', 'ddr4', 'ddr5', 'gaming memory', 'desktop ram',
    'high performance ram', 'rgb ram', 'memory upgrade',
    'corsair', 'gskill', 'crucial', 'kingston'
  ],
  'Storage': [
    'ssd', 'hdd', 'nvme', 'm.2', 'hard drive', 'solid state drive',
    'external drive', 'samsung', 'western digital', 'seagate',
    'storage upgrade', 'fast storage'
  ],
  'Video Card': [
    'gpu', 'graphics card', 'gaming gpu', 'nvidia', 'amd',
    'rtx', 'radeon', 'geforce', '4k gaming', 'ray tracing',
    'mining gpu', 'video editing gpu'
  ],
  'Monitor': [
    'gaming monitor', 'display', 'screen', '4k monitor', 'ultrawide',
    'curved monitor', 'high refresh rate', '144hz', '240hz',
    'asus', 'lg', 'samsung', 'dell'
  ],
  'Peripherals - Mice': [
    'gaming mouse', 'wireless mouse', 'ergonomic mouse', 'bluetooth mouse',
    'logitech', 'razer', 'corsair', 'dpi adjustable', 'rgb mouse',
    'mouse for gaming', 'office mouse'
  ],
  'Peripherals - Keyboards': [
    'mechanical keyboard', 'gaming keyboard', 'wireless keyboard',
    'rgb keyboard', 'cherry mx', 'tkl keyboard', 'full size keyboard',
    'razer', 'corsair', 'logitech', 'ducky'
  ]
};


  constructor(
    private supabaseService: SupabaseService,
    private router: Router,
    private cdRef: ChangeDetectorRef,
    public dialogRef: MatDialogRef<AddEquipmentComponent>,
    @Inject(MAT_DIALOG_DATA) public data: any, // Inject dialog data
    private snackBar: MatSnackBar,
    public dialog: MatDialog // <-- Add this line
  ) {}

  // Add this property to the component class
  lastGeneratedPropertyNumber: string | null = null;

  @ViewChildren('fileInput') fileInputs!: QueryList<ElementRef<HTMLInputElement>>;
  @ViewChildren('brochureInput') brochureInputs!: QueryList<ElementRef<HTMLInputElement>>;
  @ViewChildren('returnSlipInput') returnSlipInputs!: QueryList<ElementRef<HTMLInputElement>>;
  @ViewChildren('inhouseFileInput') inhouseFileInputs!: QueryList<ElementRef<HTMLInputElement>>;
  @ViewChildren('inhouseReturnSlipInput') inhouseReturnSlipInputs!: QueryList<ElementRef<HTMLInputElement>>;

  isSupplierLocked = false; // Add this property

  // Add this property to track custom category input for each equipment
  customCategoryInputs: { [index: number]: string } = {};
  customInhouseCategoryInputs: { [index: number]: string } = {};
  customModelInputs: { [index: number]: string } = {};
  customInhouseModelInputs: { [index: number]: string } = {};
  customBrandInputs: { [index: number]: string } = {};
  customInhouseBrandInputs: { [index: number]: string } = {};

  // Category-specific model options (with dynamic additions)
  categoryModels: { [key: string]: string[] } = {
    'Motherboard': [
      'AMD Ryzen AM4',
      'Ramsta RS-B450MP MOBO',
      'Ramsta RS-B450-PRO MOBO',
      'GIGABYTE A520M-K-V2 MOBO (KR)',
      'GIGABYTE A520M-K-V2 MOBO (PH)',
      'GIGABYTE B450M-K 2 DIMM MOBO',
      'GIGABYTE B450M DS3H V3',
      'MSI A520M-A PRO',
      'MSI B450M-A PRO II',
      'BIOSTAR A520MH',
      'ASUS PRIME A520M K',
      'ASROCK B550M Pro SE (WHITE)',
      'ASROCK B550M- Pro4'
    ],
    'CPU': [
      'AMD Ryzen R3 3200G',
      'AMD Ryzen R5 2400G',
      'AMD Ryzen R5 3400G',
      'AMD Ryzen R5 4600G',
      'AMD Ryzen R5 4655G',
      'Intel Core i3',
      'Intel Core i5',
      'Intel Core i7',
      'Intel Core i9'
    ],
    'CPU Cooler': [
      'Stock Cooler',
      'Air Cooler',
      'Liquid Cooler',
      'Low Profile Cooler',
      'High Performance Cooler'
    ],
    'Memory': [
      'DDR4 8GB',
      'DDR4 16GB',
      'DDR4 32GB',
      'DDR5 8GB',
      'DDR5 16GB',
      'DDR5 32GB'
    ],
    'Storage': [
      'SSD 256GB',
      'SSD 512GB',
      'SSD 1TB',
      'HDD 1TB',
      'HDD 2TB',
      'HDD 4TB'
    ],
    'Video Card': [
      'NVIDIA RTX 3060',
      'NVIDIA RTX 3070',
      'NVIDIA RTX 3080',
      'NVIDIA RTX 3090',
      'AMD RX 6600',
      'AMD RX 6700',
      'AMD RX 6800'
    ],
    'Case': [
      'ATX Mid Tower',
      'Micro ATX',
      'Mini ITX',
      'Full Tower',
      'Mini Tower'
    ],
    'Power Supply': [
      '450W',
      '550W',
      '650W',
      '750W',
      '850W',
      '1000W'
    ],
    'Monitor': [
      '24 inch 1080p',
      '27 inch 1080p',
      '27 inch 1440p',
      '32 inch 4K',
      'Ultrawide 34 inch',
      'Gaming Monitor 144Hz'
    ]
  };

  // Category-specific brand options (with dynamic additions)
  categoryBrands: { [key: string]: string[] } = {
    'Motherboard': [
      'RYZEN R3 3200G',
      'RYZEN R5 2400G',
      'RYZEN R5 3400G',
      'RYZEN R5 4600G',
      'RYZEN R5 4655G',
      'RYZEN R5 4500',
      'RYZEN R5 5500',
      'RYZEN R5 5600',
      'RYZEN R5 5600G',
      'RYZEN R5 5600GT',
      'RYZEN R5 5600X',
      'RYZEN R7 5700X',
      'RYZEN R7 5700G',
      'RYZEN R7 5700X3D',
      'RYZEN R7 5800X',
      'RYZEN R9 5950X',
      'AMD', 'GIGABYTE', 'MSI', 'ASUS', 'ASROCK', 'BIOSTAR', 'Ramsta'
    ],
    'CPU': [
      'AMD Ryzen R3 3200G',
      'AMD Ryzen R5 2400G',
      'AMD Ryzen R5 3400G',
      'AMD Ryzen R5 4600G',
      'AMD Ryzen R5 4655G',
      'RYZEN R5 4500',
      'RYZEN R5 5500',
      'RYZEN R5 5600',
      'RYZEN R5 5600G',
      'RYZEN R5 5600GT',
      'RYZEN R5 5600X',
      'RYZEN R7 5700X',
      'RYZEN R7 5700G',
      'RYZEN R7 5700X3D',
      'RYZEN R7 5800X',
      'RYZEN R9 5950X',
      'Intel Core i3',
      'Intel Core i5',
      'Intel Core i7',
      'Intel Core i9'
    ],
    'CPU Cooler': [
      'Cooler Master', 'Noctua', 'Corsair', 'NZXT', 'be quiet!', 'Arctic', 'Thermaltake'
    ],
    'Memory': [
      'Corsair', 'G.SKILL', 'Kingston', 'Crucial', 'Team Group', 'Patriot', 'ADATA'
    ],
    'Storage': [
      'Samsung', 'Western Digital', 'Seagate', 'Crucial', 'Kingston', 'ADATA', 'SanDisk'
    ],
    'Video Card': [
      'NVIDIA', 'AMD', 'ASUS', 'MSI', 'GIGABYTE', 'EVGA', 'Sapphire', 'XFX'
    ],
    'Case': [
      'NZXT', 'Corsair', 'Fractal Design', 'Phanteks', 'Cooler Master', 'Lian Li', 'be quiet!'
    ],
    'Power Supply': [
      'Corsair', 'EVGA', 'Seasonic', 'be quiet!', 'Cooler Master', 'Thermaltake', 'FSP'
    ],
    'Monitor': [
      'Samsung', 'LG', 'Dell', 'Acer', 'ASUS', 'HP', 'BenQ', 'ViewSonic', 'Philips', 'AOC'
    ]
  };

  async ngOnInit() {
    // Clear corrupted localStorage data and reset to original options
    this.resetToOriginalOptions();
    
    // Clear any corrupted custom options that might still exist
    this.clearCorruptedCustomOptions();
    
    // Load custom options from localStorage
    this.loadCustomOptionsFromStorage();
    
    await this.loadSuppliers();
    // ✅ Generate property number for the first inhouse equipment if present
    if (this.inhouseEquipmentArray.length > 0) {
      await this.generatePropertyNumber(this.inhouseEquipmentArray[0]);
    }

    // Lock supplier if provided via dialog data
    if (this.data && this.data.supplier) {
      this.isSupplierLocked = true;
      // Pre-fill supplier for all equipment entries
      this.equipmentDataArray.forEach(e => e.supplier = this.data.supplier);
    }

    // ✅ Check if data is passed via MatDialog
    if (this.data && this.data.isEditMode && this.data.equipmentData) {
      this.isEditMode = true;
      this.equipmentId = this.data.equipmentData.id;

      // ✅ Populate the form fields with the equipment data
      this.equipmentDataArray = [{
        serial_no: this.data.equipmentData.serial_no || '',
        name: this.data.equipmentData.name || '',
        model: this.data.equipmentData.model || '',
        brand: this.data.equipmentData.brand || '',
        supplier: this.data.equipmentData.supplier || '',
        supplier_cost: this.data.equipmentData.supplier_cost ?? 0,
        srp: this.data.equipmentData.srp ?? 0,
        quantity: this.data.equipmentData.quantity ?? 1,
        box_quantity: this.data.equipmentData.box_quantity ?? 0,
        location: this.data.equipmentData.location || '',
        description: this.data.equipmentData.description || '',
        variety: this.data.equipmentData.variety || '',
        qr_code: this.data.equipmentData.qr_code || '',
        product_images: this.data.equipmentData.product_images ? [...this.data.equipmentData.product_images] : [],
        repair_logs: this.data.equipmentData.repair_logs ? [...this.data.equipmentData.repair_logs] : [],
        return_slip: this.data.equipmentData.return_slip || '',
        damaged: this.data.equipmentData.damaged ?? false,
        condition: (this.data.equipmentData.condition && this.data.equipmentData.condition.trim() !== '') ? this.data.equipmentData.condition : null,
        date_acquired: this.data.equipmentData.date_acquired || new Date().toISOString().split('T')[0],
        lifespan_months: this.data.equipmentData.lifespan_months ?? 12,
        barcode: this.data.equipmentData.barcode || '',
        item_type: this.data.equipmentData.item_type || 'Expendable',
        category: '',
        brochure: null as File | null,
        brochure_url: '',
        ownership_type: this.data.equipmentData.ownership_type || 'private'
      }];

      console.log('🔄 Editing Equipment:', this.equipmentDataArray);
    } else {
      console.log('➕ Adding New Equipment');
      this.resetForm();
    }
  }

  async handleInhouseImageUpload(event: Event, index: number): Promise<void> {
    console.log('🔍 handleInhouseImageUpload triggered for index:', index);
    console.log('🔍 Event type:', event.type);
    console.log('🔍 Event target:', event.target);

    const input = event.target as HTMLInputElement;
    console.log('🔍 Inhouse input element:', input);
    console.log('🔍 Inhouse input files:', input.files);
    console.log('🔍 Inhouse input files length:', input.files?.length);

    if (input.files && input.files.length > 0) {
      console.log('✅ Inhouse files selected:', input.files.length, 'files');
      console.log('🔍 Inhouse file details:', Array.from(input.files).map(f => ({ name: f.name, size: f.size, type: f.type })));

      // Set uploading state
      this.uploadingStates.inhouseImages[index] = true;
      this.cdRef.detectChanges();

      try {
        const urls = await this.uploadImages(input.files, 'equipment-images', true);
        console.log('🎉 Inhouse upload successful, URLs:', urls);
        this.inhouseEquipmentArray[index].images = urls;
        this.cdRef.detectChanges();
        console.log('📸 Updated inhouse images:', this.inhouseEquipmentArray[index].images);
      } catch (error) {
        console.error('❌ Error uploading inhouse images:', error);
        alert('Failed to upload images. Please try again.');
      } finally {
        // Clear uploading state
        this.uploadingStates.inhouseImages[index] = false;
        this.cdRef.detectChanges();
      }
    } else {
      console.log('❌ No files selected in handleInhouseImageUpload');
    }
  }

// Add method to remove in-house equipment form
removeInhouseEquipment(index: number) {
  this.inhouseEquipmentArray.splice(index, 1);
}

async addInhouseEquipment() {
  const newEquipment: InhouseEquipment = {
    name: '',
    quantity: 1,
    box_quantity: 0,
    images: [],
    serial_number: '',
    qr_code: '',
    barcode: '',
    date_acquired: new Date().toISOString().split('T')[0],
    product_type: 'operational_equipment',
    brand: '',
    model: '',
    condition: '',
    damaged: false,
    repair_logs: [],
    return_slip: ''
  };
  // Generate property number using local sequence
  await this.generatePropertyNumber(newEquipment);
  this.inhouseEquipmentArray.push(newEquipment);
  this.cdRef.detectChanges();
}

  onSupplierChange(event: any, index: number) {
    console.log('onSupplierChange called', { event, index });
    const selectedSupplier = event.target.value;
    this.loadSupplierEquipment(selectedSupplier);

    // ✅ Preserve existing data while updating only the supplier field
    this.equipmentDataArray[index] = {
      ...this.equipmentDataArray[index], // Keep existing values
      supplier: selectedSupplier // Update supplier only
    };
  }

  onClose(): void {
    this.dialogRef.close();
  }

onConditionChange(equipment: InhouseEquipment) {
  console.log('onConditionChange called', { equipment });
  // Clear inactive fields if condition is changed from Inactive
  if (equipment.condition !== 'Inactive') {
    equipment.inactive_reason = undefined;
    equipment.inactive_location = undefined;
  }
}

async loadSupplierEquipment(supplierName: string) {
  if (!supplierName) return;

  const { data, error } = await this.supabaseService
    .from('equipments')
    .select('id, name, model, brand, supplier_cost, srp, product_images')
    .eq('supplier', supplierName);

  if (error) {
    console.error("❌ Error fetching supplier's equipment:", error);
    return;
  }

  this.supplierEquipments = data;
  console.log("✅ Supplier Equipment Loaded:", this.supplierEquipments);
}

  async loadSuppliers() {
    const data = await this.supabaseService.getSuppliers();
    if (data) {
      this.suppliers = data;
    } else {
      console.error('❌ Failed to load suppliers.');
    }
  }

  // Modify the onSubmit method
  async onSubmit() {
    try {
      this.isLoading = true;
      this.loadingMessage = 'Processing equipment submission...';

      // Save all custom options before submission
      this.saveAllCustomOptions();

      for (let i = 0; i < this.equipmentDataArray.length; i++) {
        const equipment = this.equipmentDataArray[i];
        // Use the effective category, model, and brand
        equipment.category = this.getEffectiveCategory(equipment, i, false);
        equipment.model = this.getEffectiveModel(equipment, i, false);
        equipment.brand = this.getEffectiveBrand(equipment, i, false);

        // Set default date if not provided
        if (!equipment.date_acquired) {
          equipment.date_acquired = new Date().toISOString().split('T')[0];
        }

        // Handle image uploads
        this.loadingMessage = 'Uploading images...';
        const imageInput = document.getElementById(`equipmentImageInput${i}`) as HTMLInputElement;
        let imageUrls: string[] = [];
        if (imageInput && imageInput.files) {
          imageUrls = await this.uploadImages(imageInput.files, 'equipment-images', true);
        }

        // Handle brochure upload if exists
        if (equipment.brochure) {
          this.loadingMessage = 'Uploading brochure...';
          const brochureUrl = await this.supabaseService.uploadFile(equipment.brochure, 'equipment-brochures', true);
          if (brochureUrl) {
            equipment.brochure_url = brochureUrl;
          }
        }

        // Remove 'brochure' and 'repair_logs' from the payload by destructuring
        // (repair_logs should be handled separately in equipment_repair_logs table)
        const { brochure, repair_logs, ...equipmentPayload } = equipment;
        
        // Convert empty strings to null for fields with CHECK constraints
        if (equipmentPayload.condition === '') {
          (equipmentPayload as any).condition = null;
        }

        // Handle update or add equipment
        if (this.isEditMode && this.equipmentId) {
          this.loadingMessage = 'Updating equipment...';
          const updateResult = await this.supabaseService.updateEquipment(
            this.equipmentId,
            equipmentPayload
          );

          if (updateResult) {
            this.loadingMessage = 'Generating equipment data...';
            await this.generateAndStoreEmbedding(this.equipmentId, equipmentPayload);

                await this.supabaseService.logActivity(
            'update',
            this.equipmentId,
            `Equipment "${equipment.brand}" was updated in inventory.`
          );

            this.dialogRef.close({
              success: true,
              equipment: updateResult,
              isEditMode: true,
              action: 'update'
            });
            this.showSuccessAnimation('Equipment updated successfully!');
            return;
          } else {
            console.error(`❌ Failed to update equipment: ${equipment.name}`);
            throw new Error('Failed to update equipment');
          }
        } else {
          this.loadingMessage = 'Adding new equipment...';
          const result = await this.supabaseService.addEquipment(equipmentPayload);
          if (result) {
            this.loadingMessage = 'Generating equipment data...';
            await this.generateAndStoreEmbedding(result.id, equipmentPayload);

            this.loadingMessage = 'Storing cost history...';
            const initialCostEntry = {
              supplier_cost: equipment.supplier_cost,
              srp: equipment.srp,
              date_updated: equipment.date_acquired
            };

            await this.supabaseService.addCostHistory(result.id, initialCostEntry);

            if (equipment.item_type === 'Semi-Expendable') {
              this.loadingMessage = 'Scheduling notifications...';
              const expiryDate = new Date(equipment.date_acquired);
              expiryDate.setMonth(expiryDate.getMonth() + equipment.lifespan_months);
              const notificationStart = new Date(expiryDate);
              notificationStart.setMonth(notificationStart.getMonth() - 1);

              const alreadyScheduled = await this.supabaseService.checkExistingNotification(equipment.name, notificationStart);

              if (!alreadyScheduled) {
                await this.scheduleExpiryNotifications(equipment);
              }
            }

             await this.supabaseService.logActivity(
            'add',
            result.id,
            `Equipment "${equipment.brand}" was added to inventory.`
          );

            this.dialogRef.close({
              success: true,
              equipment: result,
              isEditMode: false,
              action: 'add'
            });
            this.showSuccessAnimation('Equipment added successfully!');
            this.snackBar.open('Equipment added successfully!', 'Close', {
              duration: 3000,
              horizontalPosition: 'right',
              verticalPosition: 'top',
              panelClass: ['success-snackbar']
            });
            return;
          } else {
            console.error('❌ Failed to add equipment');
            throw new Error('Failed to add equipment');
          }
        }
      }
    } catch (error) {
      console.error('❌ Error during submission:', error);
      this.dialogRef.close({ success: false, error: error });
      alert('Failed to submit equipment. Please try again.');
    } finally {
      this.isLoading = false;
    }
  }

  // Similarly update submitInhouseEquipment method
  async submitInhouseEquipment() {
    try {
      this.isLoading = true;
      this.loadingMessage = 'Processing in-house equipment submission...';
      this.isSubmitting = true;

      // Save all custom options before submission
      this.saveAllCustomOptions();

      for (let i = 0; i < this.inhouseEquipmentArray.length; i++) {
        const equipment = this.inhouseEquipmentArray[i];
        equipment.product_type = this.getEffectiveCategory(equipment, i, true);
        const effectiveModel = this.getEffectiveModel(equipment, i, true);
        const effectiveBrand = this.getEffectiveBrand(equipment, i, true);

        if (!equipment.name || !equipment.serial_number) {
          alert('Please provide both Name and Serial Number for all equipment.');
          return;
        }

        // Generate property number before saving
        await this.generatePropertyNumber(equipment);

        // Declare uuid here so it's accessible after the loop
        const uuid = self.crypto.randomUUID();

        // Generate QR code and barcode
        this.loadingMessage = 'Generating QR code and barcode...';
        await this.generateQRCode(equipment);
        await this.generateInhouseBarcode(equipment);

        // Upload images
        this.loadingMessage = 'Uploading images...';

        // Handle return slip
        let returnSlipUrl = '';
        if (equipment.return_slip instanceof File) {
          this.loadingMessage = 'Uploading return slip...';
          returnSlipUrl = await this.supabaseService.uploadFile(equipment.return_slip, 'equipment-images', true);
        } else if (typeof equipment.return_slip === 'string') {
          returnSlipUrl = equipment.return_slip;
        }

        // Save custom inputs to dropdowns for future use
        if (equipment.model === 'Others' && this.customInhouseModelInputs[i]) {
          this.saveCustomModelToDropdown(equipment.product_type, this.customInhouseModelInputs[i]);
        }
        if (equipment.brand === 'Others' && this.customInhouseBrandInputs[i]) {
          this.saveCustomBrandToDropdown(equipment.product_type, this.customInhouseBrandInputs[i]);
        }

        // Convert empty strings to null for fields with CHECK constraints
        // Only allow valid condition values: 'Active', 'Inactive', 'Repair', 'Retired', or null
        const validConditions = ['Active', 'Inactive', 'Repair', 'Retired'];
        let conditionValue: string | null = null;
        
        if (equipment.condition && typeof equipment.condition === 'string') {
          const trimmedCondition = equipment.condition.trim();
          if (trimmedCondition !== '' && validConditions.includes(trimmedCondition)) {
            conditionValue = trimmedCondition;
          }
        }
        
        console.log('🔍 Condition value sanitization:', {
          original: equipment.condition,
          sanitized: conditionValue,
          type: typeof equipment.condition
        });

        // Map condition to valid status values or use null
        // Valid status values: 'Available', 'Out of Stock', 'Borrowed', 'Repair'
        let statusValue: string | null = null;
        if (conditionValue === 'Inactive') {
          statusValue = 'Out of Stock';
        } else if (conditionValue === 'Active') {
          statusValue = 'Available';
        } else if (conditionValue === 'Repair') {
          statusValue = 'Repair';
        } else {
          // Default to 'Available' if condition is null/empty, or set to null
          statusValue = 'Available'; // Or null if you prefer
        }

        const equipmentData = {
          id: uuid,
          name: equipment.name,
          brand: effectiveBrand,
          model: effectiveModel,
          quantity: equipment.quantity,
          images: equipment.images || [],  // Ensure images array exists
          serial_number: equipment.serial_number,  // Use correct property name
          qr_code: equipment.qr_code,
          barcode: equipment.barcode,
          date_acquired: equipment.date_acquired,
          product_type: equipment.product_type,
          status: statusValue,  // Use valid status values or null
          condition: conditionValue,  // Use null instead of empty string or invalid values
          damaged: equipment.damaged,
          repair_logs: equipment.repair_logs,
          return_slip: returnSlipUrl,
          inactive_reason: conditionValue === 'Inactive' ? equipment.inactive_reason : null,
          inactive_location: conditionValue === 'Inactive' ? equipment.inactive_location : null,
          // Add Property Details
          property_number: equipment.property_number,
          size: equipment.size || null,
          color: equipment.color || null,
          software_name: equipment.software_name || null,
          subscription_expiry: equipment.subscription_expiry || null
        };

              this.loadingMessage = 'Saving equipment data...';

      // --- Check if updating or adding ---
      if (equipment.id) {
        // Update existing inhouse equipment
        const { data, error } = await this.supabaseService
          .from('inhouse')
          .update(equipmentData)
          .eq('id', equipment.id)
          .select();

        if (error) throw error;
        console.log('✅ In-house equipment updated:', equipmentData);

        // Log update activity
        await this.supabaseService.logActivity(
          'update',
          equipment.id,
          `In-house equipment "${equipment.name}" was updated in inventory.`
        );
      } else {
        // Add new inhouse equipment
        const { data, error } = await this.supabaseService
          .from('inhouse')
          .insert([equipmentData])
          .select();

        if (error) throw error;
        console.log('✅ Equipment saved with property details:', equipmentData);

        // Log add activity
        await this.supabaseService.logActivity(
          'add',
          uuid,
          `In-house equipment "${equipment.name}" was added to inventory.`
        );
      }
    }

      this.dialogRef.close({
        success: true,
        isInhouse: true,
        action: 'add'
      });
      this.showSuccessAnimation('In-house equipment added successfully!');
      this.snackBar.open('Operational equipment added successfully!', 'Close', {
        duration: 3000,
        horizontalPosition: 'right',
        verticalPosition: 'top',
        panelClass: ['success-snackbar']
      });
    } catch (error) {
      console.error('Error submitting equipment:', error);
      this.dialogRef.close({ success: false, error: error });
      alert('Failed to submit equipment. Please try again.');
    } finally {
      this.isLoading = false;
      this.isSubmitting = false;
    }
  }

  showSuccessAnimation(message: string) {
    const animDiv = document.createElement('div');
    animDiv.className = 'success-animation';
    animDiv.textContent = message;
    document.body.appendChild(animDiv);

    setTimeout(() => {
      animDiv.style.transition = 'opacity 0.5s';
      animDiv.style.opacity = '0';
      setTimeout(() => animDiv.remove(), 500);
    }, 1500);
  }

  // ✅ Function to reset form
  private resetForm() {
    this.equipmentDataArray = [{
      serial_no: '',
      name: '',
      model: '',
      brand: '',
      supplier: this.isSupplierLocked ? this.data.supplier : '',
      supplier_cost: 0,
      srp: 0,
      quantity: 0,
      box_quantity: 0,
      location: '',
      description: '',
      variety: '',
      qr_code: '',
      product_images: [],
      repair_logs: [], // Start with empty repair logs
      return_slip: '',
      damaged: false,
      condition: '',
      date_acquired: new Date().toISOString().split('T')[0],
      lifespan_months: 12,
      barcode: '',
      item_type: 'Expendable',
      category: '',
      brochure: null as File | null,
      brochure_url: '',
      ownership_type: 'private'
    }];

    this.isEditMode = false;
  }

  async generateQRCode(equipment: any) {
    const data = `${equipment.serial_no}-${equipment.name}`;
    try {
      const qrCode = await QRCode.toDataURL(data);
      equipment.qr_code = qrCode;
    } catch (error) {
      console.error('Error generating QR code:', error);
    }
  }

  async generateBarcode(equipment: InhouseEquipment): Promise<string> {
    return new Promise((resolve) => {
      if (!equipment.serial_number) {
        console.warn('No serial number provided for barcode generation');
        resolve('');
        return;
      }

      const canvas = document.createElement('canvas');

      try {
        JsBarcode(canvas, equipment.serial_number, {
          format: "CODE128",
          width: 2,
          height: 100,
          displayValue: true,
          fontSize: 20,
          margin: 10,
          background: "#ffffff"
        });

        const barcodeData = canvas.toDataURL('image/png');
        equipment.barcode = barcodeData; // Update the equipment object
        console.log('Generated barcode for serial:', equipment.serial_number);
        resolve(barcodeData);
      } catch (error) {
        console.error('Error generating barcode:', error);
        resolve('');
      }
    });
  }

  async uploadImages(files: FileList, bucketName: "equipment-images" | "profile-pictures" | "equipment-brochures", skipAuthCheck?: boolean): Promise<string[]> {
    const urls: string[] = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      try {
        const url = await this.supabaseService.uploadFile(file, bucketName, skipAuthCheck);
        if (url) {
          urls.push(url);
        }
      } catch (error: any) {
        console.error(`Error uploading image ${file.name}:`, error);

        // Handle authentication errors
        if (error.message && error.message.includes('Authentication required')) {
          this.dialog.open(SessionExpiredDialogComponent, { disableClose: true }).afterClosed().subscribe(() => {
            this.router.navigate(['/login']);
          });
          throw error;
        }

        throw error; // Re-throw other errors
      }
    }
    return urls;
  }


  handleFileInput(event: Event, index: number) {
    console.log('🔍 handleFileInput triggered for index:', index);
    console.log('🔍 Event type:', event.type);
    console.log('🔍 Event target:', event.target);

    const input = event.target as HTMLInputElement;
    console.log('🔍 Input element:', input);
    console.log('🔍 Input files:', input.files);
    console.log('🔍 Input files length:', input.files?.length);

    if (input.files && input.files.length > 0) {
      console.log('✅ Files selected:', input.files.length, 'files');
      console.log('🔍 File details:', Array.from(input.files).map(f => ({ name: f.name, size: f.size, type: f.type })));

      // Set uploading state
      this.uploadingStates.images[index] = true;
      this.cdRef.detectChanges();

      this.uploadImages(input.files, 'equipment-images', true)
        .then((urls) => {
          console.log('🎉 Upload successful, URLs:', urls);
          this.equipmentDataArray[index].product_images = urls;
          this.cdRef.detectChanges();
          console.log('📸 Updated product_images:', this.equipmentDataArray[index].product_images);
        })
        .catch((error: any) => {
          console.error('❌ Error uploading images:', error);

          // Handle authentication errors
          if (error.message && error.message.includes('Authentication required')) {
            this.dialog.open(SessionExpiredDialogComponent, { disableClose: true }).afterClosed().subscribe(() => {
              this.router.navigate(['/login']);
            });
            return;
          }

          alert('Failed to upload images. Please try again.');
        })
        .finally(() => {
          // Clear uploading state
          this.uploadingStates.images[index] = false;
          this.cdRef.detectChanges();
        });
    } else {
      console.log('❌ No files selected in handleFileInput');
    }
  }


  async handleReturnSlip(event: Event, index: number) {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files.length > 0) {
      const file = input.files[0];

      // Set uploading state
      this.uploadingStates.returnSlips[index] = true;
      this.cdRef.detectChanges();

      try {
        const url = await this.supabaseService.uploadFile(file, 'equipment-images', true);
        if (url) {
          this.equipmentDataArray[index].return_slip = url;

          // Track file information
          this.uploadedFiles.returnSlips[index] = {
            name: file.name,
            size: this.formatFileSize(file.size),
            url: url
          };
        } else {
          console.error('❌ Failed to upload return slip.');
        }
      } catch (error: any) {
        console.error('❌ Error uploading return slip:', error);

        // Handle authentication errors
        if (error.message && error.message.includes('Authentication required')) {
          this.dialog.open(SessionExpiredDialogComponent, { disableClose: true }).afterClosed().subscribe(() => {
            this.router.navigate(['/login']);
          });
          return;
        }

        alert('Failed to upload return slip. Please try again.');
      } finally {
        // Clear uploading state
        this.uploadingStates.returnSlips[index] = false;
        this.cdRef.detectChanges();
      }
    }
  }


  addRepairLog(equipment: any) {
    // Only add repair log if equipment is damaged
    if (equipment.damaged) {
      equipment.repair_logs.push({ repair_details: '', repair_status: 'New', repair_date: '' });
    }
  }

  removeRepairLog(equipment: any, index: number) {
    equipment.repair_logs.splice(index, 1);
  }

  // Returns an empty equipment template
private getEmptyEquipmentTemplate() {
  return {
    serial_no: '',
    name: '',
    model: '',
    brand: '',
    supplier: '',
    supplier_cost: 0,
    srp: 0,
    quantity: 0,
    box_quantity: 0,
    location: '',
    description: '',
    variety: '',
    qr_code: '',
    product_images: [] as string[],
    repair_logs: [] as any[],
    return_slip: '',
    damaged: false,
    condition: '',
    date_acquired: '',
    lifespan_months: 12,
    barcode: '',
    item_type: 'Expendable',
    category: '',
    brochure: null as File | null,
    brochure_url: '',
    ownership_type: 'private'
  };
}

addEquipment() {
  // ✅ Get last added equipment to pre-fill values
  const lastEquipment = this.equipmentDataArray[this.equipmentDataArray.length - 1] || {};

  const newEquipment = {
    serial_no: '', // Keep Serial No blank (to ensure uniqueness)
    name: lastEquipment.name || '',
    model: lastEquipment.model || '',
    brand: lastEquipment.brand || '',
    supplier: this.isSupplierLocked ? this.data.supplier : (lastEquipment.supplier || ''),
    supplier_cost: lastEquipment.supplier_cost || 0, // ✅ Pre-fill supplier cost
    srp: lastEquipment.srp || 0, // ✅ Pre-fill SRP
    quantity: 0,
    box_quantity: lastEquipment.box_quantity || 0,
    location: lastEquipment.location || '',
    description: '',
    variety: '',
    qr_code: '',
    product_images: [],
    repair_logs: [], // Start with empty repair logs
    return_slip: '',
    damaged: false,
    condition: '',
    date_acquired: '',
    lifespan_months: 12,
    barcode: '',
    item_type: lastEquipment.item_type || 'Expendable',
    category: '',
    brochure: null as File | null,
    brochure_url: '',
    ownership_type: lastEquipment.ownership_type || 'private'
  };
  this.equipmentDataArray.push(newEquipment);
  this.cdRef.detectChanges();
}

  selectExistingEquipment(event: any, index: number) {
    const selectedEquipmentId = event.target.value;
    if (!selectedEquipmentId) return;

    const selectedEquipment = this.supplierEquipments.find(e => e.id == selectedEquipmentId);
    if (!selectedEquipment) return;

    // Populate the selected equipment's details
    this.equipmentDataArray[index] = {
      serial_no: '', // Keep blank since it's unique
      name: selectedEquipment.name,
      model: selectedEquipment.model,
      brand: selectedEquipment.brand,
      supplier: this.equipmentDataArray[index].supplier, // Keep supplier the same
      supplier_cost: selectedEquipment.supplier_cost,
      srp: selectedEquipment.srp,
      quantity: 0, // Default quantity
      box_quantity: selectedEquipment.box_quantity || 0,
      location: selectedEquipment.location || '',
      description: selectedEquipment.description || '',
      variety: selectedEquipment.variety || '',
      condition: selectedEquipment.condition || '',
      item_type: selectedEquipment.item_type || '',
      qr_code: '',
      product_images: selectedEquipment.product_images ? [...selectedEquipment.product_images] : [],
      repair_logs: [],
      return_slip: '',
      damaged: false,
      date_acquired: '',
      lifespan_months: 12,
      barcode: '',
      category: '',
      brochure: null as File | null,
      brochure_url: '',
      ownership_type: selectedEquipment.ownership_type || 'private'
    };

    // ✅ Hide the dropdown after selection
    this.supplierEquipments = [];
    console.log("✅ Form Pre-filled with Existing Equipment:", this.equipmentDataArray[index]);
  }

  removeEquipment(index: number) {
    this.equipmentDataArray.splice(index, 1);
  }

  handleBrochureUpload(event: any, index: number) {
    const file = event.target.files[0];
    if (file) {
      // Basic validation - check file type
      const validTypes = ['application/pdf', 'application/msword',
                         'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                         'application/vnd.ms-powerpoint',
                         'application/vnd.openxmlformats-officedocument.presentationml.presentation'];

      if (!validTypes.includes(file.type)) {
        alert('Please upload a valid file (PDF, DOC, DOCX, PPT, PPTX)');
        return;
      }

      // Check file size (e.g., 10MB limit)
      if (file.size > 10 * 1024 * 1024) {
        alert('File size should be less than 10MB');
        return;
      }

      // Set uploading state
      this.uploadingStates.brochures[index] = true;
      this.cdRef.detectChanges();

      this.equipmentDataArray[index].brochure = file;

      // Upload the brochure
      this.supabaseService.uploadFile(file, 'equipment-brochures', true)
        .then((url) => {
          console.log('🎉 Brochure uploaded successfully, URL:', url);
          this.equipmentDataArray[index].brochure_url = url;

          // Track file information
          this.uploadedFiles.brochures[index] = {
            name: file.name,
            size: this.formatFileSize(file.size),
            url: url
          };

          this.cdRef.detectChanges();
        })
        .catch((error: any) => {
          console.error('❌ Error uploading brochure:', error);

          // Handle authentication errors
          if (error.message && error.message.includes('Authentication required')) {
            this.dialog.open(SessionExpiredDialogComponent, { disableClose: true }).afterClosed().subscribe(() => {
              this.router.navigate(['/login']);
            });
            return;
          }

          alert('Failed to upload brochure. Please try again.');
        })
        .finally(() => {
          // Clear uploading state
          this.uploadingStates.brochures[index] = false;
          this.cdRef.detectChanges();
        });
    }
  }

  // Add the missing handleBrochureInput method
  handleBrochureInput(event: Event, index: number) {
    const target = event.target as HTMLInputElement;
    if (target.files && target.files.length > 0) {
      const file = target.files[0];
      
      // Basic validation - check file type
      const validTypes = ['application/pdf', 'application/msword',
                         'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                         'application/vnd.ms-powerpoint',
                         'application/vnd.openxmlformats-officedocument.presentationml.presentation'];

      if (!validTypes.includes(file.type)) {
        alert('Please upload a valid file (PDF, DOC, DOCX, PPT, PPTX)');
        return;
      }

      // Check file size (e.g., 10MB limit)
      if (file.size > 10 * 1024 * 1024) {
        alert('File size should be less than 10MB');
        return;
      }

      // Set uploading state
      this.uploadingStates.brochures[index] = true;
      this.cdRef.detectChanges();

      this.equipmentDataArray[index].brochure = file;

      // Upload the brochure
      this.supabaseService.uploadFile(file, 'equipment-brochures', true)
        .then((url) => {
          console.log('🎉 Brochure uploaded successfully, URL:', url);
          this.equipmentDataArray[index].brochure_url = url;

          // Track file information
          this.uploadedFiles.brochures[index] = {
            name: file.name,
            size: this.formatFileSize(file.size),
            url: url
          };

          this.cdRef.detectChanges();
        })
        .catch((error: any) => {
          console.error('❌ Error uploading brochure:', error);

          // Handle authentication errors
          if (error.message && error.message.includes('Authentication required')) {
            this.dialog.open(SessionExpiredDialogComponent, { disableClose: true }).afterClosed().subscribe(() => {
              this.router.navigate(['/login']);
            });
            return;
          }

          alert('Failed to upload brochure. Please try again.');
        })
        .finally(() => {
          // Clear uploading state
          this.uploadingStates.brochures[index] = false;
          this.cdRef.detectChanges();
        });
    }
  }

  // 🔥 Handle Type Change (Show/Hide Lifespan Field)
  handleItemTypeChange(equipment: any) {
    if (equipment.itemType === 'Expendable') {
      equipment.lifespan_months = null; // Reset lifespan if Expendable is selected
    } else {
      equipment.lifespan_months = 12; // Set default lifespan if Semi-Expendable is selected
    }
  }

  // ✅ Schedule Weekly Expiry Notifications
  async scheduleExpiryNotifications(equipment: any) {
    const dateAcquired = new Date(equipment.date_acquired);
    const lifespan_months = equipment.lifespan_months; // ✅ Use correct property name

    // 🔹 Calculate the expiry date
    const expiryDate = new Date(dateAcquired);
    expiryDate.setMonth(expiryDate.getMonth() + lifespan_months);

    // 🔹 Start sending notifications **one month before expiry**
    const notificationStart = new Date(expiryDate);
    notificationStart.setMonth(notificationStart.getMonth() - 1);

    console.log("📢 Scheduling notifications for:", equipment.name);
    console.log("🔵 Expiry Date:", expiryDate.toISOString().split('T')[0]);
    console.log("🔔 Notifications Start On:", notificationStart.toISOString().split('T')[0]);

    let notificationDate = new Date(notificationStart);

    while (notificationDate <= expiryDate) {
      // ✅ Convert to Philippines Time (UTC+8)
      notificationDate.setHours(notificationDate.getHours() + 8);

      // ✅ Check if notification is already scheduled for this week
      const alreadyExists = await this.supabaseService.checkScheduledNotification(equipment.name, notificationDate);

      if (!alreadyExists) {
        // ✅ Schedule only ONE notification per week
        await this.supabaseService.scheduleNotification({
          message: `⚠ Equipment "${equipment.name}" will expire on ${expiryDate.toDateString()}.`,
          status: 'pending',
          scheduled_for: notificationDate.toISOString(),
        });

        console.log("✅ Notification scheduled for future date:", notificationDate.toISOString().split('T')[0]);

        // 🔹 Stop inserting all at once, schedule **one at a time**
        break;
      } else {
        console.log("⏳ Notification already scheduled. Skipping...");
      }

      // 🔹 Move to the **next week** instead of inserting all at once
      notificationDate.setDate(notificationDate.getDate() + 7);
    }
  }

  // Add to your component class
addInhouseRepairLog(equipment: any) {
  // Only add repair log if equipment is damaged
  if (equipment.damaged) {
    if (!equipment.repair_logs) {
      equipment.repair_logs = [];
    }
    equipment.repair_logs.push({
      repair_details: '',
      repair_status: 'New',
      repair_date: this.today
    });
  }
}

removeInhouseRepairLog(equipment: any, index: number) {
  equipment.repair_logs.splice(index, 1);
}

async handleInhouseReturnSlip(event: Event, index: number) {
  const input = event.target as HTMLInputElement;
  if (input.files && input.files.length > 0) {
    const file = input.files[0];

    // Set uploading state
    this.uploadingStates.inhouseReturnSlips[index] = true;
    this.cdRef.detectChanges();

    try {
      const url = await this.supabaseService.uploadFile(file, 'equipment-images', true);
      if (url) {
        this.inhouseEquipmentArray[index].return_slip = url;

        // Track file information
        this.uploadedFiles.inhouseReturnSlips[index] = {
          name: file.name,
          size: this.formatFileSize(file.size),
          url: url
        };
      } else {
        console.error('❌ Failed to upload return slip.');
      }
    } catch (error: any) {
      console.error('❌ Error uploading inhouse return slip:', error);

      // Handle authentication errors
      if (error.message && error.message.includes('Authentication required')) {
        this.dialog.open(SessionExpiredDialogComponent, { disableClose: true }).afterClosed().subscribe(() => {
          this.router.navigate(['/login']);
        });
        return;
      }

      alert('Failed to upload return slip. Please try again.');
    } finally {
      // Clear uploading state
      this.uploadingStates.inhouseReturnSlips[index] = false;
      this.cdRef.detectChanges();
    }
  }
}

// Add this method to generate text for embedding
private generateEmbeddingText(equipment: any): string {
  // Generate comprehensive embedding text
  const generateContext = (equipment: any) => {
    const category = equipment.category?.toLowerCase() || '';
    const brand = equipment.brand?.toLowerCase() || '';
    const model = equipment.model?.toLowerCase() || '';
    const description = equipment.description?.toLowerCase() || '';

    // Get category-specific content
    const categoryDesc = this.categoryDescriptions[equipment.category] || '';
    const features = this.featuresByCategory[equipment.category] || [];
    const searchTerms = this.categorySearchTerms[equipment.category] || [];

    // Technical specifications extraction
    const specs = this.extractTechnicalSpecs(equipment);

    // Common industry terms
    const commonTerms = [
      'computer hardware',
      'pc components',
      'tech equipment',
      'computing device',
      equipment.category?.toLowerCase()
    ].join(' ');

    // Combine all relevant information
    const context = `
      ${brand} ${model} ${category}
      ${description}
      ${categoryDesc}
      ${features.join(' ')}
      ${searchTerms.join(' ')}
      ${specs}
      ${commonTerms}
      ${equipment.condition || ''}
      ${equipment.variety || ''}
    `;

    return context;
  };

  // Clean and normalize the text
  const embeddingText = generateContext(equipment)
    .toLowerCase()
    .replace(/[^\w\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return embeddingText;
}

private extractTechnicalSpecs(equipment: any): string {
  const specs: string[] = [];

  // Extract numbers and units
  const numberPattern = /\d+(\.\d+)?\s*(gb|tb|mhz|ghz|mm|rpm|w|v)/gi;
  const matches = equipment.description?.match(numberPattern) || [];

  if (matches.length) {
    specs.push(...matches);
  }

  // Add common category-specific measurements
  if (equipment.category) {
    const categorySpecs: CategorySpecs = {
      'CPU': ['cores', 'threads', 'cache', 'socket'],
      'Memory': ['dimm', 'timing', 'latency', 'dual channel'],
      'Storage': ['capacity', 'read speed', 'write speed', 'cache'],
      'Video Card': ['vram', 'cuda cores', 'memory clock', 'core clock'],
      'Monitor': ['refresh rate', 'resolution', 'panel type', 'response time'],
      'Power Supply': ['wattage', 'efficiency', '80 plus', 'modular'],
      'CPU Cooler': ['fan size', 'noise level', 'heat pipes', 'tdp'],
      'Motherboard': ['socket type', 'form factor', 'chipset', 'memory slots'],
      'Case': ['form factor', 'dimensions', 'fan mounts', 'clearance'],
      'Operating System': ['version', 'architecture', 'edition', 'license'],
      'Peripherals - Mice': ['dpi', 'buttons', 'sensor type', 'polling rate'],
      'Peripherals - Keyboards': ['switch type', 'layout', 'key rollover', 'backlight'],
      'Peripherals - Headphones': ['driver size', 'impedance', 'frequency response', 'connectivity'],
      'Peripherals - Speakers': ['power output', 'frequency range', 'channels', 'connectivity'],
      'Peripherals - Webcams': ['resolution', 'frame rate', 'focus type', 'mic type'],
      'Expansion Cards / Networking - Sound Cards': ['channels', 'bit depth', 'sample rate', 'interface'],
      'Expansion Cards / Networking - Wired Network Adapters': ['speed', 'ports', 'interface', 'standards'],
      'Expansion Cards / Networking - Wireless Network Adapters': ['wifi standard', 'frequency bands', 'antenna', 'bluetooth'],
      'Accessories / Other': ['compatibility', 'connection type', 'power requirements', 'features']
    };

    const categorySpecList = categorySpecs[equipment.category] || [];
    specs.push(...categorySpecList);
  }

  return specs.join(' ');
}


// Add method to generate and store embedding
private async generateAndStoreEmbedding(equipmentId: string, equipment: any) {
  try {
    console.log('Generating embedding for:', equipment);

    if (!this.model) {
      await this.loadModel();
    }

    const textToEmbed = this.generateEmbeddingText(equipment);
    console.log('Text to embed:', textToEmbed);

    const embedding = await this.model.embed([textToEmbed]);
    const embeddingArray = await embedding.array();

    console.log('Generated embedding vector');

    const { error } = await this.supabaseService
      .from('equipment_embeddings')
      .insert({
        id: equipmentId,
        embedding: embeddingArray[0],
        metadata: {
          name: equipment.name,
          model: equipment.model,
          brand: equipment.brand,
          category: equipment.category
        }
      });

    if (error) throw error;
    console.log('Embedding stored successfully');

  } catch (error) {
    console.error('Error generating/storing embedding:', error);
    throw error;
  }
}

// Add method to load TensorFlow model
private async loadModel() {
  if (this.model || this.isModelLoading) return;

  this.isModelLoading = true;
  try {
    await tf.ready();
    this.model = await use.load();
    console.log('✅ TensorFlow model loaded');
  } catch (error) {
    console.error('❌ Failed to load TensorFlow model:', error);
  } finally {
    this.isModelLoading = false;
  }
}

async generateDescription(index: number): Promise<void> {
  const equipment = this.equipmentDataArray[index];

  // Get effective values (custom values if "Others" is selected)
  const effectiveBrand = this.getEffectiveBrand(equipment, index, false);
  const effectiveModel = this.getEffectiveModel(equipment, index, false);
  const effectiveCategory = this.getEffectiveCategory(equipment, index, false);

  if (!effectiveBrand || !effectiveModel || !effectiveCategory) {
    return;
  }

  const baseDescription = this.categoryDescriptions[effectiveCategory] || 'high-quality device';
  const features = this.featuresByCategory[effectiveCategory] || [];

  // Select 3 random features
  const selectedFeatures = features
    .sort(() => 0.5 - Math.random())
    .slice(0, 3);

  const description = `The ${effectiveBrand} ${effectiveModel} is a ${baseDescription}. ` +
    `This ${effectiveCategory.toLowerCase()} features ${selectedFeatures.join(', ')}. ` +
    `Manufactured by ${effectiveBrand}, this ${effectiveCategory.toLowerCase()} ` +
    `offers reliable performance and quality construction for professional use.`;

  // Update the description
  equipment.description = description;

  // Force change detection
  this.cdRef.detectChanges();
}

async generateInhouseBarcode(equipment: InhouseEquipment) {
  if (!equipment.serial_number) {
    console.warn('No serial number provided');
    return;
  }

  try {
    const canvas = document.createElement('canvas');
    canvas.id = 'barcode-' + Date.now(); // Add unique ID

    // Use simpler configuration
    JsBarcode(canvas, equipment.serial_number);

    // Store the generated barcode
    equipment.barcode = canvas.toDataURL('image/png');

    console.log('✅ Barcode generated successfully for:', equipment.serial_number);
    this.cdRef.detectChanges();

  } catch (error) {
    console.error('❌ Error generating barcode:', error);
  }
}

async generatePropertyNumber(equipment: InhouseEquipment) {
  try {
    const year = new Date().getFullYear();
    const month = (new Date().getMonth() + 1).toString().padStart(2, '0');
    let sequence = 1;
    if (this.lastGeneratedPropertyNumber) {
      // Increment locally
      const lastSeq = parseInt(this.lastGeneratedPropertyNumber.split('-')[2]);
      sequence = lastSeq + 1;
    } else {
      // Get the last property number from database
      const { data: lastEquipment, error } = await this.supabaseService
        .from('inhouse')
        .select('property_number')
        .order('property_number', { ascending: false })
        .limit(1);
      if (error) throw error;
      if (lastEquipment && lastEquipment[0]?.property_number) {
        const lastSeq = parseInt(lastEquipment[0].property_number.split('-')[2]);
        sequence = lastSeq + 1;
      }
    }
    // Format: YYYY-MM-SEQUENCE
    const propNum = `${year}-${month}-${sequence.toString().padStart(3, '0')}`;
    equipment.property_number = propNum;
    this.lastGeneratedPropertyNumber = propNum;
    this.cdRef.detectChanges();
  } catch (error) {
    console.error('❌ Error generating property number:', error);
  }
}

// --- Date and File Input Helpers (for better UX, like borrow-request-form) ---
onDateInputClick(event: Event) {
  const target = event.target as HTMLInputElement;
  if (target.type === 'date') {
    target.showPicker?.();
    target.style.zIndex = '99999';
  }
}

onDateInputFocus(event: Event) {
  const target = event.target as HTMLInputElement;
  if (target.type === 'date') {
    target.style.zIndex = '99999';
  }
}

  // Add method to handle radio button changes
  onDamagedRadioChange(equipment: any, value: boolean) {
    equipment.damaged = value;
    if (value) {
      if (!equipment.repair_logs || equipment.repair_logs.length === 0) {
        equipment.repair_logs = [{
          repair_details: '',
          repair_status: 'New',
          repair_date: ''
        }];
      }
    } else {
      equipment.repair_logs = [];
    }
    this.cdRef.detectChanges();
  }

// Helper to generate unique dropzone IDs
getDropzoneId(type: string, index: number) {
  return `${type}-${index}`;
}

// Update drag event handlers to use id
onDragOver(event: DragEvent, id: string) {
  event.preventDefault();
  event.stopPropagation();
  this.dragOverId = id;
}

onDragLeave(event: DragEvent, id: string) {
  event.preventDefault();
  event.stopPropagation();
  if (this.dragOverId === id) {
    this.dragOverId = null;
  }
}

onFileDrop(event: DragEvent, id: string, index: number) {
  console.log('🔍 onFileDrop called for id:', id, 'index:', index);
  console.log('🔍 Event type:', event.type);
  console.log('🔍 Event dataTransfer:', event.dataTransfer);

  event.preventDefault();
  event.stopPropagation();
  this.dragOverId = null;

  const files = event.dataTransfer?.files;
  console.log('🔍 Files from dataTransfer:', files);
  console.log('🔍 Files length:', files?.length);

  if (files && files.length > 0) {
    console.log('✅ Files dropped:', files.length, 'files');
    console.log('🔍 Dropped file details:', Array.from(files).map(f => ({ name: f.name, size: f.size, type: f.type })));

    // Set uploading state
    this.uploadingStates.images[index] = true;
    this.cdRef.detectChanges();

    this.uploadImages(files, 'equipment-images', true)
      .then((urls) => {
        console.log('🎉 Drop upload successful, URLs:', urls);
        this.equipmentDataArray[index].product_images = urls;
        this.cdRef.detectChanges();
        console.log('📸 Updated product_images from drop:', this.equipmentDataArray[index].product_images);
      })
      .catch((error: any) => {
        console.error('❌ Error uploading dropped images:', error);

        // Handle authentication errors
        if (error.message && error.message.includes('Authentication required')) {
          this.dialog.open(SessionExpiredDialogComponent, { disableClose: true }).afterClosed().subscribe(() => {
            this.router.navigate(['/login']);
          });
          return;
        }

        alert('Failed to upload images. Please try again.');
      })
      .finally(() => {
        // Clear uploading state
        this.uploadingStates.images[index] = false;
        this.cdRef.detectChanges();
      });
  } else {
    console.log('❌ No files found in dataTransfer');
  }
}

onInhouseFileDrop(event: DragEvent, id: string, index: number) {
  console.log('🔍 onInhouseFileDrop called for id:', id, 'index:', index);
  console.log('🔍 Event type:', event.type);
  console.log('🔍 Event dataTransfer:', event.dataTransfer);

  event.preventDefault();
  event.stopPropagation();
  this.dragOverId = null;

  const files = event.dataTransfer?.files;
  console.log('🔍 Inhouse files from dataTransfer:', files);
  console.log('🔍 Inhouse files length:', files?.length);

  if (files && files.length > 0) {
    console.log('✅ Inhouse files dropped:', files.length, 'files');
    console.log('🔍 Inhouse dropped file details:', Array.from(files).map(f => ({ name: f.name, size: f.size, type: f.type })));

    // Set uploading state
    this.uploadingStates.inhouseImages[index] = true;
    this.cdRef.detectChanges();

    this.uploadImages(files, 'equipment-images', true)
      .then((urls) => {
        console.log('🎉 Inhouse drop upload successful, URLs:', urls);
        this.inhouseEquipmentArray[index].images = urls;
        this.cdRef.detectChanges();
        console.log('📸 Updated inhouse images from drop:', this.inhouseEquipmentArray[index].images);
      })
      .catch((error: any) => {
        console.error('❌ Error uploading dropped inhouse images:', error);

        // Handle authentication errors
        if (error.message && error.message.includes('Authentication required')) {
          this.dialog.open(SessionExpiredDialogComponent, { disableClose: true }).afterClosed().subscribe(() => {
            this.router.navigate(['/login']);
          });
          return;
        }

        alert('Failed to upload images. Please try again.');
      })
      .finally(() => {
        // Clear uploading state
        this.uploadingStates.inhouseImages[index] = false;
        this.cdRef.detectChanges();
      });
  } else {
    console.log('❌ No inhouse files found in dataTransfer');
  }
}

triggerFileInput(index: number) {
  console.log('🔍 triggerFileInput called with index:', index);
  console.log('🔍 fileInputs QueryList length:', this.fileInputs?.length);
  console.log('🔍 fileInputs QueryList:', this.fileInputs);

  try {
    const fileInput = this.fileInputs.toArray()[index]?.nativeElement;
    console.log('🔍 fileInput found:', fileInput);
    console.log('🔍 fileInput element:', fileInput);

    if (fileInput) {
      console.log('🔍 About to trigger click on fileInput');
      // Create and dispatch a click event directly
      const clickEvent = new MouseEvent('click', {
        bubbles: true,
        cancelable: true,
        view: window
      });
      console.log('🔍 Created click event:', clickEvent);

      const result = fileInput.dispatchEvent(clickEvent);
      console.log('🔍 Click event dispatched, result:', result);
      console.log('🔍 File input files after click:', fileInput.files);
    } else {
      console.error('❌ File input not found for index', index);
      console.log('🔍 Available fileInputs:', this.fileInputs.toArray());

      // Fallback: try direct DOM access
      const fallbackInput = document.getElementById(`hiddenFileInput${index}`) as HTMLInputElement;
      console.log('🔍 Fallback input found:', fallbackInput);
      if (fallbackInput) {
        console.log('🔍 Triggering fallback input click');
        fallbackInput.click();
      }
    }
  } catch (err) {
    console.error('❌ Error in triggerFileInput:', err);
    console.error('❌ Error stack:', err instanceof Error ? err.stack : 'No stack trace');
  }
}

triggerInhouseFileInput(index: number) {
  console.log('🔍 triggerInhouseFileInput called with index:', index);
  console.log('🔍 inhouseFileInputs QueryList length:', this.inhouseFileInputs?.length);

  try {
    const fileInput = this.inhouseFileInputs.toArray()[index]?.nativeElement;
    console.log('🔍 inhouse fileInput found:', fileInput);

    if (fileInput) {
      console.log('🔍 About to trigger click on inhouse fileInput');
      const clickEvent = new MouseEvent('click', {
        bubbles: true,
        cancelable: true,
        view: window
      });
      console.log('🔍 Created inhouse click event:', clickEvent);

      const result = fileInput.dispatchEvent(clickEvent);
      console.log('🔍 Inhouse click event dispatched, result:', result);
    } else {
      console.error('❌ Inhouse file input not found for index', index);
      console.log('🔍 Available inhouseFileInputs:', this.inhouseFileInputs.toArray());
    }
  } catch (err) {
    console.error('❌ Error in triggerInhouseFileInput:', err);
    console.error('❌ Error stack:', err instanceof Error ? err.stack : 'No stack trace');
  }
}

// Brochure upload methods
onBrochureDrop(event: DragEvent, id: string, index: number) {
  event.preventDefault();
  event.stopPropagation();
  this.dragOverId = null;
  console.log('📄 onBrochureDrop called for index:', index);
  const files = event.dataTransfer?.files;
  console.log('📁 Brochure files from dataTransfer:', files);

  if (files && files.length > 0) {
    const file = files[0]; // Only take the first file for brochure
    console.log('✅ Brochure dropped:', file.name, 'Size:', file.size, 'Type:', file.type);

    // Validate file type
    const validTypes = ['application/pdf', 'application/msword',
                       'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                       'application/vnd.ms-powerpoint',
                       'application/vnd.openxmlformats-officedocument.presentationml.presentation'];

    if (!validTypes.includes(file.type)) {
      alert('Please upload a valid brochure file (PDF, DOC, DOCX, PPT, PPTX)');
      return;
    }

    // Check file size (10MB limit)
    if (file.size > 10 * 1024 * 1024) {
      alert('Brochure file size should be less than 10MB');
      return;
    }

    // Set uploading state
    this.uploadingStates.brochures[index] = true;
    this.cdRef.detectChanges();

    // Upload the brochure
    this.supabaseService.uploadFile(file, 'equipment-brochures', true)
      .then((url) => {
        console.log('🎉 Brochure uploaded successfully, URL:', url);
        this.equipmentDataArray[index].brochure_url = url;

        // Track file information
        this.uploadedFiles.brochures[index] = {
          name: file.name,
          size: this.formatFileSize(file.size),
          url: url
        };

        this.cdRef.detectChanges();
      })
      .catch((error: any) => {
        console.error('❌ Error uploading brochure:', error);

        // Handle authentication errors
        if (error.message && error.message.includes('Authentication required')) {
          this.dialog.open(SessionExpiredDialogComponent, { disableClose: true }).afterClosed().subscribe(() => {
            this.router.navigate(['/login']);
          });
          return;
        }

        alert('Failed to upload brochure. Please try again.');
      })
      .finally(() => {
        // Clear uploading state
        this.uploadingStates.brochures[index] = false;
        this.cdRef.detectChanges();
      });
  } else {
    console.log('❌ No brochure file found in dataTransfer');
  }
}

triggerBrochureInput(index: number) {
  setTimeout(() => {
    // Try ViewChild approach first
    const brochureInput = this.brochureInputs.toArray()[index]?.nativeElement;
    if (brochureInput) {
      brochureInput.click();
      return;
    }
    // Fallback to direct DOM access
    const fallbackInput = document.getElementById(`hiddenBrochureInput${index}`) as HTMLInputElement;
    if (fallbackInput) {
      fallbackInput.click();
      return;
    }
    // If input is not present, create a temporary one
    const tempInput = document.createElement('input');
    tempInput.type = 'file';
    tempInput.accept = '.pdf,.doc,.docx,.ppt,.pptx';
    tempInput.style.display = 'none';
    tempInput.addEventListener('change', (event: any) => {
      this.handleBrochureUpload(event, index);
      document.body.removeChild(tempInput);
    });
    document.body.appendChild(tempInput);
    tempInput.click();
  }, 0);
}

// Return slip upload methods
onReturnSlipDrop(event: DragEvent, id: string, index: number) {
  event.preventDefault();
  event.stopPropagation();
  this.dragOverId = null;
  console.log('📋 onReturnSlipDrop called for index:', index);
  const files = event.dataTransfer?.files;
  console.log('📁 Return slip files from dataTransfer:', files);

  if (files && files.length > 0) {
    const file = files[0]; // Only take the first file for return slip
    console.log('✅ Return slip dropped:', file.name, 'Size:', file.size, 'Type:', file.type);

    // Validate file type
    const validTypes = ['application/pdf', 'application/msword',
                       'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                       'image/jpeg', 'image/jpg', 'image/png'];

    if (!validTypes.includes(file.type)) {
      alert('Please upload a valid return slip file (PDF, DOC, DOCX, JPG, PNG)');
      return;
    }

    // Check file size (10MB limit)
    if (file.size > 10 * 1024 * 1024) {
      alert('Return slip file size should be less than 10MB');
      return;
    }

    // Set uploading state
    this.uploadingStates.returnSlips[index] = true;
    this.cdRef.detectChanges();

    // Upload the return slip
    this.supabaseService.uploadFile(file, 'equipment-images', true)
      .then((url) => {
        console.log('🎉 Return slip uploaded successfully, URL:', url);
        this.equipmentDataArray[index].return_slip = url;

        // Track file information
        this.uploadedFiles.returnSlips[index] = {
          name: file.name,
          size: this.formatFileSize(file.size),
          url: url
        };

        this.cdRef.detectChanges();
        console.log('📋 Updated return_slip:', this.equipmentDataArray[index].return_slip);
      })
      .catch((error: any) => {
        console.error('❌ Error uploading return slip:', error);

        // Handle authentication errors
        if (error.message && error.message.includes('Authentication required')) {
          this.dialog.open(SessionExpiredDialogComponent, { disableClose: true }).afterClosed().subscribe(() => {
            this.router.navigate(['/login']);
          });
          return;
        }

        alert('Failed to upload return slip. Please try again.');
      })
      .finally(() => {
        // Clear uploading state
        this.uploadingStates.returnSlips[index] = false;
        this.cdRef.detectChanges();
      });
  } else {
    console.log('❌ No return slip file found in dataTransfer');
  }
}

onInhouseReturnSlipDrop(event: DragEvent, id: string, index: number) {
  event.preventDefault();
  event.stopPropagation();
  this.dragOverId = null;
  console.log('📋 onInhouseReturnSlipDrop called for index:', index);
  const files = event.dataTransfer?.files;
  console.log('📁 Inhouse return slip files from dataTransfer:', files);

  if (files && files.length > 0) {
    const file = files[0]; // Only take the first file for return slip
    console.log('✅ Inhouse return slip dropped:', file.name, 'Size:', file.size, 'Type:', file.type);

    // Validate file type
    const validTypes = ['application/pdf', 'application/msword',
                       'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                       'image/jpeg', 'image/jpg', 'image/png'];

    if (!validTypes.includes(file.type)) {
      alert('Please upload a valid return slip file (PDF, DOC, DOCX, JPG, PNG)');
      return;
    }

    // Check file size (10MB limit)
    if (file.size > 10 * 1024 * 1024) {
      alert('Return slip file size should be less than 10MB');
      return;
    }

    // Set uploading state
    this.uploadingStates.inhouseReturnSlips[index] = true;
    this.cdRef.detectChanges();

    // Upload the return slip
    this.supabaseService.uploadFile(file, 'equipment-images', true)
      .then((url) => {
        console.log('🎉 Inhouse return slip uploaded successfully, URL:', url);
        this.inhouseEquipmentArray[index].return_slip = url;

        // Track file information
        this.uploadedFiles.inhouseReturnSlips[index] = {
          name: file.name,
          size: this.formatFileSize(file.size),
          url: url
        };

        this.cdRef.detectChanges();
        console.log('📋 Updated inhouse return_slip:', this.inhouseEquipmentArray[index].return_slip);
      })
      .catch((error: any) => {
        console.error('❌ Error uploading inhouse return slip:', error);

        // Handle authentication errors
        if (error.message && error.message.includes('Authentication required')) {
          this.dialog.open(SessionExpiredDialogComponent, { disableClose: true }).afterClosed().subscribe(() => {
            this.router.navigate(['/login']);
          });
          return;
        }

        alert('Failed to upload return slip. Please try again.');
      })
      .finally(() => {
        // Clear uploading state
        this.uploadingStates.inhouseReturnSlips[index] = false;
        this.cdRef.detectChanges();
      });
  } else {
    console.log('❌ No inhouse return slip file found in dataTransfer');
  }
}

triggerReturnSlipInput(index: number) {
  const returnSlipInput = this.returnSlipInputs.toArray()[index];
  if (returnSlipInput) {
    returnSlipInput.nativeElement.click();
  } else {
    console.error('Return slip input not found for index', index);
  }
}

triggerInhouseReturnSlipInput(index: number) {
  const inhouseReturnSlipInput = this.inhouseReturnSlipInputs.toArray()[index];
  if (inhouseReturnSlipInput) {
    inhouseReturnSlipInput.nativeElement.click();
  } else {
    console.error('Inhouse return slip input not found for index', index);
  }
}

// Add method to remove uploaded files
removeBrochure(index: number) {
  delete this.uploadedFiles.brochures[index];
  this.equipmentDataArray[index].brochure_url = '';
  this.equipmentDataArray[index].brochure = null;
  this.cdRef.detectChanges();
}

removeReturnSlip(index: number) {
  delete this.uploadedFiles.returnSlips[index];
  this.equipmentDataArray[index].return_slip = '';
  this.cdRef.detectChanges();
}

removeInhouseReturnSlip(index: number) {
  delete this.uploadedFiles.inhouseReturnSlips[index];
  this.inhouseEquipmentArray[index].return_slip = '';
  this.cdRef.detectChanges();
}

// Helper method to format file size
formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

// Remove image from product_images
removeImage(equipmentIndex: number, imageIndex: number) {
  this.equipmentDataArray[equipmentIndex].product_images.splice(imageIndex, 1);
  this.cdRef.detectChanges();
}

// Remove image from inhouseEquipmentArray
removeInhouseImage(equipmentIndex: number, imageIndex: number) {
  this.inhouseEquipmentArray[equipmentIndex].images.splice(imageIndex, 1);
  this.cdRef.detectChanges();
}

// Add this method to the component class
sanitizeSerialNumberInput(event: any, equipment: any) {
  const input = event.target as HTMLInputElement;
  let sanitized = input.value.replace(/[^0-9]/g, '');
  input.value = sanitized;
  equipment.serial_number = sanitized;
}

  // Test method to debug upload issues
  async testUploadAccess() {
    try {
      console.log('🧪 Testing upload access from component...');
      const result = await this.supabaseService.testUploadAccess();
      console.log('📊 Test result:', result);

      if (!result.authenticated) {
        alert('❌ User is not authenticated. Please log in again.');
        this.dialogRef.close();
        this.router.navigate(['/login']);
        return;
      }

      if (result.buckets.length === 0) {
        alert('❌ No storage buckets found. Please check your Supabase configuration.');
        return;
      }

      if (!result.buckets.includes('equipment-images')) {
        alert('❌ equipment-images bucket not found. Available buckets: ' + result.buckets.join(', '));
        return;
      }

      alert('✅ Upload access test passed! User is authenticated and buckets are accessible.');

      // Optional: Test file input trigger after successful check
      this.testFileInputTrigger(0);
    } catch (error: unknown) {  // Explicitly type error as unknown
      console.error('❌ Test failed:', error);

      // Type-safe error handling
      if (error instanceof Error) {
        alert('❌ Upload test failed: ' + error.message);
        // Close modal on error too
        this.dialogRef.close();
        // Only navigate if it's an auth error
        if (error.message.includes('authentication')) {
          this.router.navigate(['/login']);
        }
      } else {
        alert('❌ An unknown error occurred during upload test');
        this.dialogRef.close();
      }
    }
}

testFileInputTrigger(index: number) {
  console.log('🧪 testFileInputTrigger called for index:', index);
  try {
    const input = document.getElementById(`hiddenFileInput${index}`) as HTMLInputElement;
    console.log('🧪 Direct DOM input found:', input);
    console.log('🧪 Input element details:', {
      id: input?.id,
      type: input?.type,
      accept: input?.accept,
      multiple: input?.multiple,
      style: input?.style?.display
    });

    if (input) {
      console.log('🧪 About to trigger direct DOM input click');
      // Create and dispatch a synthetic click event
      const clickEvent = new MouseEvent('click', {
        bubbles: true,
        cancelable: true,
        view: window
      });
      console.log('🧪 Created synthetic click event:', clickEvent);

      const result = input.dispatchEvent(clickEvent);
      console.log('🧪 Direct DOM click event dispatched, result:', result);
      console.log('🧪 Input files after click:', input.files);
    } else {
      console.error('🧪 Direct DOM input not found');
      // Fallback to ViewChild approach
      console.log('🧪 Trying ViewChild approach...');
      const fileInput = this.fileInputs.toArray()[index]?.nativeElement;
      console.log('🧪 ViewChild fileInput found:', fileInput);
      if (fileInput) {
        console.log('🧪 Triggering ViewChild input click');
        fileInput.click();
      } else {
        console.error('🧪 Both direct DOM and ViewChild approaches failed');
      }
    }
  } catch (err) {
    console.error('🧪 Error in testFileInputTrigger:', err);
    console.error('🧪 Error stack:', err instanceof Error ? err.stack : 'No stack trace');
  }
}

// Add this new method to handle For Sale equipment submission
async submitForSaleEquipment() {
  try {
    this.isLoading = true;
    this.loadingMessage = 'Processing for-sale equipment submission...';
    this.isSubmitting = true;

    for (let i = 0; i < this.equipmentDataArray.length; i++) {
      const equipment = this.equipmentDataArray[i];
      const effectiveModel = this.getEffectiveModel(equipment, i, false);
      const effectiveBrand = this.getEffectiveBrand(equipment, i, false);
      
      if (!equipment.name || !effectiveModel || !effectiveBrand) {
        alert('Please provide Name, Model, and Brand for all products.');
        return;
      }

      // Upload images if any
      let productImages = equipment.product_images || [];
      if (equipment.product_images && equipment.product_images.length > 0 && typeof equipment.product_images[0] !== 'string') {
        // If images are File objects, upload them
        productImages = [];
        for (const file of equipment.product_images) {
          if (isFile(file)) {
            const url = await this.supabaseService.uploadFile(file, 'equipment-images', true);
            if (url) productImages.push(url);
          } else if (typeof file === 'string') {
            productImages.push(file);
          }
        }
      }

      // Handle brochure upload if exists
      let brochureUrl = '';
      if (equipment.brochure instanceof File) {
        brochureUrl = await this.supabaseService.uploadFile(equipment.brochure, 'equipment-brochures', true);
      } else if (typeof equipment.brochure_url === 'string') {
        brochureUrl = equipment.brochure_url;
      }

      // Save custom inputs to dropdowns for future use
      if (equipment.model === 'Others' && this.customModelInputs[i]) {
        this.saveCustomModelToDropdown(equipment.category, this.customModelInputs[i]);
      }
      if (equipment.brand === 'Others' && this.customBrandInputs[i]) {
        this.saveCustomBrandToDropdown(equipment.category, this.customBrandInputs[i]);
      }

      // Prepare equipment data for insertion
      const equipmentData = {
        name: equipment.name,
        model: effectiveModel,
        brand: effectiveBrand,
        supplier: equipment.supplier,
        supplier_cost: equipment.supplier_cost,
        srp: equipment.srp,
        quantity: equipment.quantity,
        location: equipment.location,
        description: equipment.description,
        variety: equipment.variety,
        qr_code: equipment.qr_code,
        product_images: productImages,
        repair_logs: equipment.repair_logs,
        return_slip: equipment.return_slip,
        damaged: equipment.damaged,
        condition: (equipment.condition && equipment.condition.trim() !== '') ? equipment.condition : null,
        date_acquired: equipment.date_acquired || new Date().toISOString().split('T')[0],
        lifespan_months: equipment.lifespan_months,
        barcode: equipment.barcode,
        item_type: equipment.item_type,
        category: equipment.category,
        brochure_url: brochureUrl,
        ownership_type: equipment.ownership_type
      };

      this.loadingMessage = 'Saving product data...';
      const { data, error } = await this.supabaseService
        .from('equipments')
        .insert([equipmentData])
        .select();

      if (error) throw error;
      console.log('✅ For Sale equipment saved:', equipmentData);
    }

    this.dialogRef.close({
      success: true,
      isForSale: true,
      action: 'add'
    });
    this.showSuccessAnimation('For Sale equipment added successfully!');
    this.snackBar.open('For Sale equipment added successfully!', 'Close', {
      duration: 3000,
      horizontalPosition: 'right',
      verticalPosition: 'top',
      panelClass: ['success-snackbar']
    });
  } catch (error) {
    console.error('Error submitting for-sale equipment:', error);
    this.dialogRef.close({ success: false, error: error });
    alert('Failed to submit for-sale equipment. Please try again.');
  } finally {
    this.isLoading = false;
    this.isSubmitting = false;
  }
}

// Helper to get the effective category for display/storage
getEffectiveCategory(equipment: any, index: number, isInhouse: boolean = false): string {
  if (isInhouse) {
    return equipment.product_type === 'others' ? (this.customInhouseCategoryInputs[index] || '') : equipment.product_type;
  } else {
    return equipment.category === 'Others' ? (this.customCategoryInputs[index] || '') : equipment.category;
  }
}

// Get available models for a specific category
getCategoryModels(category: string): string[] {
  return this.categoryModels[category] || [];
}

  // Check if a category has specific model options
  hasCategoryModels(category: string): boolean {
    return this.categoryModels[category] && this.categoryModels[category].length > 0;
  }

  // Handle category change to reset model and brand when switching categories
  onCategoryChange(equipment: any, index: number) {
    // Reset model and brand when category changes
    equipment.model = '';
    equipment.brand = '';
    this.customModelInputs[index] = '';
    this.customInhouseModelInputs[index] = '';
    this.customBrandInputs[index] = '';
    this.customInhouseBrandInputs[index] = '';
    this.cdRef.detectChanges();
  }

  // Get the effective model (either from dropdown or custom input)
  getEffectiveModel(equipment: any, index: number, isInhouse: boolean = false): string {
    if (isInhouse) {
      return equipment.model === 'Others' ? this.customInhouseModelInputs[index] : equipment.model;
    } else {
      return equipment.model === 'Others' ? this.customModelInputs[index] : equipment.model;
    }
  }

  // Helper methods for brands
  getCategoryBrands(category: string): string[] {
    return this.categoryBrands[category] || [];
  }

  hasCategoryBrands(category: string): boolean {
    return this.categoryBrands[category] && this.categoryBrands[category].length > 0;
  }

  // Get the effective brand (either from dropdown or custom input)
  getEffectiveBrand(equipment: any, index: number, isInhouse: boolean = false): string {
    if (isInhouse) {
      return equipment.brand === 'Others' ? this.customInhouseBrandInputs[index] : equipment.brand;
    } else {
      return equipment.brand === 'Others' ? this.customBrandInputs[index] : equipment.brand;
    }
  }

  // Add custom model to dropdown for current session (without saving to localStorage)
  addCustomModelToDropdown(category: string, customModel: string) {
    if (!this.categoryModels[category]) {
      this.categoryModels[category] = [];
    }
    
    // Remove any partial values that might be similar (e.g., "wal" when adding "wala")
    this.categoryModels[category] = this.categoryModels[category].filter(existingModel => {
      // Keep predefined models (from original list)
      const originalModels = this.getOriginalCategoryModels()[category] || [];
      if (originalModels.includes(existingModel)) {
        return true;
      }
      // Remove partial values that are contained within the new value
      return !customModel.includes(existingModel) && !existingModel.includes(customModel);
    });
    
    // Add the new value if it's not already there
    if (!this.categoryModels[category].includes(customModel)) {
      this.categoryModels[category].push(customModel);
      console.log(`✅ Custom model "${customModel}" added to ${category} dropdown for current session`);
    }
  }

  // Save custom model to dropdown options
  saveCustomModelToDropdown(category: string, customModel: string) {
    // Only save models that are at least 3 characters long to avoid partial values
    if (customModel.length < 3) {
      console.log(`⏭️ Skipping short model "${customModel}" (less than 3 characters)`);
      return;
    }
    
    if (!this.categoryModels[category]) {
      this.categoryModels[category] = [];
    }
    if (!this.categoryModels[category].includes(customModel)) {
      this.categoryModels[category].push(customModel);
      console.log(`✅ Custom model "${customModel}" saved to ${category} dropdown`);
      // Save to localStorage for persistence
      this.saveCustomOptionsToStorage();
    }
  }

  // Add custom brand to dropdown for current session (without saving to localStorage)
  addCustomBrandToDropdown(category: string, customBrand: string) {
    if (!this.categoryBrands[category]) {
      this.categoryBrands[category] = [];
    }
    
    // Remove any partial values that might be similar (e.g., "wal" when adding "wala")
    this.categoryBrands[category] = this.categoryBrands[category].filter(existingBrand => {
      // Keep predefined brands (from original list)
      const originalBrands = this.getOriginalCategoryBrands()[category] || [];
      if (originalBrands.includes(existingBrand)) {
        return true;
      }
      // Remove partial values that are contained within the new value
      return !customBrand.includes(existingBrand) && !existingBrand.includes(customBrand);
    });
    
    // Add the new value if it's not already there
    if (!this.categoryBrands[category].includes(customBrand)) {
      this.categoryBrands[category].push(customBrand);
      console.log(`✅ Custom brand "${customBrand}" added to ${category} dropdown for current session`);
    }
  }

  // Save custom brand to dropdown options
  saveCustomBrandToDropdown(category: string, customBrand: string) {
    // Only save brands that are at least 3 characters long to avoid partial values
    if (customBrand.length < 3) {
      console.log(`⏭️ Skipping short brand "${customBrand}" (less than 3 characters)`);
      return;
    }
    
    if (!this.categoryBrands[category]) {
      this.categoryBrands[category] = [];
    }
    if (!this.categoryBrands[category].includes(customBrand)) {
      this.categoryBrands[category].push(customBrand);
      console.log(`✅ Custom brand "${customBrand}" saved to ${category} dropdown`);
      // Save to localStorage for persistence
      this.saveCustomOptionsToStorage();
    }
  }

  // Handle custom model input change
  onCustomModelInputChange(category: string, customModel: string, index: number, isInhouse: boolean = false) {
    if (customModel && customModel.trim()) {
      if (isInhouse) {
        this.customInhouseModelInputs[index] = customModel;
      } else {
        this.customModelInputs[index] = customModel;
      }
      
      // Add to dropdown for current session if it meets minimum length
      if (customModel.length >= 3) {
        this.addCustomModelToDropdown(category, customModel);
      }
    }
  }

  // Handle custom brand input change
  onCustomBrandInputChange(category: string, customBrand: string, index: number, isInhouse: boolean = false) {
    if (customBrand && customBrand.trim()) {
      if (isInhouse) {
        this.customInhouseBrandInputs[index] = customBrand;
      } else {
        this.customBrandInputs[index] = customBrand;
      }
      
      // Add to dropdown for current session if it meets minimum length
      if (customBrand.length >= 3) {
        this.addCustomBrandToDropdown(category, customBrand);
      }
    }
  }

  // Save custom options to localStorage
  saveCustomOptionsToStorage() {
    try {
      // Create separate objects for custom additions only
      const customModelsOnly: { [key: string]: string[] } = {};
      const customBrandsOnly: { [key: string]: string[] } = {};
      
      // Get the original predefined options
      const originalModels = this.getOriginalCategoryModels();
      const originalBrands = this.getOriginalCategoryBrands();
      
      // Only save custom additions (not the original predefined options)
      Object.keys(this.categoryModels).forEach(category => {
        const originalModelList = originalModels[category] || [];
        const currentModelList = this.categoryModels[category] || [];
        const customModels = currentModelList.filter(model => !originalModelList.includes(model));
        
        if (customModels.length > 0) {
          customModelsOnly[category] = customModels;
        }
      });
      
      Object.keys(this.categoryBrands).forEach(category => {
        const originalBrandList = originalBrands[category] || [];
        const currentBrandList = this.categoryBrands[category] || [];
        const customBrands = currentBrandList.filter(brand => !originalBrandList.includes(brand));
        
        if (customBrands.length > 0) {
          customBrandsOnly[category] = customBrands;
        }
      });
      
      localStorage.setItem('customModels', JSON.stringify(customModelsOnly));
      localStorage.setItem('customBrands', JSON.stringify(customBrandsOnly));
      console.log('✅ Custom options saved to localStorage');
    } catch (error) {
      console.error('❌ Error saving custom options to localStorage:', error);
    }
  }

  // Get original predefined category models (without custom additions)
  private getOriginalCategoryModels(): { [key: string]: string[] } {
    return {
      'Motherboard': [
        'AMD Ryzen AM4',
        'Ramsta RS-B450MP MOBO',
        'Ramsta RS-B450-PRO MOBO',
        'GIGABYTE A520M-K-V2 MOBO (KR)',
        'GIGABYTE A520M-K-V2 MOBO (PH)',
        'GIGABYTE B450M-K 2 DIMM MOBO',
        'GIGABYTE B450M DS3H V3',
        'MSI A520M-A PRO',
        'MSI B450M-A PRO II',
        'BIOSTAR A520MH',
        'ASUS PRIME A520M K',
        'ASROCK B550M Pro SE (WHITE)',
        'ASROCK B550M- Pro4'
      ],
      'CPU': [
        'AMD Ryzen R3 3200G',
        'AMD Ryzen R5 2400G',
        'AMD Ryzen R5 3400G',
        'AMD Ryzen R5 4600G',
        'AMD Ryzen R5 4655G',
        'Intel Core i3',
        'Intel Core i5',
        'Intel Core i7',
        'Intel Core i9'
      ],
      'CPU Cooler': [
        'Stock Cooler',
        'Air Cooler',
        'Liquid Cooler',
        'Low Profile Cooler',
        'High Performance Cooler'
      ],
      'Memory': [
        'DDR4 8GB',
        'DDR4 16GB',
        'DDR4 32GB',
        'DDR5 8GB',
        'DDR5 16GB',
        'DDR5 32GB'
      ],
      'Storage': [
        'SSD 256GB',
        'SSD 512GB',
        'SSD 1TB',
        'HDD 1TB',
        'HDD 2TB',
        'HDD 4TB'
      ],
      'Video Card': [
        'NVIDIA RTX 3060',
        'NVIDIA RTX 3070',
        'NVIDIA RTX 3080',
        'NVIDIA RTX 3090',
        'AMD RX 6600',
        'AMD RX 6700',
        'AMD RX 6800'
      ],
      'Case': [
        'ATX Mid Tower',
        'Micro ATX',
        'Mini ITX',
        'Full Tower',
        'Mini Tower'
      ],
      'Power Supply': [
        '450W',
        '550W',
        '650W',
        '750W',
        '850W',
        '1000W'
      ],
      'Monitor': [
        '24 inch 1080p',
        '27 inch 1080p',
        '27 inch 1440p',
        '32 inch 4K',
        'Ultrawide 34 inch',
        'Gaming Monitor 144Hz'
      ]
    };
  }

  // Get original predefined category brands (without custom additions)
  private getOriginalCategoryBrands(): { [key: string]: string[] } {
    return {
      'Motherboard': [
        'RYZEN R3 3200G',
        'RYZEN R5 2400G',
        'RYZEN R5 3400G',
        'RYZEN R5 4600G',
        'RYZEN R5 4655G',
        'RYZEN R5 4500',
        'RYZEN R5 5500',
        'RYZEN R5 5600',
        'RYZEN R5 5600G',
        'RYZEN R5 5600GT',
        'RYZEN R5 5600X',
        'RYZEN R7 5700X',
        'RYZEN R7 5700G',
        'RYZEN R7 5700X3D',
        'RYZEN R7 5800X',
        'RYZEN R9 5950X',
        'AMD', 'GIGABYTE', 'MSI', 'ASUS', 'ASROCK', 'BIOSTAR', 'Ramsta'
      ],
      'CPU': [
        'AMD', 'Intel', 'Ryzen', 'Core i3', 'Core i5', 'Core i7', 'Core i9'
      ],
      'CPU Cooler': [
        'Cooler Master', 'Noctua', 'Corsair', 'NZXT', 'be quiet!', 'Arctic', 'Thermaltake'
      ],
      'Memory': [
        'Corsair', 'G.SKILL', 'Kingston', 'Crucial', 'Team Group', 'Patriot', 'ADATA'
      ],
      'Storage': [
        'Samsung', 'Western Digital', 'Seagate', 'Crucial', 'Kingston', 'ADATA', 'SanDisk'
      ],
      'Video Card': [
        'NVIDIA', 'AMD', 'ASUS', 'MSI', 'GIGABYTE', 'EVGA', 'Sapphire', 'XFX'
      ],
      'Case': [
        'NZXT', 'Corsair', 'Fractal Design', 'Phanteks', 'Cooler Master', 'Lian Li', 'be quiet!'
      ],
      'Power Supply': [
        'Corsair', 'EVGA', 'Seasonic', 'be quiet!', 'Cooler Master', 'Thermaltake', 'FSP'
      ],
      'Monitor': [
        'Samsung', 'LG', 'Dell', 'Acer', 'ASUS', 'HP', 'BenQ', 'ViewSonic', 'Philips', 'AOC'
      ]
    };
  }

  // Reset to original options and clear corrupted localStorage
  private resetToOriginalOptions() {
    try {
      // Clear localStorage to remove corrupted data
      localStorage.removeItem('customModels');
      localStorage.removeItem('customBrands');
      
      // Reset to original predefined options
      this.categoryModels = this.getOriginalCategoryModels();
      this.categoryBrands = this.getOriginalCategoryBrands();
      
      // Clear any existing custom inputs that might contain partial values
      this.customModelInputs = {};
      this.customInhouseModelInputs = {};
      this.customBrandInputs = {};
      this.customInhouseBrandInputs = {};
      
      console.log('✅ Reset to original options and cleared localStorage');
    } catch (error) {
      console.error('❌ Error resetting to original options:', error);
    }
  }

  // Clear any corrupted custom options from the dropdowns
  private clearCorruptedCustomOptions() {
    try {
      const originalModels = this.getOriginalCategoryModels();
      const originalBrands = this.getOriginalCategoryBrands();
      
      // Clean up models
      Object.keys(this.categoryModels).forEach(category => {
        const originalModelList = originalModels[category] || [];
        this.categoryModels[category] = this.categoryModels[category].filter(model => {
          // Keep only original predefined models
          return originalModelList.includes(model);
        });
      });
      
      // Clean up brands
      Object.keys(this.categoryBrands).forEach(category => {
        const originalBrandList = originalBrands[category] || [];
        this.categoryBrands[category] = this.categoryBrands[category].filter(brand => {
          // Keep only original predefined brands
          return originalBrandList.includes(brand);
        });
      });
      
      console.log('✅ Cleared corrupted custom options from dropdowns');
    } catch (error) {
      console.error('❌ Error clearing corrupted custom options:', error);
    }
  }

  // Load custom options from localStorage
  loadCustomOptionsFromStorage() {
    try {
      const savedModels = localStorage.getItem('customModels');
      const savedBrands = localStorage.getItem('customBrands');
      
      if (savedModels) {
        const customModels = JSON.parse(savedModels);
        // Merge with existing models, filtering out short/partial values
        Object.keys(customModels).forEach(category => {
          if (!this.categoryModels[category]) {
            this.categoryModels[category] = [];
          }
          customModels[category].forEach((model: string) => {
            // Only add models that are at least 3 characters long (to avoid partial values)
            if (model.length >= 3 && !this.categoryModels[category].includes(model)) {
              this.categoryModels[category].push(model);
            }
          });
        });
      }
      
      if (savedBrands) {
        const customBrands = JSON.parse(savedBrands);
        // Merge with existing brands, filtering out short/partial values
        Object.keys(customBrands).forEach(category => {
          if (!this.categoryBrands[category]) {
            this.categoryBrands[category] = [];
          }
          customBrands[category].forEach((brand: string) => {
            // Only add brands that are at least 3 characters long (to avoid partial values)
            if (brand.length >= 3 && !this.categoryBrands[category].includes(brand)) {
              this.categoryBrands[category].push(brand);
            }
          });
        });
      }
      
      console.log('✅ Custom options loaded from localStorage');
    } catch (error) {
      console.error('❌ Error loading custom options from localStorage:', error);
    }
  }

  // Save all custom options from all forms
  saveAllCustomOptions() {
    // Save custom options from For Sale equipment forms
    this.equipmentDataArray.forEach((equipment, index) => {
      const category = this.getEffectiveCategory(equipment, index, false);
      
      // Save custom models
      if (equipment.model === 'Others' && this.customModelInputs[index]) {
        this.saveCustomModelToDropdown(category, this.customModelInputs[index]);
      }
      
      // Save custom brands
      if (equipment.brand === 'Others' && this.customBrandInputs[index]) {
        this.saveCustomBrandToDropdown(category, this.customBrandInputs[index]);
      }
    });

    // Save custom options from Inhouse equipment forms
    this.inhouseEquipmentArray.forEach((equipment, index) => {
      const category = this.getEffectiveCategory(equipment, index, true);
      
      // Save custom models
      if (equipment.model === 'Others' && this.customInhouseModelInputs[index]) {
        this.saveCustomModelToDropdown(category, this.customInhouseModelInputs[index]);
      }
      
      // Save custom brands
      if (equipment.brand === 'Others' && this.customInhouseBrandInputs[index]) {
        this.saveCustomBrandToDropdown(category, this.customInhouseBrandInputs[index]);
      }
    });

    // Save to localStorage
    this.saveCustomOptionsToStorage();
    console.log('✅ All custom options saved');
  }

   // Package/Bundle Equipment Methods
  addPackage() {
    const lastPackage = this.packageDataArray[this.packageDataArray.length - 1];
    const newPackage: PackageEquipment = {
      package_name: '',
      package_description: '',
      package_srp: 0,
      package_supplier_cost: 0,
      package_quantity: 0,
      package_location: lastPackage.package_location || '',
      package_supplier: lastPackage.package_supplier || '',
      package_images: [],
      package_brochure: null,
      package_brochure_url: '',
      package_condition: '',
      package_damaged: false,
      package_repair_logs: [],
      package_return_slip: '',
      package_ownership_type: lastPackage.package_ownership_type || 'private',
      package_category: 'Package',
      package_variety: '',
      package_date_acquired: new Date().toISOString().split('T')[0],
      package_lifespan_months: 12,
      package_barcode: '',
      package_qr_code: '',
      package_box_quantity: 0,
      package_items: [{
        item_name: '',
        item_category: '',
        item_brand: '',
        item_model: '',
        item_quantity: 1,
        item_images: [],
        item_condition: '',
        item_damaged: false,
        item_repair_logs: [],
        item_return_slip: '',
        item_location: '',
        item_date_acquired: new Date().toISOString().split('T')[0],
        item_lifespan_months: 12,
        item_barcode: '',
        item_qr_code: '',
        item_box_quantity: 0,
        item_ownership_type: 'private',
        item_variety: '',
        item_brochure: null,
        item_brochure_url: ''
      }]
    };
    this.packageDataArray.push(newPackage);
    this.cdRef.detectChanges();
  }

  removePackage(index: number) {
    this.packageDataArray.splice(index, 1);
    this.cdRef.detectChanges();
  }

  addPackageItem(packageIndex: number) {
    const newItem: PackageItem = {
      item_name: '',
      item_category: '',
      item_brand: '',
      item_model: '',
      item_quantity: 1,
      item_images: [],
      item_condition: '',
      item_damaged: false,
      item_repair_logs: [],
      item_return_slip: '',
      item_location: '',
      item_date_acquired: new Date().toISOString().split('T')[0],
      item_lifespan_months: 12,
      item_barcode: '',
      item_qr_code: '',
      item_box_quantity: 0,
      item_ownership_type: 'private',
      item_variety: '',
      item_brochure: null,
      item_brochure_url: ''
    };
    this.packageDataArray[packageIndex].package_items.push(newItem);
    this.cdRef.detectChanges();
  }

  removePackageItem(packageIndex: number, itemIndex: number) {
    this.packageDataArray[packageIndex].package_items.splice(itemIndex, 1);
    this.cdRef.detectChanges();
  }

  async onSubmitPackage() {
  if (this.isSubmitting) return;
  
  this.isSubmitting = true;
  this.isLoading = true;
  this.loadingMessage = 'Saving package deals...';

  // Add this mapping object
  const categoryMap: { [key: string]: string } = {
    'Package': 'Bundle',
    'Combo': 'Combo Deal',
    'Set': 'Complete Set'
  };

  try {
    for (let i = 0; i < this.packageDataArray.length; i++) {
      const packageData = this.packageDataArray[i];

      const mappedCategory = categoryMap[packageData.package_category] || packageData.package_category;


      // Prepare package record
      const packageRecord = {
        name: packageData.package_name,
        description: packageData.package_description,
        // category: packageData.package_category, // Remove this line to avoid duplicate
        supplier: packageData.package_supplier,
        supplier_cost: packageData.package_supplier_cost,
        srp: packageData.package_srp,
        quantity: packageData.package_quantity,
        location: packageData.package_location,
        condition: packageData.package_condition,
        damaged: packageData.package_damaged,
        ownership_type: packageData.package_ownership_type,
        variety: packageData.package_variety,
        date_acquired: new Date().toISOString().split('T')[0],
        lifespan_months: packageData.package_lifespan_months || null,
        box_quantity: packageData.package_box_quantity || null,
        product_images: packageData.package_images,
        brochure_url: packageData.package_brochure_url || null,
        return_slip: packageData.package_return_slip || null,
        repair_logs: packageData.package_repair_logs || [],
        serial_no: `PKG-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`, // Generate unique serial number for package
        is_package: true,
        package_items: packageData.package_items,
        category: mappedCategory,
      };

      let savedPackage: any;
      let activityType = 'add';
      let activityMessage = `Package "${packageData.package_name}" was added to inventory.`;

      if (packageData.id) {
        // --- UPDATE EXISTING PACKAGE ---
        const { data, error } = await this.supabaseService['supabase']
          .from('equipments')
          .update(packageRecord)
          .eq('id', packageData.id)
          .select()
          .single();

        if (error) {
          console.error('Error updating package:', error);
          throw new Error(`Failed to update package #${i + 1}: ${error.message}`);
        }
        savedPackage = data;
        activityType = 'update';
        activityMessage = `Package "${packageData.package_name}" was updated in inventory.`;
      } else {
        // --- ADD NEW PACKAGE ---
        const { data, error } = await this.supabaseService['supabase']
          .from('equipments')
          .insert([packageRecord])
          .select()
          .single();

        if (error) {
          console.error('Error saving package:', error);
          throw new Error(`Failed to save package #${i + 1}: ${error.message}`);
        }
        savedPackage = data;
      }

      // --- Log activity for add or update ---
      await this.supabaseService.logActivity(
        activityType,
        savedPackage?.id,
        activityMessage
      );
    }

    this.showSuccessAnimation('Package deals saved successfully!');
    this.snackBar.open('Package deals saved successfully!', 'Close', {
      duration: 3000,
      horizontalPosition: 'right',
      verticalPosition: 'top',
      panelClass: ['success-snackbar']
    });

    this.dialogRef.close({ success: true });
  } catch (error: any) {
    console.error('Error submitting package deals:', error);
    this.snackBar.open(error?.message || 'Failed to save package deals', 'Close', {
      duration: 5000,
      horizontalPosition: 'right',
      verticalPosition: 'top',
      panelClass: ['error-snackbar']
    });
  } finally {
    this.isLoading = false;
    this.isSubmitting = false;
  }
}

  // Package file handling methods
  async handlePackageImageUpload(event: Event, packageIndex: number) {
    const target = event.target as HTMLInputElement;
    if (!target.files || target.files.length === 0) return;

    this.uploadingStates.packageImages[packageIndex] = true;
    
    try {
      const uploadedUrls = await this.uploadImages(target.files, 'equipment-images', true);
      this.packageDataArray[packageIndex].package_images.push(...uploadedUrls);
      this.cdRef.detectChanges();
    } catch (error: any) {
      console.error('Error uploading package images:', error);
      
      // Handle authentication errors
      if (error.message && error.message.includes('Authentication required')) {
        this.dialog.open(SessionExpiredDialogComponent, { disableClose: true }).afterClosed().subscribe(() => {
          this.router.navigate(['/login']);
        });
        return;
      }
      
      this.snackBar.open('Failed to upload package images', 'Close', {
        duration: 3000,
        horizontalPosition: 'right',
        verticalPosition: 'top',
        panelClass: ['error-snackbar']
      });
    } finally {
      this.uploadingStates.packageImages[packageIndex] = false;
    }
  }

  onPackageFileDrop(event: DragEvent, id: string, packageIndex: number) {
    event.preventDefault();
    this.dragOverId = null;
    
    const files = event.dataTransfer?.files;
    if (!files || files.length === 0) return;

    // Convert FileList to array and filter for images
    const imageFiles = Array.from(files).filter(file => 
      file.type.startsWith('image/') && file.size <= 5 * 1024 * 1024
    );

    if (imageFiles.length === 0) {
      this.snackBar.open('Please upload valid image files (JPG, PNG, GIF) under 5MB', 'Close', {
        duration: 3000,
        horizontalPosition: 'right',
        verticalPosition: 'top',
        panelClass: ['error-snackbar']
      });
      return;
    }

    // Create a FileList-like object
    const fileList = {
      length: imageFiles.length,
      item: (index: number) => imageFiles[index],
      [Symbol.iterator]: function* () {
        for (let i = 0; i < this.length; i++) {
          yield this.item(i);
        }
      }
    } as FileList;

    this.handlePackageImageUpload({ target: { files: fileList } } as any, packageIndex);
  }

  triggerPackageFileInput(packageIndex: number) {
    const fileInput = document.getElementById(`hiddenPackageFileInput${packageIndex}`) as HTMLInputElement;
    if (fileInput) {
      fileInput.click();
    }
  }

  removePackageImage(packageIndex: number, imageIndex: number) {
    this.packageDataArray[packageIndex].package_images.splice(imageIndex, 1);
    this.cdRef.detectChanges();
  }

  generatePackageDescription(packageIndex: number): void {
  const pkg = this.packageDataArray[packageIndex];
  if (!pkg || !pkg.package_items || pkg.package_items.length === 0) return;

  // Build a summary of all items in the package
  const itemSummaries = pkg.package_items.map(item => {
    const brand = item.item_brand || '';
    const model = item.item_model || '';
    const category = item.item_category || '';
    return `${brand} ${model} (${category})`.trim();
  }).filter(Boolean);

  // Compose the description
  const description = `This package includes the following items: ${itemSummaries.join(', ')}. ` +
    `Each item is carefully selected to provide excellent value and compatibility. ` +
    `Ideal for users seeking a complete bundle with trusted brands and models.`;

  pkg.package_description = description;
  this.cdRef.detectChanges();
}


handlePackageBrochureUpload(event: any, packageIndex: number) {
  const file = event.target.files[0];
  if (!file) return;

  // Validate file type
  const validTypes = [
    'application/pdf', 'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation'
  ];
  if (!validTypes.includes(file.type)) {
    alert('Please upload a valid brochure file (PDF, DOC, DOCX, PPT, PPTX)');
    return;
  }
  if (file.size > 10 * 1024 * 1024) {
    alert('Brochure file size should be less than 10MB');
    return;
  }

  this.uploadingStates.packageBrochures[packageIndex] = true;
  this.cdRef.detectChanges();

  this.supabaseService.uploadFile(file, 'equipment-brochures', true)
    .then((url: string) => {
      this.packageDataArray[packageIndex].package_brochure_url = url;
      this.packageDataArray[packageIndex].package_brochure = null;
      this.cdRef.detectChanges();
    })
    .catch(() => {
      alert('Failed to upload brochure. Please try again.');
    })
    .finally(() => {
      this.uploadingStates.packageBrochures[packageIndex] = false;
      this.cdRef.detectChanges();
    });
}

onPackageBrochureDrop(event: DragEvent, id: string, packageIndex: number) {
  event.preventDefault();
  event.stopPropagation();
  this.dragOverId = null;
  const files = event.dataTransfer?.files;
  if (files && files.length > 0) {
    this.handlePackageBrochureUpload({ target: { files } }, packageIndex);
  }
}

triggerPackageBrochureInput(packageIndex: number) {
  const input = document.getElementById(`hiddenPackageBrochureInput${packageIndex}`) as HTMLInputElement;
  if (input) input.click();
}

removePackageBrochure(packageIndex: number) {
  this.packageDataArray[packageIndex].package_brochure_url = '';
  this.packageDataArray[packageIndex].package_brochure = null;
  this.cdRef.detectChanges();
}
}