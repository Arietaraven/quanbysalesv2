import { Component, HostListener, Inject, PLATFORM_ID, Output, EventEmitter, OnInit, ElementRef, Renderer2, ViewChild, AfterViewInit } from '@angular/core';
import { CommonModule, isPlatformBrowser, DOCUMENT } from '@angular/common';
import { RouterModule, Router } from '@angular/router';
import { SupabaseService } from '../../services/supabase.service';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatDialog, MatDialogRef, MAT_DIALOG_DATA } from '@angular/material/dialog';
import { MatDialogModule } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { ApplicationConfig } from '@angular/core';
import { provideAnimations } from '@angular/platform-browser/animations';
import { Subject } from 'rxjs';
import { MatTableDataSource } from '@angular/material/table';
import { SidebarStateService } from './sidebar-state.service';
import { MatIconModule } from '@angular/material/icon';

export const appConfig: ApplicationConfig = {
  providers: [
    provideAnimations()
    // ...other providers
  ]
};

@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [
    CommonModule,
    RouterModule,
    MatDialogModule,
    MatIconModule
  ],
  templateUrl: './sidebar.component.html',
  styleUrls: ['./sidebar.component.css']
})
export class SidebarComponent implements OnInit, AfterViewInit {
  @Output() collapsedState = new EventEmitter<boolean>();
  @Output() themeChange = new EventEmitter<string>();

  isCollapsed = false;
  isMobile = false;
  isAdmin = false;
  currentUser: any = null;
  userInitials: string = '';
  isDarkMode = false;
  dataSource = new MatTableDataSource([]);

  userMenuOpen = false;

  @ViewChild('settingsMenuBtn', { read: ElementRef }) settingsMenuBtnRef!: ElementRef;
  @ViewChild('shadcnMenu', { read: ElementRef }) shadcnMenuRef!: ElementRef;

  commonMenuItems = [
    { path: '/dashboard', icon: 'pi pi-home', label: 'Home' },
    { path: '/equipment-list', icon: 'pi pi-list', label: 'Product List' },
    { path: '/project-materials', icon: 'pi pi-file-edit', label: 'Projects' },
    { path: '/client-list', icon: 'pi pi-users', label: 'Client Directory' },
    { path: '/delivery-receipt', icon: 'pi pi-shopping-cart', label: 'Sales Order' },
    { path: '/parts-picker', icon: 'pi pi-box', label: 'Parts Picker' },
    { path: '/borrow-table-user', icon: 'pi pi-tags', label: 'Item' },
    { path: '/pdf-cost-update', icon: 'pi pi-upload', label: 'Cost Update' }
  ];

  userOnlyMenuItems = [
    { path: '/supplier-list', icon: 'pi pi-truck', label: 'Suppliers' }
  ];

  adminMenuItems = [
    { path: '/user-list', icon: 'pi pi-users', label: 'User Management' },
    { path: '/borrow', icon: 'pi pi-table', label: 'Borrow Management' }
  ];

  get menuItems() {
    if (this.isAdmin) {
      // Admin: no Suppliers
      return [...this.commonMenuItems, ...this.adminMenuItems];
    } else {
      // User: insert Suppliers after Product List
      const items = [...this.commonMenuItems];
      const productListIndex = items.findIndex(item => item.path === '/equipment-list');
      if (productListIndex !== -1) {
        items.splice(productListIndex + 1, 0, this.userOnlyMenuItems[0]);
      } else {
        items.push(this.userOnlyMenuItems[0]);
      }
      return items;
    }
  }

  private originalMenuParent: HTMLElement | null = null;

  constructor(
    @Inject(PLATFORM_ID) private platformId: Object,
    private supabaseService: SupabaseService,
    private dialog: MatDialog,
    private snackBar: MatSnackBar,
    private router: Router,
    private renderer: Renderer2,
    @Inject(DOCUMENT) private document: Document,
    public sidebarState: SidebarStateService
  ) {
    if (isPlatformBrowser(this.platformId)) {
      this.checkScreenSize();
      this.initializeTheme();
    }
  }

  ngOnInit() {
    this.fetchUser();
  }

  ngAfterViewInit() {
    // If menu is open on load, position it
    if (this.sidebarState.settingsMenuOpen) {
      this.positionSettingsMenu();
    }
  }

