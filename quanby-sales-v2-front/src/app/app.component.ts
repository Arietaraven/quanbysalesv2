import { Component } from '@angular/core';
import { RouterOutlet, Router, NavigationEnd } from '@angular/router';
import { BreadcrumbComponent } from './breadcrumb/breadcrumb.component';
import { NgIf } from '@angular/common';
import { SupabaseService } from './services/supabase.service';
import { filter } from 'rxjs/operators';
import { SupabaseAuthService } from './services/supabase-auth.service';
import { SessionTimeoutService } from './services/session-timeout.service';
import { ToastService } from './services/toast.service';


@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, BreadcrumbComponent, NgIf],
  templateUrl: './app.component.html',
  styleUrl: './app.component.css',
})
export class AppComponent {
  title = 'quanby-sales';
  isLoginPage = false;
  isDarkMode = localStorage.getItem('theme') === 'dark';

  constructor(
    public router: Router,
    private authService: SupabaseAuthService,
    private sessionTimeout: SessionTimeoutService,
    private toast: ToastService
  ) {
    this.router.events.pipe(
      filter(event => event instanceof NavigationEnd)
    ).subscribe((event: NavigationEnd) => {
      this.isLoginPage = event.urlAfterRedirects.includes('/login');
      // Always set light mode on login page
      if (this.isLoginPage) {
        document.documentElement.setAttribute('data-theme', 'light');
        localStorage.setItem('theme', 'light');
        this.sessionTimeout.clear(); // Stop session timer on login page
      } else {
        this.sessionTimeout.start(30 * 60 * 1000); // 30 minutes inactivity
        this.sessionTimeout.onWarning$.subscribe(() => {
          this.toast.show(
            'You will be logged out soon due to inactivity!',
            'warning',
            60000 // Show for 1 minute
          );
        });
        // onTimeout$ is handled by the service (logout + redirect)
      }
    });
    // Set initial theme: force light if not set
    const savedTheme = localStorage.getItem('theme');
    if (!savedTheme) {
      document.documentElement.setAttribute('data-theme', 'light');
      localStorage.setItem('theme', 'light');
      this.isDarkMode = false;
    } else {
      document.documentElement.setAttribute('data-theme', savedTheme);
      this.isDarkMode = savedTheme === 'dark';
    }
  }

  async ngOnInit() {
    await this.authService.restoreSession();
    // Session timeout logic moved to router event subscription
  }

  toggleDarkMode() {
    this.isDarkMode = !this.isDarkMode;
    const theme = this.isDarkMode ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('theme', theme);
  }



  // Show breadcrumb unless on `/login`
  get showBreadcrumb(): boolean {
    return this.router.url !== '/login';
  }
}
