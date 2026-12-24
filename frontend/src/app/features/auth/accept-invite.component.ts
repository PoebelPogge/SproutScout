import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslocoModule } from '@jsverse/transloco';
import { AuthService } from '../../core/auth.service';

@Component({
  selector: 'app-accept-invite',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    TranslocoModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
  ],
  template: `
    <div class="auth-wrapper">
      <mat-card class="auth-card">
        <h1>{{ 'auth.inviteTitle' | transloco }}</h1>
        @if (error()) {
          <div class="error-banner">{{ error() }}</div>
        }
        <form (ngSubmit)="submit()" #f="ngForm">
          <mat-form-field appearance="outline" class="full-width">
            <mat-label>{{ 'auth.displayName' | transloco }}</mat-label>
            <input matInput name="displayName" [(ngModel)]="displayName" />
          </mat-form-field>
          <mat-form-field appearance="outline" class="full-width">
            <mat-label>{{ 'auth.password' | transloco }}</mat-label>
            <input matInput type="password" name="password" [(ngModel)]="password" required minlength="8" />
          </mat-form-field>
          <button mat-flat-button color="primary" class="full-width" type="submit" [disabled]="loading() || !f.valid">
            {{ 'auth.acceptInviteButton' | transloco }}
          </button>
        </form>
      </mat-card>
    </div>
  `,
  styles: [
    `
      .auth-wrapper {
        min-height: 100vh; display: flex; align-items: center; justify-content: center;
        padding: calc(16px + env(safe-area-inset-top, 0px)) calc(16px + env(safe-area-inset-right, 0px)) calc(16px + env(safe-area-inset-bottom, 0px)) calc(16px + env(safe-area-inset-left, 0px));
      }
      .auth-card { width: 100%; max-width: 400px; padding: 28px; }
      .error-banner { background: rgba(211, 47, 47, 0.14); color: #c62828; padding: 10px 12px; border-radius: 8px; margin-bottom: 16px; }
    `,
  ],
})
export class AcceptInviteComponent {
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  displayName = '';
  password = '';
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  submit() {
    const token = this.route.snapshot.paramMap.get('token') || '';
    this.loading.set(true);
    this.auth.acceptInvite(token, this.password, this.displayName || undefined).subscribe({
      next: () => {
        this.loading.set(false);
        this.router.navigateByUrl('/dashboard');
      },
      error: (err) => {
        this.loading.set(false);
        this.error.set(err?.error?.message || 'Invite invalid or expired');
      },
    });
  }
}
