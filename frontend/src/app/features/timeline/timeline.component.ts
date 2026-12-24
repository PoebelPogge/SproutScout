import { CommonModule } from '@angular/common';
import { Component, computed, effect, inject, OnInit, signal } from '@angular/core';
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
import { TrackerStateService } from '../../core/tracker-state.service';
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
    <div class="page-container journal-page">
      <!-- Editorial Header -->
      <div class="page-header">
        <div>
          <h1>{{ 'timeline.title' | transloco }}</h1>
          <p class="subtitle">{{ 'timeline.subtitle' | transloco }}</p>
        </div>

        <div class="header-actions">
          <button
            type="button"
            class="action-chip"
            [class.active]="showSearchBar() || hasAdvancedFilters() || !!search"
            (click)="showSearchBar.set(!showSearchBar())"
          >
            <mat-icon>search</mat-icon>
            <span>{{ 'timeline.filters' | transloco }}</span>
          </button>

          <button type="button" class="action-chip icon-only" [matMenuTriggerFor]="exportMenu" [matTooltip]="'timeline.export' | transloco">
            <mat-icon>ios_share</mat-icon>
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
        <div class="hero-empty">
          <div class="empty-badge">
            <mat-icon>auto_stories</mat-icon>
          </div>
          <h2>{{ 'dashboard.noChildren' | transloco }}</h2>
          @if (auth.canWrite()) {
            <a class="cta-pill" routerLink="/settings" [queryParams]="{ tab: 'children' }">
              <mat-icon>add</mat-icon>
              <span>{{ 'dashboard.addFirstChild' | transloco }}</span>
            </a>
          }
        </div>
      } @else {
        <!-- Child & Category Filter Bar -->
        <div class="filter-strip">
          @if (children().length > 1) {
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
                [style.--c-color]="c.color"
                (click)="selectChild(c.id)"
              >
                <span class="child-dot" [style.background]="c.color"></span>
                <span>{{ c.name }}</span>
              </button>
            }
            <span class="strip-divider"></span>
          }

          <button type="button" class="kind-filter-chip" [class.active]="kind === ''" (click)="setKind('')">
            {{ 'common.all' | transloco }}
          </button>
          <button type="button" class="kind-filter-chip" [class.active]="kind === 'RECURRING'" (click)="setKind('RECURRING')">
            {{ 'common.recurring' | transloco }}
          </button>
          <button type="button" class="kind-filter-chip gold" [class.active]="kind === 'ONE_TIME'" (click)="setKind('ONE_TIME')">
            <mat-icon>auto_awesome</mat-icon>
            {{ 'common.oneTime' | transloco }}
          </button>
        </div>

        <!-- Expandable Search & Date Filter Drawer -->
        @if (showSearchBar()) {
          <div class="filter-drawer">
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

            <div class="adv-grid">
              <div class="mini-field">
                <label>{{ 'timeline.eventType' | transloco }}</label>
                <select [(ngModel)]="eventTypeId" (ngModelChange)="applyFilters()">
                  <option value="">{{ 'common.all' | transloco }}</option>
                  @for (et of eventTypes(); track et.id) {
                    <option [value]="et.id">{{ et.name }}</option>
                  }
                </select>
              </div>

              <div class="mini-field">
                <label>{{ 'timeline.from' | transloco }}</label>
                <input type="date" [(ngModel)]="fromDate" (change)="applyFilters()" />
              </div>

              <div class="mini-field">
                <label>{{ 'timeline.to' | transloco }}</label>
                <input type="date" [(ngModel)]="toDate" (change)="applyFilters()" />
              </div>
            </div>

            @if (hasAdvancedFilters() || search) {
              <div class="drawer-footer">
                <button type="button" class="reset-btn" (click)="clearAdvancedFilters()">
                  <mat-icon>restart_alt</mat-icon>
                  <span>Reset</span>
                </button>
              </div>
            }
          </div>
        }

        <!-- Chronicle Feed -->
        @if (loading()) {
          <div class="loading-box"><mat-spinner diameter="36" /></div>
        } @else if (dayGroups().length === 0) {
          <div class="empty-state">
            <div class="empty-orb">
              <mat-icon>history_toggle_off</mat-icon>
            </div>
            <p class="muted">{{ 'timeline.empty' | transloco }}</p>
            @if (auth.canWrite()) {
              <button type="button" class="cta-pill" (click)="openCreate()">
                <mat-icon>add</mat-icon>
                <span>{{ 'dashboard.newEvent' | transloco }}</span>
              </button>
            }
          </div>
        } @else {
          <div class="timeline-feed">
            @for (group of dayGroups(); track group.dateKey) {
              <section class="day-chapter">
                <div class="day-sticky-pill">
                  <span class="day-label">{{ group.label }}</span>
                  <span class="day-count">{{ group.events.length }}</span>
                </div>

                <div class="day-stream">
                  @for (ev of group.events; track ev.id) {
                    <article
                      class="stream-row"
                      [class.is-milestone]="ev.kind === 'ONE_TIME'"
                    >
                      <div class="rail-col">
                        <div
                          class="node-squircle"
                          [style.background]="
                            (ev.eventType?.color || (ev.kind === 'ONE_TIME' ? '#f59e0b' : '#0d9488')) + '1e'
                          "
                          [style.color]="ev.eventType?.color || (ev.kind === 'ONE_TIME' ? '#f59e0b' : '#0d9488')"
                        >
                          <mat-icon>{{
                            ev.eventType?.icon || (ev.kind === 'ONE_TIME' ? 'auto_awesome' : 'event')
                          }}</mat-icon>
                        </div>
                        <div class="rail-thread"></div>
                      </div>

                      <div
                        class="story-card"
                        [class.milestone-story]="ev.kind === 'ONE_TIME'"
                      >
                        <div class="story-top">
                          <div class="story-title-group">
                            <div class="story-meta-line">
                              <span class="story-time">{{ ev.occurredAt | date : 'HH:mm' }}</span>
                              @if (ev.child && (children().length > 1 && !childId)) {
                                <span class="child-tag">
                                  <span class="child-dot small" [style.background]="ev.child.color"></span>
                                  {{ ev.child.name }}
                                </span>
                              }
                              @if (ev.kind === 'ONE_TIME') {
                                <span class="milestone-tag">
                                  <mat-icon>auto_awesome</mat-icon>
                                  {{ 'common.oneTime' | transloco }}
                                </span>
                              }
                              @if (ev.source === 'HOME_ASSISTANT') {
                                <span class="ha-tag">
                                  <mat-icon>sensors</mat-icon>
                                  HA
                                </span>
                              }
                            </div>
                            <h3 class="story-title">{{ ev.title }}</h3>
                          </div>

                          @if (auth.canWrite()) {
                            <div class="story-actions">
                              <button type="button" class="micro-icon-btn" (click)="openEdit(ev)" [matTooltip]="'common.edit' | transloco">
                                <mat-icon>edit</mat-icon>
                              </button>
                              <button type="button" class="micro-icon-btn danger" (click)="deleteEvent(ev)" [matTooltip]="'common.delete' | transloco">
                                <mat-icon>delete_outline</mat-icon>
                              </button>
                            </div>
                          }
                        </div>

                        @if (ev.durationMinutes || fieldEntries(ev).length > 0) {
                          <div class="metric-chips">
                            @if (ev.durationMinutes) {
                              <span class="metric-chip">
                                <mat-icon>timer</mat-icon>
                                <strong>{{ ev.durationMinutes }} {{ 'common.minutes' | transloco }}</strong>
                              </span>
                            }
                            @for (entry of fieldEntries(ev); track entry.label) {
                              <span class="metric-chip">
                                <span class="muted">{{ entry.label }}</span>
                                <strong>{{ entry.value }}</strong>
                              </span>
                            }
                          </div>
                        }

                        @if (ev.notes) {
                          <p class="story-notes">{{ ev.notes }}</p>
                        }

                        @if (ev.photos.length > 0) {
                          <div class="photo-polaroids">
                            @for (p of ev.photos; track p.id) {
                              <a [href]="api.photoUrl(p.id, false)" target="_blank" rel="noopener" class="polaroid-frame">
                                <img [src]="api.photoUrl(p.id, true)" [alt]="p.originalName" loading="lazy" />
                              </a>
                            }
                          </div>
                        }

                        @if (ev.createdBy) {
                          <div class="story-footer muted">
                            {{ 'timeline.recordedBy' | transloco : { name: ev.createdBy.displayName } }}
                          </div>
                        }
                      </div>
                    </article>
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
  `,
  styles: [
    `
      .journal-page {
        display: flex;
        flex-direction: column;
        gap: 14px;
      }

      .header-actions {
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .action-chip {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        height: 40px;
        padding: 0 14px;
        border-radius: 999px;
        border: 1px solid var(--app-border);
        background: var(--app-card-bg);
        color: var(--app-text);
        font: inherit;
        font-size: 0.84rem;
        font-weight: 700;
        cursor: pointer;
        box-shadow: var(--app-shadow-sm);
        transition: all 150ms ease;

        mat-icon { font-size: 18px; width: 18px; height: 18px; color: var(--app-muted); }

        &.icon-only { width: 40px; padding: 0; justify-content: center; }

        &.active {
          border-color: var(--app-primary);
          background: var(--app-primary-soft);
          color: var(--app-primary);
          mat-icon { color: var(--app-primary); }
        }
        &:active { transform: scale(0.95); }
      }

      /* Empty States */
      .hero-empty,
      .empty-state {
        padding: 44px 24px;
        border-radius: 28px;
        background: var(--app-card-bg);
        border: 1px solid var(--app-border);
        text-align: center;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 12px;
      }
      .empty-badge,
      .empty-orb {
        width: 60px;
        height: 60px;
        border-radius: 20px;
        background: var(--app-primary-soft);
        color: var(--app-primary);
        display: flex;
        align-items: center;
        justify-content: center;
        mat-icon { font-size: 30px; width: 30px; height: 30px; }
      }
      .cta-pill {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 11px 20px;
        border-radius: 999px;
        border: none;
        background: var(--app-gradient-orb);
        color: #fff;
        text-decoration: none;
        font: inherit;
        font-size: 0.9rem;
        font-weight: 800;
        cursor: pointer;
      }

      /* Filter Strip */
      .filter-strip {
        display: flex;
        align-items: center;
        gap: 7px;
        overflow-x: auto;
        padding: 2px 2px 4px;
        scrollbar-width: none;
        &::-webkit-scrollbar { display: none; }
      }
      .strip-divider {
        width: 1px;
        height: 22px;
        background: var(--app-border-strong);
        flex-shrink: 0;
        margin: 0 2px;
      }
      .child-pill,
      .kind-filter-chip {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        height: 36px;
        padding: 0 13px;
        border-radius: 999px;
        border: 1px solid var(--app-border);
        background: var(--app-card-bg);
        color: var(--app-muted);
        font: inherit;
        font-size: 0.82rem;
        font-weight: 700;
        cursor: pointer;
        white-space: nowrap;
        transition: all 150ms ease;

        mat-icon { font-size: 16px; width: 16px; height: 16px; }

        &.selected,
        &.active {
          background: var(--app-text);
          border-color: var(--app-text);
          color: var(--app-card-bg);
        }

        &.gold.active {
          background: linear-gradient(135deg, #f59e0b, #ea580c);
          border-color: transparent;
          color: #fff;
        }
      }
      .child-dot {
        width: 9px;
        height: 9px;
        border-radius: 50%;
        display: inline-block;
        &.small { width: 7px; height: 7px; }
      }

      /* Collapsible Filter Drawer */
      .filter-drawer {
        padding: 14px;
        border-radius: 24px;
        background: var(--app-card-bg);
        border: 1px solid var(--app-border);
        box-shadow: var(--app-shadow-sm);
        display: flex;
        flex-direction: column;
        gap: 12px;
        animation: pop-in 160ms ease-out;
      }
      .search-box {
        display: flex;
        align-items: center;
        gap: 8px;
        height: 44px;
        padding: 0 14px;
        border-radius: 14px;
        background: var(--app-surface);
        border: 1px solid var(--app-border);

        &:focus-within { border-color: var(--app-primary); }
        .search-icon { font-size: 19px; width: 19px; height: 19px; color: var(--app-muted); }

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
          border: none;
          background: transparent;
          color: var(--app-muted);
          cursor: pointer;
          display: inline-flex;
        }
      }
      .adv-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
        gap: 10px;
      }
      .mini-field {
        display: flex;
        flex-direction: column;
        gap: 4px;
        label {
          font-size: 0.72rem;
          font-weight: 800;
          text-transform: uppercase;
          letter-spacing: 0.04em;
          color: var(--app-muted);
        }
        select,
        input {
          height: 38px;
          padding: 0 10px;
          border-radius: 11px;
          border: 1px solid var(--app-border);
          background: var(--app-surface);
          color: var(--app-text);
          font: inherit;
          font-size: 0.85rem;
          outline: none;
        }
      }
      .drawer-footer {
        display: flex;
        justify-content: flex-end;
      }
      .reset-btn {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        border: none;
        background: transparent;
        color: var(--app-accent);
        font: inherit;
        font-size: 0.82rem;
        font-weight: 700;
        cursor: pointer;
        mat-icon { font-size: 17px; width: 17px; height: 17px; }
      }

      /* Timeline Feed */
      .loading-box {
        display: flex;
        justify-content: center;
        padding: 48px;
      }
      .timeline-feed {
        display: flex;
        flex-direction: column;
        gap: 24px;
      }
      .day-sticky-pill {
        position: sticky;
        top: 66px;
        z-index: 5;
        display: inline-flex;
        align-items: center;
        gap: 8px;
        padding: 6px 14px;
        margin-bottom: 12px;
        border-radius: 999px;
        background: var(--app-surface-elevated);
        backdrop-filter: blur(12px);
        -webkit-backdrop-filter: blur(12px);
        border: 1px solid var(--app-border);
        box-shadow: var(--app-shadow-sm);
      }
      .day-label {
        font-family: var(--app-font-display);
        font-size: 0.86rem;
        font-weight: 700;
      }
      .day-count {
        font-size: 0.72rem;
        font-weight: 800;
        padding: 1px 7px;
        border-radius: 999px;
        background: var(--app-pill-bg);
        color: var(--app-primary);
      }

      .day-stream {
        display: flex;
        flex-direction: column;
      }
      .stream-row {
        display: grid;
        grid-template-columns: 42px 1fr;
        gap: 12px;
        padding-bottom: 14px;

        &:last-child .rail-thread {
          display: none;
        }
      }
      .rail-col {
        display: flex;
        flex-direction: column;
        align-items: center;
      }
      .node-squircle {
        width: 40px;
        height: 40px;
        border-radius: 14px;
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        mat-icon { font-size: 20px; width: 20px; height: 20px; }
      }
      .rail-thread {
        width: 2px;
        flex: 1;
        min-height: 16px;
        margin-top: 6px;
        background: var(--app-border);
        border-radius: 2px;
      }

      .story-card {
        padding: 15px 16px;
        border-radius: 22px;
        background: var(--app-card-bg);
        border: 1px solid var(--app-border);
        box-shadow: var(--app-shadow-sm);
        transition: transform 160ms ease, box-shadow 160ms ease;

        &:hover {
          box-shadow: var(--app-shadow-md);
        }

        &.milestone-story {
          background: linear-gradient(
            135deg,
            color-mix(in srgb, #f59e0b 9%, var(--app-card-bg)) 0%,
            var(--app-card-bg) 60%
          );
          border-color: rgba(245, 158, 11, 0.35);
        }
      }

      .story-top {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 8px;
      }
      .story-meta-line {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 6px;
        margin-bottom: 3px;
      }
      .story-time {
        font-family: var(--app-font-display);
        font-size: 0.78rem;
        font-weight: 700;
        color: var(--app-muted);
      }
      .story-title {
        margin: 0;
        font-size: 1rem;
        font-weight: 800;
        letter-spacing: -0.015em;
      }
      .child-tag,
      .milestone-tag,
      .ha-tag {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        font-size: 0.71rem;
        font-weight: 700;
        padding: 2px 8px;
        border-radius: 999px;
      }
      .child-tag {
        background: var(--app-surface);
        border: 1px solid var(--app-border);
      }
      .milestone-tag {
        background: var(--app-gold-soft);
        color: var(--app-accent);
        mat-icon { font-size: 13px; width: 13px; height: 13px; }
      }
      .ha-tag {
        background: rgba(14, 165, 233, 0.14);
        color: #0284c7;
        mat-icon { font-size: 13px; width: 13px; height: 13px; }
      }

      .story-actions {
        display: flex;
        gap: 4px;
      }
      .micro-icon-btn {
        width: 32px;
        height: 32px;
        border-radius: 10px;
        border: none;
        background: transparent;
        color: var(--app-muted);
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        transition: background 140ms ease, color 140ms ease;

        mat-icon { font-size: 18px; width: 18px; height: 18px; }
        &:hover { background: var(--app-surface); color: var(--app-text); }
        &.danger:hover { background: rgba(239, 68, 68, 0.12); color: #ef4444; }
      }

      .metric-chips {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        margin-top: 10px;
      }
      .metric-chip {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 4px 10px;
        border-radius: 10px;
        font-size: 0.79rem;
        background: var(--app-surface);
        border: 1px solid var(--app-border);
        mat-icon { font-size: 14px; width: 14px; height: 14px; color: var(--app-primary); }
      }

      .story-notes {
        margin: 10px 0 0;
        font-size: 0.9rem;
        line-height: 1.52;
        white-space: pre-wrap;
        color: var(--app-text);
      }

      .photo-polaroids {
        display: flex;
        flex-wrap: wrap;
        gap: 10px;
        margin-top: 12px;
      }
      .polaroid-frame {
        display: block;
        border-radius: 16px;
        overflow: hidden;
        border: 2px solid var(--app-surface);
        box-shadow: var(--app-shadow-sm);

        img {
          width: 104px;
          height: 104px;
          object-fit: cover;
          display: block;
          transition: transform 220ms ease;
        }
        &:hover img { transform: scale(1.06); }
      }

      .story-footer {
        margin-top: 9px;
        font-size: 0.73rem;
      }

      .modern-paginator {
        margin-top: 12px;
        border-radius: 20px;
        background: var(--app-card-bg);
        border: 1px solid var(--app-border);
      }

      @media (max-width: 520px) {
        .stream-row {
          grid-template-columns: 36px 1fr;
          gap: 10px;
        }
        .node-squircle {
          width: 34px;
          height: 34px;
          border-radius: 12px;
          mat-icon { font-size: 18px; width: 18px; height: 18px; }
        }
      }
    `,
  ],
})
export class TimelineComponent implements OnInit {
  readonly auth = inject(AuthService);
  readonly api = inject(ApiService);
  private readonly tracker = inject(TrackerStateService);
  private readonly dialog = inject(MatDialog);
  private readonly snack = inject(MatSnackBar);
  private readonly transloco = inject(TranslocoService);

  readonly loading = signal(true);
  readonly showSearchBar = signal(false);
  readonly children = signal<ChildDto[]>([]);
  readonly eventTypes = signal<EventTypeDto[]>([]);
  readonly events = signal<EventDto[]>([]);
  readonly total = signal(0);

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

  constructor() {
    let lastVer = this.tracker.eventsVersion();
    effect(() => {
      const ver = this.tracker.eventsVersion();
      if (ver !== lastVer) {
        lastVer = ver;
        this.load();
      }
    });
  }

  async ngOnInit() {
    this.loading.set(true);
    try {
      const [kids, types] = await Promise.all([
        firstValueFrom(this.api.getChildren()),
        firstValueFrom(this.api.getEventTypes()),
      ]);
      this.children.set(kids);
      this.eventTypes.set(types);
      const savedChild = this.tracker.selectedChildId();
      if (savedChild && savedChild !== '__ALL__' && kids.some((k) => k.id === savedChild)) {
        this.childId = savedChild;
      }
      await this.load();
    } finally {
      this.loading.set(false);
    }
  }

  hasAdvancedFilters(): boolean {
    return Boolean(this.eventTypeId || this.fromDate || this.toDate);
  }

  async clearAdvancedFilters() {
    this.search = '';
    this.eventTypeId = '';
    this.fromDate = '';
    this.toDate = '';
    await this.applyFilters();
  }

  async selectChild(id: string) {
    this.childId = id;
    this.tracker.setSelectedChild(id || '__ALL__');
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
        panelClass: 'sprout-sheet-dialog',
        backdropClass: 'sprout-sheet-backdrop',
        maxWidth: '100vw',
      })
      .afterClosed()
      .subscribe((ok) => ok && this.load());
  }

  openEdit(ev: EventDto) {
    this.dialog
      .open(EventDialogComponent, {
        data: { mode: 'edit', event: ev },
        panelClass: 'sprout-sheet-dialog',
        backdropClass: 'sprout-sheet-backdrop',
        maxWidth: '100vw',
      })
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
