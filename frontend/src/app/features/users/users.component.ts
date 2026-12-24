import { CommonModule } from '@angular/common';
import { Component, inject, input, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { TranslocoModule, TranslocoService } from '@jsverse/transloco';
import { InviteDto, UserDto, UserRole } from '@sproutscout/shared';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';

@Component({
  selector: 'app-users',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    TranslocoModule,
    MatCardModule,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatSlideToggleModule,
    MatSnackBarModule,
  ],
  template: `
    <div [class.page-container]="!embedded()">
      @if (!embedded()) {
        <div class="page-header">
          <h1>{{ 'users.title' | transloco }}</h1>
        </div>
      }

      <div class="forms-grid">
        <mat-card class="form-card">
          <h3>{{ 'users.addUser' | transloco }}</h3>
          <mat-form-field appearance="outline" class="full-width">
            <mat-label>{{ 'auth.displayName' | transloco }}</mat-label>
            <input matInput [(ngModel)]="uName" />
          </mat-form-field>
          <mat-form-field appearance="outline" class="full-width">
            <mat-label>{{ 'auth.email' | transloco }}</mat-label>
            <input matInput type="email" [(ngModel)]="uEmail" />
          </mat-form-field>
          <mat-form-field appearance="outline" class="full-width">
            <mat-label>{{ 'users.role' | transloco }}</mat-label>
            <mat-select [(ngModel)]="uRole">
              <mat-option value="PARENT">PARENT</mat-option>
              <mat-option value="VIEWER">VIEWER</mat-option>
              <mat-option value="ADMIN">ADMIN</mat-option>
            </mat-select>
          </mat-form-field>
          <mat-form-field appearance="outline" class="full-width">
            <mat-label>{{ 'auth.password' | transloco }} (optional für OIDC-only)</mat-label>
            <input matInput type="password" [(ngModel)]="uPassword" />
          </mat-form-field>
          <button mat-flat-button color="primary" (click)="createUser()" [disabled]="!uName.trim() || !uEmail.trim()">
            {{ 'users.addUser' | transloco }}
          </button>
        </mat-card>

        <mat-card class="form-card">
          <h3>{{ 'users.createInvite' | transloco }}</h3>
          <mat-form-field appearance="outline" class="full-width">
            <mat-label>{{ 'auth.displayName' | transloco }}</mat-label>
            <input matInput [(ngModel)]="iName" />
          </mat-form-field>
          <mat-form-field appearance="outline" class="full-width">
            <mat-label>{{ 'auth.email' | transloco }}</mat-label>
            <input matInput type="email" [(ngModel)]="iEmail" />
          </mat-form-field>
          <mat-form-field appearance="outline" class="full-width">
            <mat-label>{{ 'users.role' | transloco }}</mat-label>
            <mat-select [(ngModel)]="iRole">
              <mat-option value="PARENT">PARENT</mat-option>
              <mat-option value="VIEWER">VIEWER</mat-option>
              <mat-option value="ADMIN">ADMIN</mat-option>
            </mat-select>
          </mat-form-field>
          <button mat-flat-button color="primary" (click)="createInvite()" [disabled]="!iName.trim() || !iEmail.trim()">
            {{ 'users.createInvite' | transloco }}
          </button>
        </mat-card>
      </div>

      <div class="list-section">
        @for (u of users(); track u.id) {
          <mat-card class="item-card">
            <div class="row">
              <div class="info">
                <strong>{{ u.displayName }}</strong>
                <span class="pill">{{ u.role }}</span>
                @if (u.oidcLinked) {
                  <span class="pill">{{ 'users.oidcLinked' | transloco }}</span>
                }
                @if (u.hasPassword) {
                  <span class="pill">{{ 'users.localPassword' | transloco }}</span>
                }
                <div class="muted">{{ u.email }}</div>
              </div>
              @if (u.id !== auth.user()?.id) {
                <mat-slide-toggle [checked]="u.active" (change)="toggleActive(u, $event.checked)">
                  {{ 'users.active' | transloco }}
                </mat-slide-toggle>
                <button mat-icon-button color="warn" (click)="deleteUser(u)">
                  <mat-icon>delete</mat-icon>
                </button>
              }
            </div>
          </mat-card>
        }
      </div>

      @if (invites().length > 0) {
        <h3>{{ 'users.invitesTitle' | transloco }}</h3>
        <div class="list-section">
          @for (inv of invites(); track inv.id) {
            <mat-card class="item-card">
              <div class="row">
                <div class="info">
                  <strong>{{ inv.displayName }}</strong> ({{ inv.email }})
                  <span class="pill">{{ inv.role }}</span>
                  <div class="muted">
                    Expires: {{ inv.expiresAt | date : 'medium' }}
                    @if (inv.acceptedAt) { · Accepted }
                  </div>
                </div>
                @if (!inv.acceptedAt) {
                  <button mat-stroked-button (click)="copyInvite(inv)">
                    <mat-icon>content_copy</mat-icon>
                    {{ 'users.copyInviteLink' | transloco }}
                  </button>
                }
                <button mat-icon-button color="warn" (click)="deleteInvite(inv)">
                  <mat-icon>delete</mat-icon>
                </button>
              </div>
            </mat-card>
          }
        </div>
      }
    </div>
  `,
  styles: [
    `
      .forms-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(290px, 1fr)); gap: 16px; margin-bottom: 20px; }
      .form-card { padding: 16px; h3 { margin: 0 0 12px; } }
      .list-section { display: flex; flex-direction: column; gap: 10px; margin-bottom: 20px; }
      .item-card { padding: 14px; }
      .row { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
      .info { flex: 1; display: flex; flex-wrap: wrap; align-items: center; gap: 6px; .muted { width: 100%; font-size: 0.85rem; } }
    `,
  ],
})
export class UsersComponent implements OnInit {
  readonly embedded = input(false);
  readonly auth = inject(AuthService);
  private readonly api = inject(ApiService);
  private readonly snack = inject(MatSnackBar);
  private readonly transloco = inject(TranslocoService);

