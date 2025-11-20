import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { Router } from '@angular/router';
import { environment } from '../../environments/environment';

@Injectable({ providedIn: 'root' })
export class ApiAuthService {
  private apiUrl = environment.API_URL; // Use environment variable

  constructor(private http: HttpClient, private router: Router) {}

  login(email: string, password: string): Observable<any> {
    return this.http.post(`${this.apiUrl}/login`, { email, password });
  }

  logout() {
    const token = localStorage.getItem('access_token') || '';
    this.http.post(`${this.apiUrl}/logout`, {}, {
      headers: { Authorization: token }
    }).subscribe({
      next: () => {
        localStorage.removeItem('access_token');
        localStorage.removeItem('session');
        this.router.navigate(['/login']);
      },
      error: () => {
        // Still clear session on error for safety
        localStorage.removeItem('access_token');
        localStorage.removeItem('session');
        this.router.navigate(['/login']);
      }
    });
  }

  isLoggedIn(): boolean {
    // Check for a valid access_token in localStorage
    const token = localStorage.getItem('access_token');
    return !!token;
  }
}