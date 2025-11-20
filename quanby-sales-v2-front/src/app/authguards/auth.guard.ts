import { Injectable } from '@angular/core';
import { CanActivate, Router } from '@angular/router';
import { ApiAuthService } from '../services/api-auth.service';

@Injectable({
  providedIn: 'root',
})
export class AuthGuard implements CanActivate {
  constructor(private apiAuth: ApiAuthService, private router: Router) {}

  canActivate(): boolean {
    console.log('🔒 AuthGuard checking authentication...');
    const isLoggedIn = this.apiAuth.isLoggedIn();
    const token = localStorage.getItem('access_token');
    
    console.log('🔒 Auth check:', {
      isLoggedIn,
      hasToken: !!token,
      tokenLength: token?.length || 0
    });

    if (!isLoggedIn) {
      console.warn('⚠️ Unauthorized access. Redirecting to Login.');
      this.router.navigate(['/login']);
      return false;
    }
    
    console.log('✅ AuthGuard: Access granted');
    return true;
  }
}
