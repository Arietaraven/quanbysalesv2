import { Injectable, NgZone } from '@angular/core';
import { Router } from '@angular/router';
import { Subject, Subscription } from 'rxjs';
import { MatDialog } from '@angular/material/dialog';
import { SessionExpiredDialogComponent } from '../session-expired-dialog/session-expired-dialog.component';

@Injectable({ providedIn: 'root' })
export class SessionTimeoutService {
  private timeoutDuration = 30 * 60 * 1000; // 30 minutes
  private warningDuration = 1 * 60 * 1000; // 1 minute before logout (optional)
  private timer: any = null;
  private warningTimer: any = null;
  private activityEvents = ['mousemove', 'keydown', 'click', 'scroll', 'touchstart'];
  private subscriptions: Subscription[] = [];
  public onTimeout$ = new Subject<void>();
  public onWarning$ = new Subject<void>();

  constructor(private router: Router, private ngZone: NgZone, private dialog: MatDialog) {}

  /** Call this once in your AppComponent or main layout to start tracking */
  start(timeoutMs?: number) {
    if (timeoutMs) this.timeoutDuration = timeoutMs;
    this.clear();
    this.addListeners();
    this.resetTimer();
  }

  /** Remove all listeners and timers */
  clear() {
    this.activityEvents.forEach(event => window.removeEventListener(event, this.activityHandler, true));
    if (this.timer) clearTimeout(this.timer);
    if (this.warningTimer) clearTimeout(this.warningTimer);
  }

  /** Manually reset the timer (can be called from anywhere) */
  resetTimer = () => {
    if (this.timer) clearTimeout(this.timer);
    if (this.warningTimer) clearTimeout(this.warningTimer);
    // Optional: emit warning before logout
    this.warningTimer = setTimeout(() => {
      this.onWarning$.next();
    }, this.timeoutDuration - this.warningDuration);
    this.timer = setTimeout(() => {
      this.handleTimeout();
    }, this.timeoutDuration);
  };

  private addListeners() {
    this.activityEvents.forEach(event => window.addEventListener(event, this.activityHandler, true));
  }

  private activityHandler = () => {
    this.ngZone.run(() => {
      this.resetTimer();
    });
  };

  private handleTimeout() {
    this.onTimeout$.next();
    // Open session expired dialog
    const dialogRef = this.dialog.open(SessionExpiredDialogComponent, {
      width: '340px',
      disableClose: true
    });
    dialogRef.afterClosed().subscribe(() => {
      localStorage.clear();
      this.router.navigate(['/login']);
    });
  }
}

/**
 * Usage (in AppComponent or main layout):
 * constructor(private sessionTimeout: SessionTimeoutService) {
 *   this.sessionTimeout.start(15 * 60 * 1000); // 15 min
 *   this.sessionTimeout.onWarning$.subscribe(() => { ... }); // Optional: show warning dialog
 *   this.sessionTimeout.onTimeout$.subscribe(() => { ... }); // Optional: custom logout logic
 * }
 */ 