  private fetchUser() {
    this.supabaseService.getCurrentUser().then(user => {
      this.currentUser = user;
      this.isAdmin = user?.usertype === 'admin';
      this.userInitials = this.generateUserInitials(user);
    }).catch(() => {
      this.currentUser = { email: 'Unknown User', first_name: '', last_name: '' };
      this.userInitials = 'U';
    });
  }

  private initializeTheme() {
    // Check for saved theme preference or default to light mode
    const savedTheme = localStorage.getItem('theme');
    if (savedTheme) {
      this.isDarkMode = savedTheme === 'dark';
    } else {
      // Check system preference
      this.isDarkMode = window.matchMedia('(prefers-color-scheme: dark)').matches;
    }
    this.applyTheme();
    // Emit initial theme state
    this.themeChange.emit(this.isDarkMode ? 'dark' : 'light');
  }

  private applyTheme() {
    const theme = this.isDarkMode ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('theme', theme);
    this.themeChange.emit(theme);
  }

  toggleDarkMode() {
    this.isDarkMode = !this.isDarkMode;
    document.documentElement.setAttribute('data-theme', this.isDarkMode ? 'dark' : 'light');
    localStorage.setItem('theme', this.isDarkMode ? 'dark' : 'light');
    // Do NOT reload, navigate, or reset state here!
    // Only update theme and localStorage.
  }

  private generateUserInitials(user: any): string {
    if (user && user.first_name && user.last_name) {
      return user.first_name.charAt(0).toUpperCase() + user.last_name.charAt(0).toUpperCase();
    } else if (user && user.email) {
      return user.email.charAt(0).toUpperCase();
    } else {
      return 'U';
    }
  }

  @HostListener('window:resize', ['$event'])
  onResize() {
    if (isPlatformBrowser(this.platformId)) {
      this.checkScreenSize();
    }
  }

  private checkScreenSize() {
    if (isPlatformBrowser(this.platformId)) {
      this.isMobile = window.innerWidth <= 1024;
      if (this.isMobile) {
        this.isCollapsed = true;
      }
    }
  }

  @Output() collapsedChange = new EventEmitter<boolean>();

  toggleSidebar() {
    this.isCollapsed = !this.isCollapsed;
    this.collapsedChange.emit(this.isCollapsed);
  }

   toggleCollapse() {
    this.isCollapsed = !this.isCollapsed;
    this.collapsedState.emit(this.isCollapsed);
  }

  toggleUserMenu(event: MouseEvent) {
    event.stopPropagation();
    this.userMenuOpen = !this.userMenuOpen;
  }

  @HostListener('document:click', ['$event'])
  closeUserMenuOnOutsideClick(event: MouseEvent) {
    if (this.userMenuOpen) {
      this.userMenuOpen = false;
    }
  }

  confirmLogout(): void {
    const dialogRef = this.dialog.open(DialogOverview, {
      width: '300px',
      disableClose: true,
      data: {
        title: 'Confirm Logout',
        message: 'Are you sure you want to logout?'
      }
    });

    dialogRef.afterClosed().subscribe(result => {
      if (result) {
        this.logout();
      }
    });
  }

  async logout(): Promise<void> {
    try {
      this.isCollapsed = false;
      this.collapsedState.emit(false);
      document.body.classList.remove('collapsed');
      document.body.style.marginLeft = '';
      document.body.style.width = '';
      await this.supabaseService.logout();
      window.location.href = '/login';
    } catch (error) {
      console.error('Logout failed:', error);
    }
  }

  private resetLayoutBeforeLogout(): void {
    // Add transition-disabling class
    document.body.classList.add('logout-transition');

    // Reset all possible affecting styles
    document.body.style.margin = '0';
    document.body.style.padding = '0';
    document.body.style.width = '100vw';
    document.body.style.minWidth = '100vw';
    document.body.style.overflowX = 'hidden';

    // Reset HTML element
    document.documentElement.style.width = '100vw';
    document.documentElement.style.minWidth = '100vw';
    document.documentElement.style.overflowX = 'hidden';

    // Force reset of login container
    const loginContainers = document.querySelectorAll('.login-container, app-login');
    loginContainers.forEach(container => {
      const el = container as HTMLElement;
      el.style.width = '100vw';
      el.style.minWidth = '100vw';
      el.style.maxWidth = '100vw';
      el.style.margin = '0';
      el.style.padding = '0';
      el.style.position = 'relative';
      el.style.left = '0';
    });

    // Remove any sidebar-related classes
    document.body.classList.remove('sidebar-collapsed', 'sidebar-expanded');
  }