  readonly users = signal<UserDto[]>([]);
  readonly invites = signal<InviteDto[]>([]);

  uName = '';
  uEmail = '';
  uRole: UserRole = 'PARENT';
  uPassword = '';

  iName = '';
  iEmail = '';
  iRole: UserRole = 'PARENT';

  async ngOnInit() {
    await this.load();
  }

  async load() {
    const [u, inv] = await Promise.all([
      firstValueFrom(this.api.getUsers()),
      firstValueFrom(this.api.getInvites()),
    ]);
    this.users.set(u);
    this.invites.set(inv);
  }

  async createUser() {
    try {
      await firstValueFrom(
        this.api.createUser({
          displayName: this.uName.trim(),
          email: this.uEmail.trim(),
          role: this.uRole,
          ...(this.uPassword ? { password: this.uPassword } : {}),
        }),
      );
      this.uName = '';
      this.uEmail = '';
      this.uPassword = '';
      await this.load();
    } catch (err: any) {
      this.snack.open(err?.error?.message || 'Error', 'OK', { duration: 3500 });
    }
  }

  async createInvite() {
    try {
      const inv = await firstValueFrom(
        this.api.createInvite({
          displayName: this.iName.trim(),
          email: this.iEmail.trim(),
          role: this.iRole,
        }),
      );
      this.iName = '';
      this.iEmail = '';
      await this.load();
      this.copyInvite(inv);
    } catch (err: any) {
      this.snack.open(err?.error?.message || 'Error', 'OK', { duration: 3500 });
    }
  }

  copyInvite(inv: InviteDto) {
    const url = `${window.location.origin}/invite/${inv.token}`;
    navigator.clipboard?.writeText(url);
    this.snack.open(this.transloco.translate('users.inviteCopied'), 'OK', { duration: 3000 });
  }

  async toggleActive(u: UserDto, active: boolean) {
    await firstValueFrom(this.api.updateUser(u.id, { active }));
    await this.load();
  }

  async deleteUser(u: UserDto) {
    if (!confirm(`Delete user ${u.displayName}?`)) return;
    await firstValueFrom(this.api.deleteUser(u.id));
    await this.load();
  }

  async deleteInvite(inv: InviteDto) {
    await firstValueFrom(this.api.deleteInvite(inv.id));
    await this.load();
  }
}
