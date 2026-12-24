import { CommonModule } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { Router } from '@angular/router';
import { TranslocoModule } from '@jsverse/transloco';
import { AuthService } from '../../core/auth.service';

@Component({
  selector: 'app-setup',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    TranslocoModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatIconModule,
  ],
  template: `
    <div class="auth-wrapper">
      <mat-card class="auth-card">
        <div class="auth-header">
          <div class="brand-badge">
            <mat-icon>eco</mat-icon>
          </div>
          <h1>{{ 'auth.setupTitle' | transloco }}</h1>
          <p class="muted">{{ 'auth.setupSubtitle' | transloco }}</p>
        </div>

        @if (error()) {
          <div class="error-banner">{{ error() }}</div>
        }

        <form (ngSubmit)="submit()" #f="ngForm" class="auth-form">
          <mat-form-field appearance="outline" class="full-width">
            <mat-label>{{ 'auth.displayName' | transloco }}</mat-label>
            <input matInput name="displayName" [(ngModel)]="displayName" required minlength="2" />
          </mat-form-field>

          <mat-form-field appearance="outline" class="full-width">
            <mat-label>{{ 'auth.email' | transloco }}</mat-label>
            <input matInput type="email" name="email" [(ngModel)]="email" required />
          </mat-form-field>

          <mat-form-field appearance="outline" class="full-width">
            <mat-label>{{ 'auth.password' | transloco }}</mat-label>
            <input matInput type="password" name="password" [(ngModel)]="password" required minlength="8" />
          </mat-form-field>

          <button mat-flat-button color="primary" class="full-width submit-btn" type="submit" [disabled]="loading() || !f.valid">
            {{ 'auth.setupButton' | transloco }}
          </button>
        </form>
      </mat-card>
    </div>
  `,
  styles: [
    `
      .auth-wrapper {
        min-height: 100vh; display: flex; align-items: center; justify-content: center;
        padding: calc(20px + env(safe-area-inset-top, 0px)) calc(20px + env(safe-area-inset-right, 0px)) calc(20px + env(safe-area-inset-bottom, 0px)) calc(20px + env(safe-area-inset-left, 0px));
        background:
          radial-gradient(circle at 15% 15%, rgba(0, 172, 193, 0.16), transparent 45%),
          radial-gradient(circle at 85% 85%, rgba(245, 124, 0, 0.14), transparent 45%),
          var(--app-surface);
      }
      .auth-card { width: 100%; max-width: 430px; padding: 34px 30px; box-shadow: var(--app-shadow-md) !important; }
      .auth-header { text-align: center; margin-bottom: 24px; h1 { margin: 14px 0 6px; font-size: 1.45rem; font-weight: 800; letter-spacing: -0.02em; } p { margin: 0; font-size: 0.88rem; } }
      .brand-badge {
        width: 56px; height: 56px; border-radius: 18px; margin: 0 auto;
        background: var(--app-gradient); color: #fff; display: flex; align-items: center; justify-content: center;
        box-shadow: 0 10px 24px rgba(0, 131, 143, 0.3);
        mat-icon { font-size: 30px; width: 30px; height: 30px; }
      }
      .auth-form { display: flex; flex-direction: column; gap: 6px; }
      .submit-btn { height: 44px; font-size: 0.95rem; }
      .error-banner { background: rgba(211, 47, 47, 0.12); color: #d32f2f; padding: 10px 14px; border-radius: 12px; margin-bottom: 16px; }
    `,
  ],
})
export class SetupComponent implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  displayName = '';
  email = '';
  password = '';
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  async ngOnInit() {
    await this.auth.ensureInitialized();
    if (!this.auth.config()?.setupRequired) {
      await this.router.navigateByUrl('/login');
    }
  }

  submit() {
    this.loading.set(true);
    this.error.set(null);
    this.auth.setupAdmin(this.email, this.displayName, this.password).subscribe({
      next: () => {
        this.loading.set(false);
        this.router.navigateByUrl('/dashboard');
      },
      error: (err) => {
        this.loading.set(false);
        this.error.set(err?.error?.message || 'Setup failed');
      },
    });
  }
}
