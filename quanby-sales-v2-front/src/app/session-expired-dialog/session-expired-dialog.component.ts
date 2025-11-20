import { Component } from '@angular/core';
import { MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatDialogModule } from '@angular/material/dialog';

@Component({
  selector: 'app-session-expired-dialog',
  standalone: true,
  imports: [MatDialogModule, MatButtonModule],
  template: `
    <div class="shadcn-expired-card">
      <div class="expired-icon">
        <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="#0891b2" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="12" cy="12" r="10" fill="#e0f2fe"/>
          <path d="M12 6v6l3 3" stroke="#0891b2"/>
        </svg>
      </div>
      <h2 class="expired-title">Session Expired</h2>
      <p class="expired-message">Your session has expired due to inactivity.</p>
      <button mat-raised-button color="primary" class="expired-btn" (click)="closeDialog()">Back to Login</button>
    </div>
  `,
  styles: [`
    .shadcn-expired-card {
      background: #f8fafc;
      border-radius: 16px;
      border: 1.5px solid #e4e4e7;
      box-shadow: 0 2px 12px rgba(36, 39, 112, 0.06);
      padding: 36px 32px 28px 32px;
      max-width: 340px;
      margin: 0 auto;
      text-align: center;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 18px;
    }
    .expired-icon {
      display: flex;
      align-items: center;
      justify-content: center;
      margin-bottom: 2px;
    }
    .expired-title {
      font-size: 1.35rem;
      font-weight: 600;
      color: #18181b;
      margin: 0 0 2px 0;
      letter-spacing: -0.01em;
    }
    .expired-message {
      color: #64748b;
      font-size: 1rem;
      margin: 0 0 10px 0;
    }
    .expired-btn {
      margin-top: 8px;
      border-radius: 999px;
      font-weight: 600;
      font-size: 1rem;
      padding: 12px 0;
      width: 100%;
      background: #0891b2;
      color: #fff;
      box-shadow: none;
      transition: background 0.18s;
    }
    .expired-btn:hover, .expired-btn:focus {
      background: #0e7490;
      color: #fff;
    }
    @media (max-width: 480px) {
      .shadcn-expired-card {
        padding: 24px 8px 18px 8px;
        max-width: 98vw;
      }
      .expired-btn {
        font-size: 0.98rem;
        padding: 11px 0;
      }
    }
    /* Dark mode styles */
    :host-context([data-theme="dark"]) .shadcn-expired-card {
      background: #181f2a;
      border-color: #334155;
      box-shadow: 0 2px 12px rgba(36, 39, 112, 0.18);
    }
    :host-context([data-theme="dark"]) .expired-title {
      color: #f1f5f9;
    }
    :host-context([data-theme="dark"]) .expired-message {
      color: #94a3b8;
    }
    :host-context([data-theme="dark"]) .expired-btn {
      background: #0891b2;
      color: #fff;
    }
    :host-context([data-theme="dark"]) .expired-btn:hover,
    :host-context([data-theme="dark"]) .expired-btn:focus {
      background: #0e7490;
      color: #fff;
    }
    :host-context([data-theme="dark"]) .expired-icon svg circle {
      fill: #334155;
    }
  `]
})
export class SessionExpiredDialogComponent {
  constructor(private dialogRef: MatDialogRef<SessionExpiredDialogComponent>) {}
  closeDialog() {
    this.dialogRef.close();
  }
} 