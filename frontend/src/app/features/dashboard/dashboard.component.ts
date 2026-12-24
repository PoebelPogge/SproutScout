import { CommonModule } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { RouterLink } from '@angular/router';
import { TranslocoModule, TranslocoService } from '@jsverse/transloco';
import { DashboardChildSummaryDto, EventTypeDto } from '@sproutscout/shared';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { EventDialogComponent } from '../events/event-dialog.component';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    TranslocoModule,
    MatCardModule,
    MatButtonModule,
    MatIconModule,
    MatDialogModule,
    MatSnackBarModule,
    MatProgressSpinnerModule,
  ],
  template: `
    <div class="page-container">
      <div class="page-header">
        <div>
          <h1>{{ 'nav.dashboard' | transloco }}</h1>
          <p class="subtitle">{{ 'dashboard.lastOccurred' | transloco }} &amp; {{ 'dashboard.quickLog' | transloco }}</p>
        </div>
        @if (auth.canWrite() && summaries().length > 0) {
          <button mat-flat-button color="primary" (click)="openEventDialog()">
            <mat-icon>add</mat-icon>
            {{ 'dashboard.newEvent' | transloco }}
          </button>
        }
      </div>

      @if (loading()) {
        <div class="center-spin"><mat-spinner diameter="38" /></div>
      } @else if (summaries().length === 0) {
        <mat-card class="empty-card">
          <mat-icon class="empty-icon">child_care</mat-icon>
          <p>{{ 'dashboard.noChildren' | transloco }}</p>
          @if (auth.canWrite()) {
            <a mat-flat-button color="primary" routerLink="/children">
              {{ 'dashboard.addFirstChild' | transloco }}
            </a>
          }
        </mat-card>
      } @else {
        @for (summary of summaries(); track summary.child.id) {
          <section class="child-section">
            <div class="child-banner">
              <span class="child-avatar" [style.background]="summary.child.color">
                {{ summary.child.name.slice(0, 1).toUpperCase() }}
              </span>
              <div>
                <h2>{{ summary.child.name }}</h2>
                <span class="muted age-text">{{ formatAge(summary.child.birthDate) }}</span>
              </div>
              <span class="spacer"></span>
              @if (auth.canWrite()) {
                <button mat-stroked-button (click)="openEventDialog(summary.child.id, undefined, 'ONE_TIME')">
                  <mat-icon>auto_awesome</mat-icon>
                  {{ 'common.oneTime' | transloco }}
                </button>
              }
            </div>

            <div class="card-grid">
              @for (item of summary.recurringItems; track item.eventType.id) {
                <mat-card class="metric-tile">
                  <div class="tile-top">
                    <div class="icon-badge" [style.background]="item.eventType.color + '20'" [style.color]="item.eventType.color">
                      <mat-icon>{{ item.eventType.icon }}</mat-icon>
                    </div>
                    <div class="tile-meta">
                      <div class="tile-title">{{ item.eventType.name }}</div>
                      <div class="tile-time">
                        @if (item.lastEvent) {
                          {{ formatRelative(item.lastEvent.occurredAt) }}
                        } @else {
                          <span class="muted">{{ 'common.never' | transloco }}</span>
                        }
                      </div>
                    </div>
                    <span class="pill">{{ 'dashboard.todayCount' | transloco : { count: item.todayCount } }}</span>
                  </div>

                  @if (auth.canWrite()) {
                    <div class="tile-actions">
                      <button
                        mat-flat-button
                        color="primary"
                        class="quick-btn"
                        (click)="quickLog(summary.child.id, item.eventType)"
                      >
                        <mat-icon>bolt</mat-icon>
                        {{ 'dashboard.quickLog' | transloco }}
                      </button>
                      <button
                        mat-stroked-button
                        class="detail-btn"
                        (click)="openEventDialog(summary.child.id, item.eventType.id, 'RECURRING')"
                        aria-label="Details"
                      >
                        <mat-icon>edit_note</mat-icon>
                      </button>
                    </div>
                  }
                </mat-card>
              }
            </div>

            @if (summary.recentOneTimeEvents.length > 0) {
              <div class="recent-onetime">
                <h3>{{ 'dashboard.recentOneTime' | transloco }}</h3>
                <div class="onetime-chips">
                  @for (ev of summary.recentOneTimeEvents; track ev.id) {
                    <mat-card class="onetime-pill-card">
                      <span class="ot-icon">
                        <mat-icon>{{ ev.eventType?.icon || 'auto_awesome' }}</mat-icon>
                      </span>
                      <div>
                        <strong>{{ ev.title }}</strong>
                        <div class="muted ot-date">{{ ev.occurredAt | date : 'mediumDate' }}</div>
                      </div>
                    </mat-card>
                  }
                </div>
              </div>
            }
          </section>
        }
      }
    </div>
  `,
  styles: [
    `
      .center-spin { display: flex; justify-content: center; padding: 48px; }
      .empty-card { text-align: center; padding: 44px 24px; .empty-icon { font-size: 48px; width: 48px; height: 48px; color: var(--app-primary); } }
      .child-section { margin-bottom: 32px; }
      .child-banner {
        display: flex; align-items: center; gap: 12px; margin-bottom: 14px;
        h2 { margin: 0; font-size: 1.25rem; font-weight: 800; letter-spacing: -0.02em; }
      }
      .child-avatar {
        width: 42px; height: 42px; border-radius: 14px; color: #fff;
        display: inline-flex; align-items: center; justify-content: center; font-weight: 800; font-size: 1.1rem;
      }
      .age-text { font-size: 0.84rem; }
      .metric-tile {
        padding: 16px; display: flex; flex-direction: column; gap: 14px;
        &:hover { box-shadow: var(--app-shadow-md) !important; transform: translateY(-2px); }
      }
      .tile-top { display: flex; align-items: center; gap: 12px; }
      .icon-badge {
        width: 42px; height: 42px; border-radius: 13px;
        display: flex; align-items: center; justify-content: center; flex-shrink: 0;
      }
      .tile-meta { flex: 1; min-width: 0; }
      .tile-title { font-weight: 700; font-size: 0.92rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .tile-time { font-size: 0.82rem; font-weight: 600; color: var(--app-primary); margin-top: 2px; }
      .tile-actions { display: flex; align-items: center; gap: 8px; }
      .quick-btn { flex: 1; }
      .detail-btn { min-width: 44px !important; padding: 0 10px !important; }
      .recent-onetime {
        margin-top: 16px;
        h3 { margin: 0 0 10px; font-size: 0.88rem; font-weight: 700; color: var(--app-muted); text-transform: uppercase; letter-spacing: 0.04em; }
      }
      .onetime-chips { display: flex; flex-wrap: wrap; gap: 10px; }
      .onetime-pill-card {
        display: flex; flex-direction: row; align-items: center; gap: 10px;
        padding: 10px 14px; font-size: 0.86rem;
        border-left: 3px solid var(--app-accent) !important;
      }
      .ot-icon {
        width: 32px; height: 32px; border-radius: 10px;
        background: var(--app-accent-soft); color: var(--app-accent);
        display: inline-flex; align-items: center; justify-content: center;
        mat-icon { font-size: 18px; width: 18px; height: 18px; }
      }
      .ot-date { font-size: 0.76rem; }
    `,
  ],
})
export class DashboardComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly api = inject(ApiService);
  private readonly dialog = inject(MatDialog);
  private readonly snack = inject(MatSnackBar);
  private readonly transloco = inject(TranslocoService);

  readonly loading = signal(true);
  readonly summaries = signal<DashboardChildSummaryDto[]>([]);

  async ngOnInit() {
    await this.load();
  }

  async load() {
    this.loading.set(true);
    try {
      const data = await firstValueFrom(this.api.getDashboard());
      this.summaries.set(data);
    } finally {
      this.loading.set(false);
    }
  }

  async quickLog(childId: string, eventType: EventTypeDto) {
    try {
      await firstValueFrom(
        this.api.createEvents({
          childIds: [childId],
          eventTypeId: eventType.id,
          kind: eventType.kind,
          title: eventType.name,
          occurredAt: new Date().toISOString(),
        }),
      );
      this.snack.open(this.transloco.translate('dashboard.loggedSuccess'), 'OK', { duration: 2200 });
      await this.load();
    } catch (err: any) {
      this.snack.open(err?.error?.message || 'Error', 'OK', { duration: 3500 });
    }
  }

  openEventDialog(
    preselectedChildId?: string,
    preselectedEventTypeId?: string,
    preselectedKind?: 'ONE_TIME' | 'RECURRING',
  ) {
    const ref = this.dialog.open(EventDialogComponent, {
      data: {
        mode: 'create',
        preselectedChildId,
        preselectedEventTypeId,
        preselectedKind,
      },
      maxWidth: '95vw',
    });
    ref.afterClosed().subscribe((saved) => {
      if (saved) this.load();
    });
  }

  formatRelative(iso: string): string {
    const diffMs = Date.now() - new Date(iso).getTime();
    const mins = Math.max(0, Math.floor(diffMs / 60000));
    const isDe = this.transloco.getActiveLang() === 'de';
    if (mins < 1) return isDe ? 'gerade eben' : 'just now';
    if (mins < 60) return isDe ? `vor ${mins} Min.` : `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) {
      const rem = mins % 60;
      return isDe ? `vor ${hours} Std. ${rem} Min.` : `${hours}h ${rem}m ago`;
    }
    const days = Math.floor(hours / 24);
    return isDe ? `vor ${days} Tagen` : `${days}d ago`;
  }

  formatAge(birthIso: string): string {
    const birth = new Date(birthIso);
    const now = new Date();
    const totalMonths =
      (now.getFullYear() - birth.getFullYear()) * 12 + (now.getMonth() - birth.getMonth());
    const isDe = this.transloco.getActiveLang() === 'de';
    if (totalMonths < 24) {
      return isDe ? `${Math.max(0, totalMonths)} Monate` : `${Math.max(0, totalMonths)} mo`;
    }
    const years = Math.floor(totalMonths / 12);
    const remMonths = totalMonths % 12;
    return isDe ? `${years} J. ${remMonths} M.` : `${years}y ${remMonths}m`;
  }
}
