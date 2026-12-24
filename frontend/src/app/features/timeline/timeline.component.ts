import { CommonModule } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatMenuModule } from '@angular/material/menu';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { RouterLink } from '@angular/router';
import { TranslocoModule, TranslocoService } from '@jsverse/transloco';
import { ChildDto, EventDto, EventKind, EventTypeDto } from '@sproutscout/shared';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { EventDialogComponent } from '../events/event-dialog.component';

interface TimelineDayGroup {
  dateKey: string;
  label: string;
  events: EventDto[];
}

@Component({
  selector: 'app-timeline',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    TranslocoModule,
    MatCardModule,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatMenuModule,
    MatPaginatorModule,
    MatDialogModule,
    MatSnackBarModule,
    MatProgressSpinnerModule,
    MatTooltipModule,
  ],
  template: `
    <div class="page-container">
      <!-- Header -->
      <div class="page-header">
        <div>
          <h1>{{ 'timeline.title' | transloco }}</h1>
          <p class="subtitle">{{ 'timeline.subtitle' | transloco }}</p>
        </div>

        <div class="header-actions">
          <button mat-stroked-button [matMenuTriggerFor]="exportMenu">
            <mat-icon>download</mat-icon>
            {{ 'timeline.export' | transloco }}
          </button>
          <mat-menu #exportMenu="matMenu">
            <a mat-menu-item [href]="exportUrl('csv')" target="_blank">
              <mat-icon>table_chart</mat-icon>
              <span>{{ 'timeline.exportCsv' | transloco }}</span>
            </a>
            <a mat-menu-item [href]="exportUrl('json')" target="_blank">
              <mat-icon>data_object</mat-icon>
              <span>{{ 'timeline.exportJson' | transloco }}</span>
            </a>
          </mat-menu>
        </div>
      </div>

      <!-- Empty onboarding if no children yet -->
      @if (!loading() && children().length === 0) {
        <mat-card class="hero-empty">
          <div class="empty-badge">
            <mat-icon>child_care</mat-icon>
          </div>
          <h2>{{ 'dashboard.noChildren' | transloco }}</h2>
          @if (auth.canWrite()) {
            <a mat-flat-button color="primary" routerLink="/children">
              <mat-icon>add</mat-icon>
              {{ 'dashboard.addFirstChild' | transloco }}
            </a>
          }
        </mat-card>
      } @else {
        <!-- Child Switcher Pills -->
        @if (children().length > 0) {
          <div class="child-pills-row">
            <button
              type="button"
              class="child-pill"
              [class.selected]="childId === ''"
              (click)="selectChild('')"
            >
              <mat-icon>diversity_1</mat-icon>
              <span>{{ 'common.all' | transloco }}</span>
            </button>
            @for (c of children(); track c.id) {
              <button
                type="button"
                class="child-pill"
                [class.selected]="childId === c.id"
                (click)="selectChild(c.id)"
              >
                <span class="child-dot" [style.background]="c.color"></span>
                <span>{{ c.name }}</span>
              </button>
            }
          </div>
        }

        <!-- Sleek 1-Tap Quick-Log Bar -->
        @if (auth.canWrite() && recurringTypes().length > 0) {
          <div class="quicklog-strip">
            @for (et of recurringTypes(); track et.id) {
              <button
                type="button"
                class="quicklog-chip"
                (click)="quickLog(et)"
                [matTooltip]="et.name"
              >
                <span class="ql-icon" [style.background]="et.color + '20'" [style.color]="et.color">
                  <mat-icon>{{ et.icon }}</mat-icon>
                </span>
                <span class="ql-label">{{ et.name }}</span>
                <mat-icon class="ql-bolt">bolt</mat-icon>
              </button>
            }
            <button
              type="button"
              class="quicklog-chip milestone-chip"
              (click)="openCreate('ONE_TIME')"
            >
              <span class="ql-icon milestone-icon">
                <mat-icon>auto_awesome</mat-icon>
              </span>
              <span class="ql-label">{{ 'common.oneTime' | transloco }}</span>
            </button>
          </div>
        }

        <!-- Compact Search & Segmented Filter Toolbar -->
        <div class="toolbar-row">
          <div class="search-box">
            <mat-icon class="search-icon">search</mat-icon>
            <input
              type="text"
              [(ngModel)]="search"
              (keyup.enter)="applyFilters()"
              [placeholder]="'timeline.search' | transloco"
            />
            @if (search) {
              <button type="button" class="clear-btn" (click)="search = ''; applyFilters()">
                <mat-icon>close</mat-icon>
              </button>
            }
          </div>

          <div class="segmented">
            <button type="button" [class.active]="kind === ''" (click)="setKind('')">
              {{ 'common.all' | transloco }}
            </button>
            <button type="button" [class.active]="kind === 'RECURRING'" (click)="setKind('RECURRING')">
              {{ 'common.recurring' | transloco }}
            </button>
            <button type="button" [class.active]="kind === 'ONE_TIME'" (click)="setKind('ONE_TIME')">
              {{ 'common.oneTime' | transloco }}
            </button>
          </div>

          <button
            mat-stroked-button
            type="button"
            class="filter-toggle"
            [class.has-filters]="hasAdvancedFilters()"
            (click)="showFilters.set(!showFilters())"
          >
            <mat-icon>tune</mat-icon>
            {{ 'timeline.filters' | transloco }}
          </button>
        </div>

        <!-- Expandable Advanced Filters -->
        @if (showFilters()) {
          <mat-card class="advanced-filters">
            <div class="adv-grid">
              <mat-form-field appearance="outline" subscriptSizing="dynamic">
                <mat-label>{{ 'timeline.eventType' | transloco }}</mat-label>
                <mat-select [(ngModel)]="eventTypeId" (ngModelChange)="applyFilters()">
                  <mat-option value="">{{ 'common.all' | transloco }}</mat-option>
                  @for (et of eventTypes(); track et.id) {
                    <mat-option [value]="et.id">{{ et.name }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>

              <mat-form-field appearance="outline" subscriptSizing="dynamic">
                <mat-label>{{ 'timeline.from' | transloco }}</mat-label>
                <input matInput type="date" [(ngModel)]="fromDate" (change)="applyFilters()" />
              </mat-form-field>

              <mat-form-field appearance="outline" subscriptSizing="dynamic">
                <mat-label>{{ 'timeline.to' | transloco }}</mat-label>
                <input matInput type="date" [(ngModel)]="toDate" (change)="applyFilters()" />
              </mat-form-field>

              @if (hasAdvancedFilters()) {
                <button mat-button type="button" (click)="clearAdvancedFilters()">
                  <mat-icon>restart_alt</mat-icon>
                  Reset
                </button>
              }
            </div>
          </mat-card>
        }

        <!-- Vertical Grouped Timeline -->
        @if (loading()) {
          <div class="loading-box"><mat-spinner diameter="36" /></div>
        } @else if (dayGroups().length === 0) {
          <mat-card class="empty-state">
            <mat-icon class="empty-ic">history_toggle_off</mat-icon>
            <p class="muted">{{ 'timeline.empty' | transloco }}</p>
            @if (auth.canWrite()) {
              <button mat-flat-button color="primary" (click)="openCreate()">
                <mat-icon>add</mat-icon>
                {{ 'dashboard.newEvent' | transloco }}
              </button>
            }
          </mat-card>
        } @else {
          <div class="timeline-feed">
            @for (group of dayGroups(); track group.dateKey) {
              <section class="day-group">
                <div class="day-header">
                  <span class="day-label">{{ group.label }}</span>
                  <span class="day-count">{{ group.events.length }}</span>
                </div>

                <div class="day-rail">
                  @for (ev of group.events; track ev.id) {
                    <div class="timeline-entry" [class.is-milestone]="ev.kind === 'ONE_TIME'">
                      <div class="time-col">
                        <span class="time-text">{{ ev.occurredAt | date : 'HH:mm' }}</span>
                      </div>

                      <div class="rail-col">
                        <div
                          class="node-dot"
                          [style.background]="ev.eventType?.color || (ev.kind === 'ONE_TIME' ? '#f57c00' : '#00838f')"
                        >
                          <mat-icon>{{ ev.eventType?.icon || (ev.kind === 'ONE_TIME' ? 'auto_awesome' : 'event') }}</mat-icon>
                        </div>
                        <div class="rail-line"></div>
                      </div>

                      <mat-card class="entry-card" [class.milestone-card]="ev.kind === 'ONE_TIME'">
                        <div class="entry-top">
                          <div class="entry-heading">
                            <span class="entry-title">{{ ev.title }}</span>
                            <div class="entry-badges">
                              @if (ev.child && !childId) {
                                <span class="child-tag">
                                  <span class="child-dot small" [style.background]="ev.child.color"></span>
                                  {{ ev.child.name }}
                                </span>
                              }
                              @if (ev.kind === 'ONE_TIME') {
                                <span class="pill pill-accent">
                                  <mat-icon class="mini-ic">auto_awesome</mat-icon>
                                  {{ 'common.oneTime' | transloco }}
                                </span>
                              }
                              @if (ev.source === 'HOME_ASSISTANT') {
                                <span class="pill ha-badge">
                                  <mat-icon class="mini-ic">home</mat-icon>
                                  Home Assistant
                                </span>
                              }
                            </div>
                          </div>

                          @if (auth.canWrite()) {
                            <div class="entry-actions">
                              <button mat-icon-button (click)="openEdit(ev)" [matTooltip]="'common.edit' | transloco">
                                <mat-icon>edit</mat-icon>
                              </button>
                              <button mat-icon-button color="warn" (click)="deleteEvent(ev)" [matTooltip]="'common.delete' | transloco">
                                <mat-icon>delete_outline</mat-icon>
                              </button>
                            </div>
                          }
                        </div>

                        @if (ev.durationMinutes || fieldEntries(ev).length > 0) {
                          <div class="metric-chips">
                            @if (ev.durationMinutes) {
                              <span class="metric-chip">
                                <mat-icon class="mini-ic">schedule</mat-icon>
                                {{ ev.durationMinutes }} {{ 'common.minutes' | transloco }}
                              </span>
                            }
                            @for (entry of fieldEntries(ev); track entry.label) {
                              <span class="metric-chip">
                                <span class="muted">{{ entry.label }}:</span>
                                <strong>{{ entry.value }}</strong>
                              </span>
                            }
                          </div>
                        }

                        @if (ev.notes) {
                          <p class="entry-notes">{{ ev.notes }}</p>
                        }

                        @if (ev.photos.length > 0) {
                          <div class="photo-strip">
                            @for (p of ev.photos; track p.id) {
                              <a [href]="api.photoUrl(p.id, false)" target="_blank" rel="noopener" class="photo-link">
                                <img [src]="api.photoUrl(p.id, true)" [alt]="p.originalName" loading="lazy" />
                              </a>
                            }
                          </div>
                        }

                        @if (ev.createdBy) {
                          <div class="entry-footer muted">
                            {{ 'timeline.recordedBy' | transloco : { name: ev.createdBy.displayName } }}
                          </div>
                        }
                      </mat-card>
                    </div>
                  }
                </div>
              </section>
            }
          </div>

          @if (total() > pageSize) {
            <mat-paginator
              class="modern-paginator"
              [length]="total()"
              [pageSize]="pageSize"
              [pageIndex]="page - 1"
              [pageSizeOptions]="[15, 30, 50]"
              (page)="onPage($event)"
            />
          }
        }
      }
    </div>

    <!-- Floating Action Button -->
    @if (auth.canWrite() && children().length > 0) {
      <button
        mat-fab
        extended
        color="primary"
        class="floating-fab"
        (click)="openCreate()"
      >
        <mat-icon>add</mat-icon>
        {{ 'dashboard.newEvent' | transloco }}
      </button>
    }
  `,
  styles: [
    `
      .header-actions { display: flex; gap: 8px; }

      .hero-empty {
        text-align: center;
        padding: 48px 24px;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 14px;
      }
      .empty-badge {
        width: 64px; height: 64px; border-radius: 20px;
        background: var(--app-gradient); color: #fff;
        display: flex; align-items: center; justify-content: center;
        mat-icon { font-size: 34px; width: 34px; height: 34px; }
      }

      /* Child Filter Pills */
      .child-pills-row {
        display: flex;
        gap: 8px;
        overflow-x: auto;
        padding-bottom: 4px;
        margin-bottom: 12px;
        scrollbar-width: none;
        &::-webkit-scrollbar { display: none; }
      }
      .child-pill {
        display: inline-flex;
        align-items: center;
        gap: 7px;
        padding: 7px 14px;
        border-radius: 999px;
        border: 1px solid var(--app-border);
        background: var(--app-card-bg);
        color: var(--app-text);
        font: inherit;
        font-size: 0.86rem;
        font-weight: 600;
        cursor: pointer;
        white-space: nowrap;
        transition: all 160ms ease;

        mat-icon { font-size: 17px; width: 17px; height: 17px; color: var(--app-muted); }

        &:hover { border-color: var(--app-primary); }

        &.selected {
          background: var(--app-primary);
          border-color: var(--app-primary);
          color: #fff;
          mat-icon { color: #fff; }
        }
      }
      .child-dot {
        width: 10px; height: 10px; border-radius: 50%; display: inline-block; flex-shrink: 0;
        &.small { width: 8px; height: 8px; }
      }

      /* 1-Tap Quick-Log Strip */
      .quicklog-strip {
        display: flex;
        gap: 10px;
        overflow-x: auto;
        padding: 4px 2px 14px;
        scrollbar-width: none;
        &::-webkit-scrollbar { display: none; }
      }
      .quicklog-chip {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        padding: 7px 12px 7px 7px;
        border-radius: 16px;
        border: 1px solid var(--app-border);
        background: var(--app-card-bg);
        color: var(--app-text);
        font: inherit;
        font-size: 0.84rem;
        font-weight: 600;
        cursor: pointer;
        white-space: nowrap;
        box-shadow: var(--app-shadow-sm);
        transition: transform 140ms ease, border-color 140ms ease, box-shadow 140ms ease;

        &:hover {
          transform: translateY(-2px);
          border-color: var(--app-primary);
          box-shadow: var(--app-shadow-md);
        }
        &:active { transform: scale(0.97); }
      }
      .ql-icon {
        width: 30px; height: 30px; border-radius: 10px;
        display: inline-flex; align-items: center; justify-content: center;
        mat-icon { font-size: 18px; width: 18px; height: 18px; }
      }
      .ql-bolt { font-size: 15px; width: 15px; height: 15px; color: var(--app-muted); opacity: 0.65; }
      .milestone-chip { border-color: rgba(245, 124, 0, 0.25); }
      .milestone-icon { background: var(--app-accent-soft); color: var(--app-accent); }

      /* Search & Segmented Bar */
      .toolbar-row {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 10px;
        margin-bottom: 16px;
      }
      .search-box {
        flex: 1 1 220px;
        display: flex;
        align-items: center;
        gap: 8px;
        height: 42px;
        padding: 0 12px;
        border-radius: 14px;
        background: var(--app-card-bg);
        border: 1px solid var(--app-border);
        transition: border-color 150ms ease;

        &:focus-within { border-color: var(--app-primary); }

        .search-icon { font-size: 20px; width: 20px; height: 20px; color: var(--app-muted); }

        input {
          flex: 1;
          border: none;
          outline: none;
          background: transparent;
          color: var(--app-text);
          font: inherit;
          font-size: 0.9rem;
        }

        .clear-btn {
          border: none; background: transparent; color: var(--app-muted);
          cursor: pointer; display: inline-flex; padding: 2px;
          mat-icon { font-size: 18px; width: 18px; height: 18px; }
        }
      }
      .segmented {
        display: inline-flex;
        padding: 3px;
        border-radius: 14px;
        background: var(--app-card-bg);
        border: 1px solid var(--app-border);

        button {
          border: none;
          background: transparent;
          color: var(--app-muted);
          padding: 7px 12px;
          border-radius: 10px;
          font: inherit;
          font-size: 0.82rem;
          font-weight: 600;
          cursor: pointer;
          transition: all 140ms ease;

          &.active {
            background: var(--app-primary-soft);
            color: var(--app-primary);
          }
        }
      }
      .filter-toggle.has-filters {
        border-color: var(--app-accent) !important;
        color: var(--app-accent) !important;
      }

      .advanced-filters {
        padding: 14px;
        margin-bottom: 18px;
      }
      .adv-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
        gap: 10px;
        align-items: center;
      }

      /* Vertical Timeline */
      .loading-box { display: flex; justify-content: center; padding: 48px; }
      .empty-state {
        text-align: center;
        padding: 44px 20px;
        .empty-ic { font-size: 44px; width: 44px; height: 44px; color: var(--app-muted); margin-bottom: 8px; }
      }

      .timeline-feed {
        display: flex;
        flex-direction: column;
        gap: 24px;
      }
      .day-header {
        display: flex;
        align-items: center;
        gap: 10px;
        margin-bottom: 12px;
        padding-left: 4px;
      }
      .day-label {
        font-size: 0.92rem;
        font-weight: 800;
        letter-spacing: -0.01em;
        color: var(--app-text);
      }
      .day-count {
        font-size: 0.72rem;
        font-weight: 700;
        padding: 2px 8px;
        border-radius: 999px;
        background: var(--app-pill-bg);
        color: var(--app-primary);
      }

      .day-rail {
        display: flex;
        flex-direction: column;
      }
      .timeline-entry {
        display: grid;
        grid-template-columns: 48px 36px 1fr;
        gap: 10px;
        padding-bottom: 14px;

        &:last-child .rail-line { display: none; }
      }
      .time-col {
        padding-top: 11px;
        text-align: right;
      }
      .time-text {
        font-size: 0.78rem;
        font-weight: 700;
        font-variant-numeric: tabular-nums;
        color: var(--app-muted);
      }
      .rail-col {
        display: flex;
        flex-direction: column;
        align-items: center;
      }
      .node-dot {
        width: 34px;
        height: 34px;
        border-radius: 12px;
        color: #fff;
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        margin-top: 4px;
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.14);

        mat-icon { font-size: 18px; width: 18px; height: 18px; }
      }
      .rail-line {
        width: 2px;
        flex: 1;
        min-height: 18px;
        margin-top: 6px;
        border-radius: 2px;
        background: linear-gradient(to bottom, var(--app-border), transparent 110%);
      }

      .entry-card {
        padding: 14px 16px;
        &:hover { box-shadow: var(--app-shadow-md) !important; }
      }
      .milestone-card {
        border-left: 4px solid var(--app-accent) !important;
      }
      .entry-top {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 8px;
      }
      .entry-heading {
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .entry-title {
        font-size: 1rem;
        font-weight: 700;
        letter-spacing: -0.01em;
      }
      .entry-badges {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 6px;
      }
      .child-tag {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        font-size: 0.75rem;
        font-weight: 600;
        padding: 2px 9px;
        border-radius: 999px;
        border: 1px solid var(--app-border);
      }
      .ha-badge {
        background: rgba(3, 169, 244, 0.14);
        color: #0288d1;
      }
      .mini-ic { font-size: 14px; width: 14px; height: 14px; }
      .entry-actions {
        display: flex;
        gap: 2px;
        margin: -6px -8px 0 0;
        opacity: 0.72;
        transition: opacity 150ms ease;
      }
      .entry-card:hover .entry-actions { opacity: 1; }

      .metric-chips {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        margin-top: 10px;
      }
      .metric-chip {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 4px 10px;
        border-radius: 10px;
        font-size: 0.8rem;
        background: var(--app-surface);
        border: 1px solid var(--app-border);
      }
      .entry-notes {
        margin: 10px 0 0;
        font-size: 0.9rem;
        line-height: 1.5;
        white-space: pre-wrap;
      }
      .photo-strip {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        margin-top: 12px;
      }
      .photo-link {
        display: block;
        overflow: hidden;
        border-radius: 12px;
        img {
          width: 92px;
          height: 92px;
          object-fit: cover;
          display: block;
          transition: transform 200ms ease;
        }
        &:hover img { transform: scale(1.06); }
      }
      .entry-footer {
        margin-top: 10px;
        font-size: 0.75rem;
      }
      .modern-paginator {
        margin-top: 18px;
        border-radius: 16px;
        background: var(--app-card-bg);
        border: 1px solid var(--app-border);
      }

      @media (max-width: 560px) {
        .timeline-entry {
          grid-template-columns: 38px 28px 1fr;
          gap: 8px;
        }
        .node-dot {
          width: 28px;
          height: 28px;
          border-radius: 9px;
          mat-icon { font-size: 16px; width: 16px; height: 16px; }
        }
        .time-text { font-size: 0.72rem; }
      }
    `,
  ],
})
export class TimelineComponent implements OnInit {
  readonly auth = inject(AuthService);
  readonly api = inject(ApiService);
  private readonly dialog = inject(MatDialog);
  private readonly snack = inject(MatSnackBar);
  private readonly transloco = inject(TranslocoService);

