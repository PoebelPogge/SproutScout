import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDividerModule } from '@angular/material/divider';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatTooltipModule } from '@angular/material/tooltip';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { TranslocoModule, TranslocoService } from '@jsverse/transloco';
import { AuthService } from './core/auth.service';
import { ThemeService } from './core/theme.service';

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
    MatButtonModule,
    MatMenuModule,
    MatDividerModule,
    MatTooltipModule,
  ],
  template: `
    @if (auth.isAuthenticated()) {
      <div class="app-shell">
        <!-- Desktop Sidebar -->
        <aside class="desktop-sidebar">
          <a routerLink="/timeline" class="brand-link">
            <span class="brand-mark">
              <mat-icon>eco</mat-icon>
            </span>
            <span class="brand-text">SproutScout</span>
          </a>

          <nav class="side-nav">
            <a routerLink="/timeline" routerLinkActive="active" class="nav-pill">
              <mat-icon>view_timeline</mat-icon>
              <span>{{ 'nav.timeline' | transloco }}</span>
            </a>
            <a routerLink="/dashboard" routerLinkActive="active" class="nav-pill">
              <mat-icon>space_dashboard</mat-icon>
              <span>{{ 'nav.dashboard' | transloco }}</span>
            </a>
            <a routerLink="/children" routerLinkActive="active" class="nav-pill">
              <mat-icon>child_care</mat-icon>
              <span>{{ 'nav.children' | transloco }}</span>
            </a>
            <a routerLink="/event-types" routerLinkActive="active" class="nav-pill">
              <mat-icon>tune</mat-icon>
              <span>{{ 'nav.eventTypes' | transloco }}</span>
            </a>
            <a routerLink="/home-assistant" routerLinkActive="active" class="nav-pill">
              <mat-icon>home</mat-icon>
              <span>{{ 'nav.homeAssistant' | transloco }}</span>
            </a>
            @if (auth.isAdmin()) {
              <a routerLink="/users" routerLinkActive="active" class="nav-pill">
                <mat-icon>group</mat-icon>
                <span>{{ 'nav.users' | transloco }}</span>
              </a>
            }
          </nav>

          <div class="sidebar-footer">
            <div class="user-card">
              <span class="user-avatar">
                {{ (auth.user()?.displayName || 'U').slice(0, 1).toUpperCase() }}
              </span>
              <div class="user-info">
                <div class="user-display">{{ auth.user()?.displayName }}</div>
                <div class="user-role muted">{{ auth.user()?.role }}</div>
              </div>
              <button
                mat-icon-button
                (click)="auth.logout()"
                [matTooltip]="'nav.logout' | transloco"
              >
                <mat-icon>logout</mat-icon>
              </button>
            </div>
          </div>
        </aside>

        <!-- Main Column -->
        <div class="app-main">
          <header class="glass-header">
            <a routerLink="/timeline" class="mobile-brand">
              <span class="brand-mark small">
                <mat-icon>eco</mat-icon>
              </span>
              <span>SproutScout</span>
            </a>

            <span class="spacer"></span>

            <button mat-button class="header-chip" [matMenuTriggerFor]="langMenu" aria-label="Language">
              <mat-icon>translate</mat-icon>
              <span>{{ currentLang().toUpperCase() }}</span>
            </button>
            <mat-menu #langMenu="matMenu">
              <button mat-menu-item (click)="setLang('de')">Deutsch (DE)</button>
              <button mat-menu-item (click)="setLang('en')">English (EN)</button>
            </mat-menu>

            <button
              mat-icon-button
              (click)="theme.toggle()"
              [matTooltip]="(theme.isDark() ? 'nav.lightMode' : 'nav.darkMode') | transloco"
            >
              <mat-icon>{{ theme.isDark() ? 'light_mode' : 'dark_mode' }}</mat-icon>
            </button>

            <button mat-icon-button class="mobile-only" [matMenuTriggerFor]="mobileMoreMenu" aria-label="Account">
              <mat-icon>account_circle</mat-icon>
            </button>
            <mat-menu #mobileMoreMenu="matMenu">
              <div class="menu-user-meta">
                <strong>{{ auth.user()?.displayName }}</strong>
                <div class="muted">{{ auth.user()?.email }}</div>
              </div>
              <mat-divider />
              <a mat-menu-item routerLink="/event-types">
                <mat-icon>tune</mat-icon>
                <span>{{ 'nav.eventTypes' | transloco }}</span>
              </a>
              @if (auth.isAdmin()) {
                <a mat-menu-item routerLink="/users">
                  <mat-icon>group</mat-icon>
                  <span>{{ 'nav.users' | transloco }}</span>
                </a>
              }
              <mat-divider />
              <button mat-menu-item (click)="auth.logout()">
                <mat-icon>logout</mat-icon>
                <span>{{ 'nav.logout' | transloco }}</span>
              </button>
            </mat-menu>
          </header>

          <main class="content-area">
            <router-outlet />
          </main>
        </div>

        <!-- Mobile Bottom Navigation Bar -->
        <nav class="mobile-bottom-nav">
          <a routerLink="/timeline" routerLinkActive="active" class="bottom-item">
            <mat-icon>view_timeline</mat-icon>
            <span>{{ 'nav.timeline' | transloco }}</span>
          </a>
          <a routerLink="/dashboard" routerLinkActive="active" class="bottom-item">
            <mat-icon>space_dashboard</mat-icon>
            <span>{{ 'nav.dashboard' | transloco }}</span>
          </a>
          <a routerLink="/children" routerLinkActive="active" class="bottom-item">
            <mat-icon>child_care</mat-icon>
            <span>{{ 'nav.children' | transloco }}</span>
          </a>
          <a routerLink="/home-assistant" routerLinkActive="active" class="bottom-item">
            <mat-icon>home</mat-icon>
            <span>HA</span>
          </a>
        </nav>
      </div>
    } @else {
      <router-outlet />
    }
  `,
  styles: [
    `
      .app-shell {
        display: flex;
        min-height: 100vh;
        background: var(--app-surface);
      }

      .desktop-sidebar {
        width: 256px;
        flex-shrink: 0;
        position: sticky;
        top: 0;
        height: 100vh;
        display: flex;
        flex-direction: column;
        padding: 20px 14px;
        background: var(--app-card-bg);
        border-right: 1px solid var(--app-border);
      }

      .brand-link {
        display: flex;
        align-items: center;
        gap: 12px;
        text-decoration: none;
        color: var(--app-text);
        padding: 6px 10px 22px;
      }

      .brand-mark {
        width: 38px;
        height: 38px;
        border-radius: 12px;
        background: var(--app-gradient);
        color: #fff;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        box-shadow: 0 6px 16px rgba(0, 131, 143, 0.28);

        &.small {
          width: 32px;
          height: 32px;
          border-radius: 10px;
          mat-icon { font-size: 19px; width: 19px; height: 19px; }
        }
      }

      .brand-text {
        font-size: 1.2rem;
        font-weight: 800;
        letter-spacing: -0.03em;
      }

      .side-nav {
        display: flex;
        flex-direction: column;
        gap: 4px;
        flex: 1;
      }

      .nav-pill {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 11px 14px;
        border-radius: 14px;
        text-decoration: none;
        color: var(--app-muted);
        font-weight: 600;
        font-size: 0.93rem;
        transition: background 150ms ease, color 150ms ease, transform 150ms ease;

        mat-icon {
          font-size: 21px;
          width: 21px;
          height: 21px;
        }

        &:hover {
          background: var(--app-primary-soft);
          color: var(--app-text);
        }

        &.active {
          background: var(--app-primary-soft);
          color: var(--app-primary);
        }
      }

      .sidebar-footer {
        padding-top: 12px;
        border-top: 1px solid var(--app-border);
      }

      .user-card {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 6px 8px;
        border-radius: 14px;
      }

      .user-avatar {
        width: 36px;
        height: 36px;
        border-radius: 12px;
        background: var(--app-accent-soft);
        color: var(--app-accent);
        display: inline-flex;
        align-items: center;
        justify-content: center;
        font-weight: 800;
        flex-shrink: 0;
      }

      .user-info {
        flex: 1;
        min-width: 0;
      }

      .user-display {
        font-weight: 700;
        font-size: 0.88rem;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }

      .user-role {
        font-size: 0.72rem;
        text-transform: uppercase;
        letter-spacing: 0.04em;
      }

      .app-main {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
      }

      .glass-header {
        position: sticky;
        top: 0;
        z-index: 20;
        height: 60px;
        display: flex;
        align-items: center;
        gap: 6px;
        padding: 0 20px;
        background: var(--app-surface-elevated);
        backdrop-filter: blur(14px);
        -webkit-backdrop-filter: blur(14px);
        border-bottom: 1px solid var(--app-border);
      }

      .mobile-brand {
        display: none;
        align-items: center;
        gap: 10px;
        text-decoration: none;
        color: var(--app-text);
        font-weight: 800;
        font-size: 1.08rem;
        letter-spacing: -0.02em;
      }

      .header-chip {
        min-width: auto !important;
        padding: 0 10px !important;
      }

      .mobile-only {
        display: none;
      }

      .menu-user-meta {
        padding: 10px 16px;
        font-size: 0.85rem;
      }

      .content-area {
        flex: 1;
      }

      .mobile-bottom-nav {
        display: none;
        position: fixed;
        left: 0;
        right: 0;
        bottom: 0;
        z-index: 25;
        height: 64px;
        padding: 4px 8px env(safe-area-inset-bottom);
        background: var(--app-surface-elevated);
        backdrop-filter: blur(16px);
        -webkit-backdrop-filter: blur(16px);
        border-top: 1px solid var(--app-border);
        justify-content: space-around;
        align-items: center;
      }

      .bottom-item {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 2px;
        padding: 6px 14px;
        border-radius: 14px;
        text-decoration: none;
        color: var(--app-muted);
        font-size: 0.7rem;
        font-weight: 600;
        transition: color 140ms ease, background 140ms ease;

        mat-icon { font-size: 22px; width: 22px; height: 22px; }

        &.active {
          color: var(--app-primary);
          background: var(--app-primary-soft);
        }
      }

      @media (max-width: 820px) {
        .desktop-sidebar { display: none; }
        .mobile-brand { display: inline-flex; }
        .mobile-only { display: inline-flex; }
        .mobile-bottom-nav { display: flex; }
        .glass-header { padding: 0 12px; }
      }
    `,
  ],
})
export class AppComponent {
  readonly auth = inject(AuthService);
  readonly theme = inject(ThemeService);
  private readonly transloco = inject(TranslocoService);

  readonly currentLang = signal(this.transloco.getActiveLang());

  setLang(lang: 'de' | 'en') {
    this.transloco.setActiveLang(lang);
    this.currentLang.set(lang);
    localStorage.setItem('sproutscout_lang', lang);
  }
}
