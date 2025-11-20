import { Component, OnInit, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiAuthService } from '../../services/api-auth.service';
import { Router } from '@angular/router';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatSnackBarModule } from '@angular/material/snack-bar';

@Component({
  imports: [
    CommonModule,
    FormsModule,
    MatSnackBarModule
  ],
  standalone: true,
  selector: 'app-login',
  templateUrl: './login.component.html',
  styleUrls: ['./login.component.css']
})
export class LoginComponent implements OnInit {

  email: string = '';
  password: string = '';
  isLoading: boolean = false;
  isMobile: boolean = false;

  constructor(
    private apiAuth: ApiAuthService,
    private router: Router,
    private snackBar: MatSnackBar
  ) {
    this.checkDeviceType();
  }

  ngOnInit(): void {
    this.checkLogoutMessage();
    this.setupMobileOptimizations();
  }

  @HostListener('window:resize', ['$event'])
  onResize(event: any) {
    this.checkDeviceType();
  }

  private checkDeviceType(): void {
    this.isMobile = window.innerWidth <= 768;
  }

  private setupMobileOptimizations(): void {
    // Prevent zoom on input focus for mobile devices
    if (this.isMobile) {
      const viewport = document.querySelector('meta[name=viewport]');
      if (viewport) {
        viewport.setAttribute('content', 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no');
      }
    }
  }

  private checkLogoutMessage(): void {
    const logoutMessage = localStorage.getItem('logoutMessage');
    if (logoutMessage) {
      this.snackBar.open(logoutMessage, 'Close', {
        duration: 3000,
        horizontalPosition: this.isMobile ? 'center' : 'end',
        verticalPosition: 'top',
        panelClass: ['success-snackbar']
      });
      localStorage.removeItem('logoutMessage');
    }
  }

  login() {
    if (this.isLoading) return;

    // Basic validation
    if (!this.email || !this.password) {
      this.showErrorToast('Please fill in all fields');
      return;
    }

    if (!this.isValidEmail(this.email)) {
      this.showErrorToast('Please enter a valid email address');
      return;
    }

    console.log('🔐 Attempting login with:', { email: this.email, password: this.password ? '***' : 'empty' });

    this.isLoading = true;

    this.apiAuth.login(this.email, this.password).subscribe({
      next: (response) => {
        console.log('✅ Login response received:', response);

        // Save the access_token for use in the interceptor
        if (response.session?.access_token) {
          console.log('💾 Saving access_token to localStorage');
          localStorage.setItem('access_token', response.session.access_token);
          // Also save the full session for compatibility with other services
          localStorage.setItem('session', JSON.stringify(response.session));
        } else {
          console.warn('⚠️ No access_token found in response');
        }

        this.showSuccessToast('Login successful. Redirecting...');
        // Get user type from response
        const userType = response.user?.user_metadata?.usertype || response.user?.usertype;
        console.log('👤 User type detected:', userType);

        setTimeout(() => {
          if (userType === 'admin') {
            this.router.navigate(['/dashboard']);
          } else if (userType === 'user') {
            this.router.navigate(['/dashboard']);
          } else if (userType === 'supplier') {
            this.router.navigate(['/supplier-portal']);
          } else {
            this.showWarningToast('Unknown user type. Access restricted');
          }
        }, 1000);
      },
      error: (err) => {
        console.error('❌ Login error:', err);
        console.error('❌ Error details:', {
          status: err.status,
          statusText: err.statusText,
          error: err.error,
          message: err.message
        });
        this.showErrorToast(err.error?.error || 'Wrong email or password');
      }
    }).add(() => {
      this.isLoading = false;
    });
  }

  private isValidEmail(email: string): boolean {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  }

  private showSuccessToast(message: string): void {
    this.snackBar.open(message, 'Close', {
      duration: 3000,
      horizontalPosition: this.isMobile ? 'center' : 'end',
      verticalPosition: 'top',
      panelClass: ['success-snackbar']
    });
  }

  private showErrorToast(message: string): void {
    this.snackBar.open(message, 'Close', {
      duration: 4000,
      horizontalPosition: this.isMobile ? 'center' : 'end',
      verticalPosition: 'top',
      panelClass: ['error-snackbar']
    });
  }

  private showWarningToast(message: string): void {
    this.snackBar.open(message, 'Close', {
      duration: 4000,
      horizontalPosition: this.isMobile ? 'center' : 'end',
      verticalPosition: 'top',
      panelClass: ['warning-snackbar']
    });
  }

  // Handle form submission on Enter key
  @HostListener('keydown.enter', ['$event'])
  onEnterKey(event: KeyboardEvent) {
    if (event.target instanceof HTMLInputElement) {
      const form = event.target.closest('form');
      if (form) {
        const submitButton = form.querySelector('button[type="submit"]') as HTMLButtonElement;
        if (submitButton && !submitButton.disabled) {
          submitButton.click();
        }
      }
    }
  }

  // Prevent form submission if fields are empty
  onFormSubmit(event: Event): void {
    if (!this.email || !this.password) {
      event.preventDefault();
      this.showErrorToast('Please fill in all fields');
      return;
    }
  }
}