  readonly loading = signal(true);
  readonly showFilters = signal(false);
  readonly children = signal<ChildDto[]>([]);
  readonly eventTypes = signal<EventTypeDto[]>([]);
  readonly events = signal<EventDto[]>([]);
  readonly total = signal(0);

  readonly recurringTypes = computed(() =>
    this.eventTypes().filter((t) => t.kind === 'RECURRING'),
  );

  readonly dayGroups = computed<TimelineDayGroup[]>(() => {
    const map = new Map<string, EventDto[]>();
    for (const ev of this.events()) {
      const d = new Date(ev.occurredAt);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const list = map.get(key) ?? [];
      list.push(ev);
      map.set(key, list);
    }

    const now = new Date();
    const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const yest = new Date(now);
    yest.setDate(yest.getDate() - 1);
    const yestKey = `${yest.getFullYear()}-${String(yest.getMonth() + 1).padStart(2, '0')}-${String(yest.getDate()).padStart(2, '0')}`;
    const locale = this.transloco.getActiveLang() === 'en' ? 'en-US' : 'de-DE';

    return Array.from(map.entries()).map(([dateKey, items]) => {
      let label: string;
      if (dateKey === todayKey) {
        label = this.transloco.translate('common.today');
      } else if (dateKey === yestKey) {
        label = this.transloco.translate('timeline.yesterday');
      } else {
        label = new Intl.DateTimeFormat(locale, {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        }).format(new Date(items[0].occurredAt));
      }
      return { dateKey, label, events: items };
    });
  });

