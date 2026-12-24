import { CommonModule } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDividerModule } from '@angular/material/divider';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslocoModule } from '@jsverse/transloco';
import { AuthService } from '../../core/auth.service';

@Component({
  selector: 'app-login',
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
    MatDividerModule,
  ],
  template: `
    <div class="auth-wrapper">
      <mat-card class="auth-card">
        <div class="auth-header">
          <div class="brand-badge">
            <mat-icon>eco</mat-icon>
          </div>
          <h1>SproutScout</h1>
          <p class="muted">{{ 'app.tagline' | transloco }}</p>
        </div>

        @if (errorKey()) {
          <div class="error-banner">{{ errorKey()! | transloco }}</div>
        } @else if (rawError()) {
          <div class="error-banner">{{ rawError() }}</div>
        }

        <form (ngSubmit)="submit()" #f="ngForm" class="auth-form">
          <mat-form-field appearance="outline" class="full-width">
            <mat-label>{{ 'auth.email' | transloco }}</mat-label>
            <input matInput type="email" name="email" [(ngModel)]="email" required />
          </mat-form-field>

          <mat-form-field appearance="outline" class="full-width">
            <mat-label>{{ 'auth.password' | transloco }}</mat-label>
            <input matInput type="password" name="password" [(ngModel)]="password" required />
          </mat-form-field>

          <button
            mat-flat-button
            color="primary"
            class="full-width submit-btn"
            type="submit"
            [disabled]="loading() || !f.valid"
          >
            {{ 'auth.loginButton' | transloco }}
          </button>
        </form>

        @if (auth.config()?.oidcEnabled) {
          <div class="divider-row">
            <mat-divider />
            <span class="muted">{{ 'auth.or' | transloco }}</span>
            <mat-divider />
          </div>

          <button mat-stroked-button class="full-width submit-btn" (click)="auth.startOidcLogin()">
            <mat-icon>vpn_key</mat-icon>
            {{ 'auth.oidcButton' | transloco : { provider: auth.config()?.oidcDisplayName } }}
          </button>
        }
      </mat-card>
    </div>
  `,
  styles: [
    `
      .auth-wrapper {
        min-height: 100vh;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: calc(20px + env(safe-area-inset-top, 0px)) calc(20px + env(safe-area-inset-right, 0px)) calc(20px + env(safe-area-inset-bottom, 0px)) calc(20px + env(safe-area-inset-left, 0px));
        background:
          radial-gradient(circle at 15% 15%, rgba(0, 172, 193, 0.16), transparent 45%),
          radial-gradient(circle at 85% 85%, rgba(245, 124, 0, 0.14), transparent 45%),
          var(--app-surface);
      }
      .auth-card {
        width: 100%;
        max-width: 410px;
        padding: 34px 30px;
        box-shadow: var(--app-shadow-md) !important;
      }
      .auth-header {
        text-align: center;
        margin-bottom: 24px;
        h1 { margin: 14px 0 4px; font-size: 1.6rem; font-weight: 800; letter-spacing: -0.03em; }
        p { margin: 0; font-size: 0.88rem; }
      }
      .brand-badge {
        width: 56px; height: 56px; border-radius: 18px;
        margin: 0 auto;
        background: var(--app-gradient);
        color: #fff;
        display: flex; align-items: center; justify-content: center;
        box-shadow: 0 10px 24px rgba(0, 131, 143, 0.3);
        mat-icon { font-size: 30px; width: 30px; height: 30px; }
      }
      .auth-form { display: flex; flex-direction: column; gap: 6px; }
      .submit-btn { height: 44px; font-size: 0.95rem; }
      .divider-row {
        display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 12px; margin: 20px 0;
        font-size: 0.82rem;
      }
      .error-banner {
        background: rgba(211, 47, 47, 0.12);
        color: #d32f2f;
        padding: 10px 14px;
        border-radius: 12px;
        margin-bottom: 16px;
        font-size: 0.86rem;
        font-weight: 500;
      }
    `,
  ],
})
export class LoginComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  email = '';
  password = '';
  readonly loading = signal(false);
  readonly errorKey = signal<string | null>(null);
  readonly rawError = signal<string | null>(null);

  async ngOnInit() {
    await this.auth.ensureInitialized();
    if (this.auth.config()?.setupRequired) {
      await this.router.navigateByUrl('/setup');
      return;
    }
    if (this.auth.isAuthenticated()) {
      await this.router.navigateByUrl('/dashboard');
      return;
    }
    const authError = this.route.snapshot.queryParamMap.get('authError');
    if (authError === 'oidc_not_approved') {
      this.errorKey.set('auth.oidcNotApproved');
    } else if (authError) {
      this.errorKey.set('auth.oidcFailed');
    }
  }

  submit() {
    this.loading.set(true);
    this.errorKey.set(null);
    this.rawError.set(null);
    this.auth.loginLocal(this.email, this.password).subscribe({
      next: () => {
        this.loading.set(false);
        this.router.navigateByUrl('/dashboard');
      },
      error: (err) => {
        this.loading.set(false);
        this.rawError.set(err?.error?.message || 'Login failed');
      },
    });
  }
}
