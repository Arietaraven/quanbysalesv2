import { Injectable } from '@angular/core';
import { HttpEvent, HttpHandler, HttpInterceptor, HttpRequest } from '@angular/common/http';
import { Observable, from } from 'rxjs';
import { switchMap } from 'rxjs/operators';
import { createClient } from '@supabase/supabase-js';
import { environment } from '../../environments/environment';

const supabase = createClient(environment.SUPABASE_URL, environment.SUPABASE_KEY);

@Injectable()
export class AuthInterceptor implements HttpInterceptor {
  intercept(req: HttpRequest<any>, next: HttpHandler): Observable<HttpEvent<any>> {
    const token = localStorage.getItem('access_token');
    console.log('AuthInterceptor (localStorage):', { url: req.url, token }); // Debug log
    if (token) {
      const authReq = req.clone({
        setHeaders: { Authorization: token }
      });
      return next.handle(authReq);
    }
    return next.handle(req);
  }
}