  search = '';
  childId = '';
  eventTypeId = '';
  kind: EventKind | '' = '';
  fromDate = '';
  toDate = '';
  page = 1;
  pageSize = 30;

  async ngOnInit() {
    this.loading.set(true);
    try {
      const [kids, types] = await Promise.all([
        firstValueFrom(this.api.getChildren()),
        firstValueFrom(this.api.getEventTypes()),
      ]);
      this.children.set(kids);
      this.eventTypes.set(types);
      await this.load();
    } finally {
      this.loading.set(false);
    }
  }

  hasAdvancedFilters(): boolean {
    return Boolean(this.eventTypeId || this.fromDate || this.toDate);
  }

  async clearAdvancedFilters() {
    this.eventTypeId = '';
    this.fromDate = '';
    this.toDate = '';
    await this.applyFilters();
  }

  async selectChild(id: string) {
    this.childId = id;
    await this.applyFilters();
  }

  async setKind(next: EventKind | '') {
    this.kind = next;
    await this.applyFilters();
  }

  async applyFilters() {
    this.page = 1;
    await this.load();
  }

  async onPage(evt: PageEvent) {
    this.page = evt.pageIndex + 1;
    this.pageSize = evt.pageSize;
    await this.load();
  }

  async load() {
    const res = await firstValueFrom(
      this.api.getEvents({
        childId: this.childId || undefined,
        eventTypeId: this.eventTypeId || undefined,
        kind: this.kind || undefined,
        from: this.fromDate ? new Date(this.fromDate).toISOString() : undefined,
        to: this.toDate ? new Date(`${this.toDate}T23:59:59.999Z`).toISOString() : undefined,
        search: this.search.trim() || undefined,
        page: this.page,
        pageSize: this.pageSize,
      }),
    );
    this.events.set(res.items);
    this.total.set(res.total);
  }

