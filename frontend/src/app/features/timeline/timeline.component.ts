import { CommonModule } from '@angular/common';
import { Component, computed, effect, inject, OnInit, signal, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { RouterLink } from '@angular/router';
import { TranslocoModule, TranslocoService } from '@jsverse/transloco';
import { ChildDto, EventDto, EventKind, EventTypeDto } from '@sproutscout/shared';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { TrackerStateService } from '../../core/tracker-state.service';
import {
  EventDetailDialogComponent,
  EventDetailDialogData,
  EventDetailDialogResult,
} from '../events/event-detail-dialog.component';
import { EventDialogComponent } from '../events/event-dialog.component';
import { TimelineSvgComponent } from './timeline-svg.component';

@Component({
  selector: 'app-timeline',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    TranslocoModule,
    MatButtonModule,
    MatIconModule,
    MatDialogModule,
    MatSnackBarModule,
    MatProgressSpinnerModule,
    MatTooltipModule,
    TimelineSvgComponent,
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

          <button
            type="button"
            class="kind-filter-chip"
            [class.active]="kind === ''"
            (click)="setKind('')"
          >
            {{ 'common.all' | transloco }}
          </button>
          <button
            type="button"
            class="kind-filter-chip"
            [class.active]="kind === 'RECURRING'"
            (click)="setKind('RECURRING')"
          >
            {{ 'common.recurring' | transloco }}
          </button>
          <button
            type="button"
            class="kind-filter-chip gold"
            [class.active]="kind === 'ONE_TIME'"
            (click)="setKind('ONE_TIME')"
          >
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

        <!-- Dynamic Interactive SVG Chronicle -->
        @if (loading()) {
          <div class="loading-box"><mat-spinner diameter="36" /></div>
        } @else if (events().length === 0) {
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
          <app-timeline-svg
            #timelineSvg
            [events]="events()"
            [children]="children()"
            [eventTypes]="eventTypes()"
            [selectedChildId]="childId"
            [totalCount]="total()"
            [hasMore]="hasMore()"
            [loadingMore]="loadingMore()"
            [resetToken]="resetToken()"
            (eventSelected)="openDetailPopup($event)"
            (reachOldest)="loadMoreOlder()"
          />
        }
      }
    </div>
  `,
  styles: [
    `
      .journal-page {
        display: flex;
        flex-direction: column;
        gap: 12px;
      }

      .page-header {
        margin-bottom: 4px;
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

        mat-icon {
          font-size: 18px;
          width: 18px;
          height: 18px;
          color: var(--app-muted);
        }

        &.active {
          border-color: var(--app-primary);
          background: var(--app-primary-soft);
          color: var(--app-primary);
          mat-icon {
            color: var(--app-primary);
          }
        }
        &:active {
          transform: scale(0.95);
        }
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
        mat-icon {
          font-size: 30px;
          width: 30px;
          height: 30px;
        }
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
        &::-webkit-scrollbar {
          display: none;
        }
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

        mat-icon {
          font-size: 16px;
          width: 16px;
          height: 16px;
        }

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

        &:focus-within {
          border-color: var(--app-primary);
        }
        .search-icon {
          font-size: 19px;
          width: 19px;
          height: 19px;
          color: var(--app-muted);
        }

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
        mat-icon {
          font-size: 17px;
          width: 17px;
          height: 17px;
        }
      }

      .loading-box {
        display: flex;
        justify-content: center;
        padding: 48px;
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

  @ViewChild('timelineSvg') timelineSvg?: TimelineSvgComponent;

  readonly loading = signal(true);
  readonly loadingMore = signal(false);
  readonly showSearchBar = signal(false);
  readonly children = signal<ChildDto[]>([]);
  readonly eventTypes = signal<EventTypeDto[]>([]);
  readonly events = signal<EventDto[]>([]);
  readonly total = signal(0);
  readonly resetToken = signal(0);

  readonly hasMore = computed(() => this.events().length < this.total());

  search = '';
  childId = '';
  eventTypeId = '';
  kind: EventKind | '' = '';
  fromDate = '';
  toDate = '';

  private currentPage = 1;
  private effectivePageSize = 250;

  constructor() {
    let lastVer = this.tracker.eventsVersion();
    effect(() => {
      const ver = this.tracker.eventsVersion();
      if (ver !== lastVer) {
        lastVer = ver;
        this.load(true);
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
      await this.load(false);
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
    await this.load(false);
  }

  async load(preserveCamera = false) {
    const batchSize = preserveCamera
      ? Math.min(500, Math.max(250, this.events().length))
      : 250;

    const res = await firstValueFrom(
      this.api.getEvents({
        ...this.buildQueryFilters(),
        page: 1,
        pageSize: batchSize,
      }),
    );
    this.currentPage = 1;
    this.effectivePageSize = res.pageSize || batchSize;
    this.events.set(res.items);
    this.total.set(res.total);
    if (!preserveCamera) {
      this.resetToken.update((n) => n + 1);
    }
  }

  async loadMoreOlder() {
    if (this.loadingMore() || !this.hasMore()) return;
    this.loadingMore.set(true);
    try {
      const nextPage = this.currentPage + 1;
      const res = await firstValueFrom(
        this.api.getEvents({
          ...this.buildQueryFilters(),
          page: nextPage,
          pageSize: this.effectivePageSize,
        }),
      );
      this.currentPage = nextPage;
      this.total.set(res.total);
      if (res.items.length > 0) {
        const existingIds = new Set(this.events().map((e) => e.id));
        const additions = res.items.filter((e) => !existingIds.has(e.id));
        if (additions.length > 0) {
          this.events.update((prev) => [...prev, ...additions]);
        }
      }
    } finally {
      this.loadingMore.set(false);
    }
  }

  openDetailPopup(ev: EventDto) {
    const child = ev.child ?? this.children().find((c) => c.id === ev.childId);
    const data: EventDetailDialogData = {
      event: ev,
      child,
      canWrite: this.auth.canWrite(),
    };

    this.dialog
      .open<EventDetailDialogComponent, EventDetailDialogData, EventDetailDialogResult>(
        EventDetailDialogComponent,
        {
          data,
          panelClass: 'sprout-sheet-dialog',
          backdropClass: 'sprout-sheet-backdrop',
          maxWidth: '100vw',
        },
      )
      .afterClosed()
      .subscribe((result) => {
        if (!result) return;
        if (result.action === 'focus') {
          this.timelineSvg?.focusEvent(result.event);
        } else if (result.action === 'edit') {
          this.openEdit(result.event);
        } else if (result.action === 'delete') {
          this.deleteEvent(result.event);
        }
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
      .subscribe((ok) => ok && this.load(true));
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
      .subscribe((ok) => ok && this.load(true));
  }

  async deleteEvent(ev: EventDto) {
    if (!confirm(this.transloco.translate('timeline.confirmDelete'))) return;
    await firstValueFrom(this.api.deleteEvent(ev.id));
    this.snack.open('Deleted', 'OK', { duration: 2000 });
    await this.load(true);
  }

  private buildQueryFilters() {
    return {
      childId: this.childId || undefined,
      eventTypeId: this.eventTypeId || undefined,
      kind: this.kind || undefined,
      from: this.fromDate ? new Date(this.fromDate).toISOString() : undefined,
      to: this.toDate ? new Date(`${this.toDate}T23:59:59.999Z`).toISOString() : undefined,
      search: this.search.trim() || undefined,
    };
  }
}