  toggleSettingsMenu() {
    this.sidebarState.settingsMenuOpen = !this.sidebarState.settingsMenuOpen;
    if (this.sidebarState.settingsMenuOpen) {
      setTimeout(() => {
        this.moveMenuToRoot();
        this.positionSettingsMenu();
      }, 0);
      document.addEventListener('click', this.closeSettingsMenuOnOutsideClick);
    } else {
      this.resetSettingsMenuPosition();
      this.restoreMenuToSidebar();
      document.removeEventListener('click', this.closeSettingsMenuOnOutsideClick);
    }
  }

  positionSettingsMenu() {
    if (!this.settingsMenuBtnRef || !this.shadcnMenuRef) return;
    const btnRect = this.settingsMenuBtnRef.nativeElement.getBoundingClientRect();
    const menu = this.shadcnMenuRef.nativeElement;
    const menuWidth = menu.offsetWidth || 260;
    const menuHeight = menu.offsetHeight || 320;
    const gap = 8;

    let left = btnRect.right + gap;
    let top = btnRect.top;

    // If menu would overflow right, stick to right edge (not left of button)
    if (left + menuWidth > window.innerWidth - 12) {
      left = window.innerWidth - menuWidth - 12;
      // If even that would put it behind the sidebar, just overlap the sidebar
      if (left < btnRect.left + gap) {
        left = btnRect.left + gap;
      }
    }

    // If menu would overflow bottom, move up
    if (top + menuHeight > window.innerHeight - 12) {
      top = window.innerHeight - menuHeight - 12;
      if (top < 12) top = 12;
    }

    this.renderer.setStyle(menu, 'position', 'fixed');
    this.renderer.setStyle(menu, 'top', `${top}px`);
    this.renderer.setStyle(menu, 'left', `${left}px`);
    this.renderer.setStyle(menu, 'z-index', '9999');
  }

  resetSettingsMenuPosition() {
    if (!this.shadcnMenuRef) return;
    const menu = this.shadcnMenuRef.nativeElement;
    this.renderer.removeStyle(menu, 'position');
    this.renderer.removeStyle(menu, 'top');
    this.renderer.removeStyle(menu, 'left');
    this.renderer.removeStyle(menu, 'z-index');
  }

  closeSettingsMenu() {
    this.sidebarState.settingsMenuOpen = false;
    this.resetSettingsMenuPosition();
    this.restoreMenuToSidebar();
  }

  private closeSettingsMenuOnOutsideClick = (event: MouseEvent) => {
    const target = event.target as HTMLElement;
    if (!target.closest('.settings-menu-container')) {
      this.closeSettingsMenu();
    }
  };

  logSettingsMenuOpen() {
    console.log('Settings menu open state:', this.sidebarState.settingsMenuOpen);
  }

  logMenuRendered() {
    console.log('Settings menu rendered!');
    return '';
  }

  navigateTo(path: string) {
    this.router.navigate([path]);
    this.sidebarState.settingsMenuOpen = false;
  }

  // Move the menu DOM node to the global popover root
  private moveMenuToRoot() {
    if (!this.shadcnMenuRef) return;
    const menu = this.shadcnMenuRef.nativeElement;
    const popoverRoot = this.document.getElementById('global-popover-root');
    if (popoverRoot && !popoverRoot.contains(menu)) {
      // Save original parent for restoration
      if (!this.originalMenuParent) {
        this.originalMenuParent = menu.parentElement;
      }
      this.renderer.appendChild(popoverRoot, menu);
    }
  }

  // Restore the menu DOM node to its original parent in the sidebar
  private restoreMenuToSidebar() {
    if (!this.shadcnMenuRef || !this.originalMenuParent) return;
    const menu = this.shadcnMenuRef.nativeElement;
    if (!this.originalMenuParent.contains(menu)) {
      this.renderer.appendChild(this.originalMenuParent, menu);
    }
  }
}