  async quickLog(eventType: EventTypeDto) {
    const targetChildId =
      this.childId || (this.children().length === 1 ? this.children()[0].id : null);

    if (!targetChildId) {
      this.openCreate('RECURRING', eventType.id);
      return;
    }

    try {
      await firstValueFrom(
        this.api.createEvents({
          childIds: [targetChildId],
          eventTypeId: eventType.id,
          kind: eventType.kind,
          title: eventType.name,
          occurredAt: new Date().toISOString(),
        }),
      );
      this.snack.open(`${eventType.name} ✓`, 'OK', { duration: 2200 });
      await this.load();
    } catch (err: any) {
      this.snack.open(err?.error?.message || 'Error', 'OK', { duration: 3500 });
    }
  }

  exportUrl(format: 'csv' | 'json'): string {
    return this.api.exportUrl(format, {
      childId: this.childId || undefined,
      eventTypeId: this.eventTypeId || undefined,
      kind: this.kind || undefined,
      from: this.fromDate ? new Date(this.fromDate).toISOString() : undefined,
      to: this.toDate ? new Date(`${this.toDate}T23:59:59.999Z`).toISOString() : undefined,
      search: this.search.trim() || undefined,
    });
  }

  fieldEntries(ev: EventDto): { label: string; value: string }[] {
    const defs = ev.eventType?.fieldDefinitions ?? [];
    const values = ev.fieldValues || {};
    return Object.entries(values)
      .filter(([, v]) => v !== null && v !== undefined && v !== '')
      .map(([key, val]) => {
        const def = defs.find((d) => d.key === key);
        const unit = def?.unit ? ` ${def.unit}` : '';
        return {
          label: def?.label || key,
          value: `${val}${unit}`,
        };
      });
  }

  openCreate(preselectedKind?: EventKind, preselectedEventTypeId?: string) {
    this.dialog
      .open(EventDialogComponent, {
        data: {
          mode: 'create',
          preselectedChildId: this.childId || undefined,
          preselectedKind,
          preselectedEventTypeId,
        },
        maxWidth: '95vw',
      })
      .afterClosed()
      .subscribe((ok) => ok && this.load());
  }

  openEdit(ev: EventDto) {
    this.dialog
      .open(EventDialogComponent, { data: { mode: 'edit', event: ev }, maxWidth: '95vw' })
      .afterClosed()
      .subscribe((ok) => ok && this.load());
  }

  async deleteEvent(ev: EventDto) {
    if (!confirm(this.transloco.translate('timeline.confirmDelete'))) return;
    await firstValueFrom(this.api.deleteEvent(ev.id));
    this.snack.open('Deleted', 'OK', { duration: 2000 });
    await this.load();
  }
}
