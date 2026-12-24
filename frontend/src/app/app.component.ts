import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatDividerModule } from '@angular/material/divider';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { TranslocoModule } from '@jsverse/transloco';
import { APP_VERSION } from '@sproutscout/shared';
import { ApiService } from './core/api.service';
import { AuthService } from './core/auth.service';
import { ThemeService } from './core/theme.service';
import { TrackerStateService } from './core/tracker-state.service';
import { EventDialogComponent, EventDialogData } from './features/events/event-dialog.component';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [
    CommonModule,
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    TranslocoModule,
    MatIconModule,
    MatTooltipModule,
    MatDialogModule,
    MatMenuModule,
    MatDividerModule,
  ],
  template: `
    @if (auth.isAuthenticated()) {
      <div class="ambient-shell">
        <!-- Minimalist Floating Top Bar -->
        <header class="top-bar">
          <div class="top-bar-inner">
            <a routerLink="/dashboard" class="brand-capsule">
              <span class="brand-leaf">
                <mat-icon>eco</mat-icon>
              </span>
              <span class="brand-wordmark">SproutScout</span>
            </a>

            <!-- Global Live Timer Pill when navigating away from cockpit -->
            @if (tracker.hasRunningTimers() && !isDashboardActive()) {
              <a routerLink="/dashboard" class="live-pill">
                <span class="live-dot"></span>
                <mat-icon>{{ tracker.activeTimers()[0].icon }}</mat-icon>
                <span class="live-clock">
                  {{ tracker.formatElapsed(tracker.activeTimers()[0].startedAt) }}
                </span>
              </a>
            }

            <span class="spacer"></span>

            <!-- Quick 3 AM Night-Vision Switch -->
            <button
              type="button"
              class="top-icon-orb"
              (click)="theme.toggle()"
              [matTooltip]="(theme.isDark() ? 'nav.lightMode' : 'nav.darkMode') | transloco"
              aria-label="Toggle theme"
            >
              <mat-icon>{{ theme.isDark() ? 'light_mode' : 'dark_mode' }}</mat-icon>
            </button>

            <!-- User Capsule & Popup Menu Trigger -->
            <button
              type="button"
              class="backstage-capsule"
              [class.active]="isSettingsActive()"
              [matMenuTriggerFor]="userMenu"
              [matTooltip]="auth.user()?.displayName || ('nav.settings' | transloco)"
              aria-label="User menu"
            >
              <span class="avatar-dot">
                {{ (auth.user()?.displayName || 'U').slice(0, 1).toUpperCase() }}
              </span>
              <mat-icon class="gear-ic">expand_more</mat-icon>
            </button>

            <!-- User Popup Menu -->
            <mat-menu #userMenu="matMenu" class="user-popup-menu" xPosition="before">
              <div class="user-menu-header" (click)="$event.stopPropagation()">
                <div class="user-menu-name">{{ auth.user()?.displayName || 'User' }}</div>
                <div class="user-menu-email">{{ auth.user()?.email }}</div>
                @if (auth.user()?.role) {
                  <span class="user-menu-role">{{ auth.user()?.role }}</span>
                }
              </div>

              <mat-divider />

              <a mat-menu-item routerLink="/settings">
                <mat-icon>tune</mat-icon>
                <span>{{ 'nav.settings' | transloco }}</span>
              </a>

              <!-- Export migrated from Timeline Tab -->
              <button mat-menu-item [matMenuTriggerFor]="exportMenu">
                <mat-icon>ios_share</mat-icon>
                <span>{{ 'timeline.export' | transloco }}</span>
              </button>

              <mat-divider />

              <button mat-menu-item (click)="auth.logout()">
                <mat-icon>logout</mat-icon>
                <span>{{ 'nav.logout' | transloco }}</span>
              </button>

              <mat-divider />

              <div class="user-menu-footer" (click)="$event.stopPropagation()">
                <span class="user-menu-version">Version {{ appVersion }}</span>
              </div>
            </mat-menu>

            <!-- Export Submenu -->
            <mat-menu #exportMenu="matMenu">
              <a mat-menu-item [href]="api.exportUrl('csv')" target="_blank">
                <mat-icon>table_chart</mat-icon>
                <span>{{ 'timeline.exportCsv' | transloco }}</span>
              </a>
              <a mat-menu-item [href]="api.exportUrl('json')" target="_blank">
                <mat-icon>data_object</mat-icon>
                <span>{{ 'timeline.exportJson' | transloco }}</span>
              </a>
            </mat-menu>
          </div>
        </header>

        <!-- Main Stage -->
        <main class="stage-content">
          <router-outlet />
        </main>

        <!-- Signature Floating Island Dock -->
        <div class="dock-anchor">
          <nav class="floating-island-dock" aria-label="Primary">
            <a
              routerLink="/dashboard"
              routerLinkActive="active"
              class="dock-tab"
            >
              <mat-icon>bolt</mat-icon>
              <span>{{ 'nav.track' | transloco }}</span>
            </a>

            @if (auth.canWrite()) {
              <button
                type="button"
                class="dock-action-orb"
                (click)="openQuickCapture()"
                [matTooltip]="'nav.quickAdd' | transloco"
                aria-label="Log Event"
              >
                <mat-icon>add_rounded</mat-icon>
              </button>
            }

            <a
              routerLink="/timeline"
              routerLinkActive="active"
              class="dock-tab"
            >
              <mat-icon>auto_stories</mat-icon>
              <span>{{ 'nav.timeline' | transloco }}</span>
            </a>
          </nav>
        </div>
      </div>
    } @else {
      <router-outlet />
    }
  `,
  styles: [
    `
      .ambient-shell {
        min-height: 100dvh;
        display: flex;
        flex-direction: column;
      }

      /* Top Minimalist Header */
      .top-bar {
        position: sticky;
        top: 0;
        z-index: 30;
        background: var(--app-surface-elevated);
        backdrop-filter: blur(18px) saturate(160%);
        -webkit-backdrop-filter: blur(18px) saturate(160%);
        border-bottom: 1px solid var(--app-border);
        padding-top: env(safe-area-inset-top, 0px);
        padding-left: env(safe-area-inset-left, 0px);
        padding-right: env(safe-area-inset-right, 0px);
      }
      .top-bar-inner {
        max-width: 920px;
        margin: 0 auto;
        height: 58px;
        padding: 0 20px;
        display: flex;
        align-items: center;
        gap: 10px;
      }
      @media (max-width: 600px) {
        .top-bar-inner {
          padding: 0 14px;
          height: 54px;
        }
      }

      .brand-capsule {
        display: inline-flex;
        align-items: center;
        gap: 10px;
        text-decoration: none;
        color: var(--app-text);
      }
      .brand-leaf {
        width: 34px;
        height: 34px;
        border-radius: 11px;
        background: var(--app-gradient-orb);
        color: #fff;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        box-shadow: 0 6px 16px rgba(var(--app-primary-rgb), 0.28);
        mat-icon { font-size: 19px; width: 19px; height: 19px; }
      }
      .brand-wordmark {
        font-family: var(--app-font-display);
        font-size: 1.12rem;
        font-weight: 700;
        letter-spacing: -0.03em;
      }

      /* Global Live Timer Pill */
      .live-pill {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        height: 32px;
        padding: 0 11px;
        border-radius: 999px;
        background: var(--app-primary-soft);
        border: 1px solid rgba(var(--app-primary-rgb), 0.3);
        color: var(--app-primary);
        text-decoration: none;
        font-family: var(--app-font-display);
        font-size: 0.8rem;
        font-weight: 700;
        font-variant-numeric: tabular-nums;
        mat-icon { font-size: 15px; width: 15px; height: 15px; }
      }
      .live-dot {
        width: 7px;
        height: 7px;
        border-radius: 50%;
        background: var(--app-primary);
        animation: pulse-ring 1.5s infinite;
      }

      .top-icon-orb {
        width: 38px;
        height: 38px;
        border-radius: 50%;
        border: 1px solid var(--app-border);
        background: var(--app-card-bg);
        color: var(--app-muted);
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        transition: all 150ms ease;

        mat-icon { font-size: 19px; width: 19px; height: 19px; }
        &:hover { color: var(--app-text); border-color: var(--app-border-strong); }
        &:active { transform: scale(0.92); }
      }

      .backstage-capsule {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        height: 38px;
        padding: 0 10px 0 5px;
        border-radius: 999px;
        border: 1px solid var(--app-border);
        background: var(--app-card-bg);
        color: var(--app-muted);
        text-decoration: none;
        cursor: pointer;
        font: inherit;
        outline: none;
        transition: all 150ms ease;

        &:hover {
          border-color: var(--app-border-strong);
          color: var(--app-text);
        }
        &.active {
          border-color: var(--app-primary);
          background: var(--app-primary-soft);
          color: var(--app-primary);
        }
        &:active { transform: scale(0.95); }
      }
      .avatar-dot {
        width: 28px;
        height: 28px;
        border-radius: 50%;
        background: var(--app-surface-2);
        color: var(--app-text);
        font-family: var(--app-font-display);
        font-size: 0.78rem;
        font-weight: 700;
        display: inline-flex;
        align-items: center;
        justify-content: center;
      }
      .gear-ic {
        font-size: 17px;
        width: 17px;
        height: 17px;
      }

      .stage-content {
        flex: 1;
      }

      /* Floating Island Dock */
      .dock-anchor {
        position: fixed;
        left: 0;
        right: 0;
        bottom: calc(14px + env(safe-area-inset-bottom, 0px));
        z-index: 40;
        display: flex;
        justify-content: center;
        pointer-events: none;
        padding: 0 calc(16px + env(safe-area-inset-right, 0px)) 0 calc(16px + env(safe-area-inset-left, 0px));
      }

      .floating-island-dock {
        pointer-events: auto;
        display: inline-flex;
        align-items: center;
        gap: 8px;
        padding: 7px 10px;
        border-radius: 999px;
        background: var(--app-dock-bg);
        backdrop-filter: blur(22px) saturate(180%);
        -webkit-backdrop-filter: blur(22px) saturate(180%);
        border: 1px solid var(--app-border-strong);
        box-shadow: var(--app-shadow-dock);
      }

      .dock-tab {
        display: inline-flex;
        align-items: center;
        gap: 7px;
        height: 44px;
        padding: 0 18px;
        border-radius: 999px;
        text-decoration: none;
        color: var(--app-muted);
        font-size: 0.88rem;
        font-weight: 800;
        letter-spacing: -0.01em;
        transition: all 160ms cubic-bezier(0.22, 1, 0.36, 1);

        mat-icon {
          font-size: 21px;
          width: 21px;
          height: 21px;
        }

        &:hover {
          color: var(--app-text);
        }

        &.active {
          background: var(--app-text);
          color: var(--app-card-bg);
          box-shadow: 0 4px 14px rgba(0, 0, 0, 0.14);
        }

        &:active {
          transform: scale(0.95);
        }
      }

      .dock-action-orb {
        width: 52px;
        height: 52px;
        margin: -6px 2px;
        border-radius: 50%;
        border: 3px solid var(--app-card-bg);
        background: var(--app-gradient-orb);
        color: #fff;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        box-shadow: 0 10px 24px rgba(var(--app-primary-rgb), 0.38);
        transition: transform 160ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 160ms ease;

        mat-icon {
          font-size: 28px;
          width: 28px;
          height: 28px;
        }

        &:hover {
          transform: translateY(-2px) scale(1.04);
        }
        &:active {
          transform: scale(0.92);
        }
      }

      @media (max-width: 380px) {
        .dock-tab {
          padding: 0 14px;
          font-size: 0.82rem;
        }
      }
    `,
  ],
})
export class AppComponent {
  readonly auth = inject(AuthService);
  readonly theme = inject(ThemeService);
  readonly tracker = inject(TrackerStateService);
  readonly api = inject(ApiService);
  readonly appVersion = APP_VERSION;
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);

  isDashboardActive(): boolean {
    return this.router.url.startsWith('/dashboard');
  }

  isSettingsActive(): boolean {
    const u = this.router.url;
    return (
      u.startsWith('/settings') ||
      u.startsWith('/children') ||
      u.startsWith('/event-types') ||
      u.startsWith('/home-assistant') ||
      u.startsWith('/users')
    );
  }

  openQuickCapture(): void {
    const activeChild = this.tracker.selectedChildId();
    const data: EventDialogData = {
      mode: 'create',
      preselectedChildId:
        activeChild && activeChild !== '__ALL__' ? activeChild : undefined,
    };
    const ref = this.dialog.open(EventDialogComponent, {
      data,
      panelClass: 'sprout-sheet-dialog',
      backdropClass: 'sprout-sheet-backdrop',
      maxWidth: '100vw',
    });
    ref.afterClosed().subscribe((saved) => {
      if (saved) {
        this.tracker.notifyEventsChanged();
      }
    });
  }
}