@Component({
  selector: 'dialog-overview',
  template: `
    <div class="dialog-outer">
      <div class="dialog-container">
        <div class="dialog-header">
          <div class="icon-container">
            <svg class="logout-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path>
              <polyline points="16,17 21,12 16,7"></polyline>
              <line x1="21" y1="12" x2="9" y2="12"></line>
            </svg>
          </div>
          <div class="header-content">
            <h2 class="dialog-title">Sign out</h2>
            <p class="dialog-description">Are you sure you want to sign out? You will need to sign in again to access your account.</p>
          </div>
        </div>
        <div class="dialog-actions">
          <button mat-stroked-button class="cancel-button" (click)="onNoClick()">
            Cancel
          </button>
          <button mat-raised-button class="logout-button" (click)="dialogRef.close(true)">
            <svg class="button-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path>
              <polyline points="16,17 21,12 16,7"></polyline>
              <line x1="21" y1="12" x2="9" y2="12"></line>
            </svg>
            Sign out
          </button>
        </div>
      </div>
    </div>
  `,
  styles: [
    `
    .dialog-outer {
      display: flex;
      align-items: center;
      justify-content: center;
      min-height: 100vh;
      width: 100vw;
      overflow-x: hidden;
      position: fixed;
      top: 0;
      left: 0;
      z-index: 9999;
      background: rgba(30,41,59,0.32); /* subtle overlay */
    }
    .dialog-container {
      margin: 32px auto !important;
      padding: 32px 28px 0 28px !important;
      box-sizing: border-box !important;
      max-width: 35vw;
      width: 100%;
      border-radius: 18px;
      background: #ffffff;
      box-shadow: 0 8px 32px rgba(0,0,0,0.18), 0 1.5px 6px rgba(0,0,0,0.08);
      border: 1px solid #e5e7eb;
      overflow: hidden;
      position: relative;
    }
    :host-context([data-theme="dark"]) .dialog-container {
      background: #1e293b !important;
      color: #f1f5f9 !important;
      border: 1px solid #334155 !important;
      box-shadow: 0 8px 32px rgba(16,21,30,0.45), 0 1.5px 6px rgba(30,41,59,0.18);
    }
    .dialog-header {
      padding: 0 0 0 0;
      display: flex;
      align-items: flex-start;
      gap: 16px;
    }
    .icon-container {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 48px;
      height: 48px;
      background: #fef2f2;
      border-radius: 12px;
      flex-shrink: 0;
    }
    .logout-icon {
      width: 24px;
      height: 24px;
      color: #dc2626;
    }
    .header-content {
      flex: 1;
      min-width: 0;
    }
    .dialog-title {
      margin: 0 0 8px 0;
      font-size: 20px;
      font-weight: 600;
      line-height: 1.4;
      color: #111827;
      letter-spacing: -0.025em;
    }
    .dialog-description {
      margin: 0;
      font-size: 15px;
      line-height: 1.5;
      color: #6b7280;
      font-weight: 400;
    }
    .dialog-actions {
      display: flex;
      gap: 16px;
      padding: 32px 0 32px 0;
      justify-content: flex-end;
      background: transparent;
      border-top: none;
    }
    .cancel-button {
      border-radius: 8px;
      font-weight: 500;
      font-size: 15px;
      padding: 8px 20px;
      height: 40px;
      border-color: #d1d5db;
      color: #374151;
      background: #ffffff;
      transition: all 0.2s ease;
    }
    .cancel-button:hover {
      background: #f9fafb;
      border-color: #9ca3af;
      color: #111827;
    }
    .logout-button {
      border-radius: 8px;
      font-weight: 500;
      font-size: 15px;
      padding: 8px 20px;
      height: 40px;
      background: #dc2626;
      color: #ffffff;
      border: none;
      transition: all 0.2s ease;
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .logout-button:hover {
      background: #b91c1c;
      box-shadow: 0 4px 12px rgba(220, 38, 38, 0.15);
    }
    .button-icon {
      width: 16px;
      height: 16px;
    }
    /* Focus states for accessibility */
    .cancel-button:focus,
    .logout-button:focus {
      outline: 2px solid #3b82f6;
      outline-offset: 2px;
    }
    @media (max-width: 480px) {
      .dialog-container {
        margin: 8px auto !important;
        padding: 18px 6vw 0 6vw !important;
        max-width: 98vw;
      }
      .dialog-header {
        padding: 0;
      }
      .dialog-actions {
        padding: 18px 0 0 0;
        flex-direction: column;
      }
      .cancel-button,
      .logout-button {
        width: 100%;
        justify-content: center;
      }
    }
        :host-context[data-theme="dark"] .dialog-title {
        color: #f1f5f9 !important;
        font-weight: 700 !important;
      }
    `
  ],
  standalone: true,
  imports: [MatDialogModule, MatButtonModule]
})
class DialogOverview {
  constructor(
    public dialogRef: MatDialogRef<DialogOverview>,
    @Inject(MAT_DIALOG_DATA) public data: any
  ) {}

  onNoClick(): void {
    this.dialogRef.close(false);
  }
}

