import { CommonModule } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslocoModule, TranslocoService } from '@jsverse/transloco';
import { APP_VERSION } from '@sproutscout/shared';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { ThemeService } from '../../core/theme.service';
import { ChildrenComponent } from '../children/children.component';
import { EventTypesComponent } from '../event-types/event-types.component';
import { HomeAssistantComponent } from '../home-assistant/home-assistant.component';
import { UsersComponent } from '../users/users.component';

export type SettingsTab = 'children' | 'event-types' | 'ha' | 'users';

@Component({
  selector: 'app-settings',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    TranslocoModule,
    MatButtonModule,
    MatIconModule,
    ChildrenComponent,
    EventTypesComponent,
    HomeAssistantComponent,
    UsersComponent,
  ],
  template: `
    <div class="page-container backstage-page">
      <!-- Top Backstage Header -->
      <div class="backstage-top">
        <div>
          <a routerLink="/dashboard" class="back-crumb">
            <mat-icon>arrow_back</mat-icon>
            <span>{{ 'settings.backToTrack' | transloco }}</span>
          </a>
          <h1>{{ 'settings.title' | transloco }}</h1>
          <p class="subtitle">{{ 'settings.subtitle' | transloco }} · v{{ appVersion }}</p>
        </div>
      </div>

      <!-- Profile & Quick Preferences Bento -->
      <section class="prefs-bento">
        <div class="profile-tile">
          <span class="profile-orb">
            {{ (auth.user()?.displayName || 'U').slice(0, 1).toUpperCase() }}
          </span>
          <div class="profile-meta">
            <div class="name-row">
              <strong>{{ auth.user()?.displayName }}</strong>
              <span class="role-badge">{{ auth.user()?.role }}</span>
            </div>
            <span class="muted email-text">{{ auth.user()?.email }}</span>
          </div>
          <button type="button" class="logout-pill" (click)="auth.logout()">
            <mat-icon>logout</mat-icon>
            <span class="hide-xs">{{ 'nav.logout' | transloco }}</span>
          </button>
        </div>

        <div class="controls-strip">
          <!-- Theme Toggle -->
          <div class="pref-group">
            <span class="pref-lbl">{{ 'settings.appearance' | transloco }}</span>
            <div class="seg-pills">
              <button
                type="button"
                [class.active]="!theme.isDark()"
                (click)="theme.isDark() && theme.toggle()"
              >
                <mat-icon>light_mode</mat-icon>
                <span>Light</span>
              </button>
              <button
                type="button"
                [class.active]="theme.isDark()"
                (click)="!theme.isDark() && theme.toggle()"
              >
                <mat-icon>dark_mode</mat-icon>
                <span>Dark</span>
              </button>
            </div>
          </div>

          <!-- Language Toggle -->
          <div class="pref-group">
            <span class="pref-lbl">{{ 'settings.language' | transloco }}</span>
            <div class="seg-pills">
              <button type="button" [class.active]="currentLang() === 'de'" (click)="setLang('de')">
                DE
              </button>
              <button type="button" [class.active]="currentLang() === 'en'" (click)="setLang('en')">
                EN
              </button>
            </div>
          </div>

          <!-- Full Export -->
          <div class="pref-group">
            <span class="pref-lbl">{{ 'settings.dataExport' | transloco }}</span>
            <div class="seg-pills">
              <a [href]="api.exportUrl('csv', {})" target="_blank" class="export-link">
                <mat-icon>download</mat-icon>
                <span>CSV</span>
              </a>
              <a [href]="api.exportUrl('json', {})" target="_blank" class="export-link">
                <mat-icon>data_object</mat-icon>
                <span>JSON</span>
              </a>
            </div>
          </div>
        </div>
      </section>

      <!-- Encapsulated Module Navigation Pills -->
      <nav class="module-tabs" aria-label="Settings sections">
        <button
          type="button"
          class="mod-tab"
          [class.active]="activeTab() === 'children'"
          (click)="selectTab('children')"
        >
          <mat-icon>child_care</mat-icon>
          <span>{{ 'settings.tabChildren' | transloco }}</span>
        </button>

        <button
          type="button"
          class="mod-tab"
          [class.active]="activeTab() === 'event-types'"
          (click)="selectTab('event-types')"
        >
          <mat-icon>tune</mat-icon>
          <span>{{ 'settings.tabEventTypes' | transloco }}</span>
        </button>

        <button
          type="button"
          class="mod-tab"
          [class.active]="activeTab() === 'ha'"
          (click)="selectTab('ha')"
        >
          <mat-icon>sensors</mat-icon>
          <span>{{ 'settings.tabHa' | transloco }}</span>
        </button>

        @if (auth.isAdmin()) {
          <button
            type="button"
            class="mod-tab"
            [class.active]="activeTab() === 'users'"
            (click)="selectTab('users')"
          >
            <mat-icon>group</mat-icon>
            <span>{{ 'settings.tabUsers' | transloco }}</span>
          </button>
        }
      </nav>

      <!-- Active Settings Module Panel -->
      <section class="module-stage">
        @switch (activeTab()) {
          @case ('children') {
            <app-children [embedded]="true" />
          }
          @case ('event-types') {
            <app-event-types [embedded]="true" />
          }
          @case ('ha') {
            <app-home-assistant [embedded]="true" />
          }
          @case ('users') {
            @if (auth.isAdmin()) {
              <app-users [embedded]="true" />
            }
          }
        }
      </section>
    </div>
  `,
  styles: [
    `
      .backstage-page {
        display: flex;
        flex-direction: column;
        gap: 18px;
      }

      .back-crumb {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        margin-bottom: 6px;
        font-size: 0.82rem;
        font-weight: 700;
        color: var(--app-primary);
        text-decoration: none;
        mat-icon { font-size: 17px; width: 17px; height: 17px; }
      }

      .backstage-top h1 {
        margin: 0;
        font-family: var(--app-font-display);
        font-size: 1.7rem;
        font-weight: 700;
        letter-spacing: -0.03em;
      }
      .backstage-top .subtitle {
        margin: 3px 0 0;
        font-size: 0.88rem;
        color: var(--app-muted);
      }

      /* Preferences Bento */
      .prefs-bento {
        display: flex;
        flex-direction: column;
        gap: 12px;
        padding: 16px;
        border-radius: 26px;
        background: var(--app-card-bg);
        border: 1px solid var(--app-border);
        box-shadow: var(--app-shadow-sm);
      }

      .profile-tile {
        display: flex;
        align-items: center;
        gap: 12px;
        padding-bottom: 14px;
        border-bottom: 1px solid var(--app-border);
      }
      .profile-orb {
        width: 46px;
        height: 46px;
        border-radius: 16px;
        background: var(--app-gradient-orb);
        color: #fff;
        font-family: var(--app-font-display);
        font-size: 1.2rem;
        font-weight: 700;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
      }
      .profile-meta {
        flex: 1;
        min-width: 0;
      }
      .name-row {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px;
        strong { font-size: 1rem; }
      }
      .role-badge {
        font-size: 0.68rem;
        font-weight: 800;
        padding: 2px 8px;
        border-radius: 999px;
        background: var(--app-pill-bg);
        color: var(--app-primary);
        letter-spacing: 0.04em;
      }
      .email-text {
        font-size: 0.82rem;
        display: block;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .logout-pill {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        height: 38px;
        padding: 0 14px;
        border-radius: 12px;
        border: 1px solid var(--app-border);
        background: var(--app-surface);
        color: var(--app-text);
        font: inherit;
        font-size: 0.83rem;
        font-weight: 700;
        cursor: pointer;
        mat-icon { font-size: 18px; width: 18px; height: 18px; }
        &:hover { border-color: #ef4444; color: #ef4444; }
      }

      .controls-strip {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
      }
      .pref-group {
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .pref-lbl {
        font-size: 0.76rem;
        font-weight: 800;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        color: var(--app-muted);
      }
      .seg-pills {
        display: inline-flex;
        padding: 3px;
        border-radius: 13px;
        background: var(--app-surface);
        border: 1px solid var(--app-border);
        gap: 3px;

        button,
        .export-link {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          height: 32px;
          padding: 0 11px;
          border-radius: 10px;
          border: none;
          background: transparent;
          color: var(--app-muted);
          text-decoration: none;
          font: inherit;
          font-size: 0.79rem;
          font-weight: 700;
          cursor: pointer;
          transition: all 140ms ease;

          mat-icon { font-size: 15px; width: 15px; height: 15px; }

          &.active,
          &:hover {
            background: var(--app-card-bg);
            color: var(--app-text);
            box-shadow: var(--app-shadow-sm);
          }
          &.active {
            color: var(--app-primary);
          }
        }
      }

      /* Module Tabs */
      .module-tabs {
        display: flex;
        gap: 8px;
        overflow-x: auto;
        padding: 2px 2px 4px;
        scrollbar-width: none;
        &::-webkit-scrollbar { display: none; }
      }
      .mod-tab {
        flex: 1 1 auto;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        height: 44px;
        padding: 0 16px;
        border-radius: 16px;
        border: 1.5px solid var(--app-border);
        background: var(--app-card-bg);
        color: var(--app-muted);
        font: inherit;
        font-size: 0.86rem;
        font-weight: 700;
        white-space: nowrap;
        cursor: pointer;
        transition: all 150ms ease;

        mat-icon { font-size: 19px; width: 19px; height: 19px; }

        &.active {
          border-color: var(--app-primary);
          background: var(--app-primary-soft);
          color: var(--app-primary);
        }
        &:active { transform: scale(0.97); }
      }

      .module-stage {
        padding-top: 2px;
      }

      @media (max-width: 520px) {
        .hide-xs { display: none; }
      }
    `,
  ],
})
export class SettingsComponent implements OnInit {
  readonly auth = inject(AuthService);
  readonly theme = inject(ThemeService);
  readonly api = inject(ApiService);
  readonly appVersion = APP_VERSION;
  private readonly transloco = inject(TranslocoService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly activeTab = signal<SettingsTab>('children');
  readonly currentLang = signal(this.transloco.getActiveLang());

  ngOnInit(): void {
    const routeDefault = this.route.snapshot.data?.['defaultTab'] as SettingsTab | undefined;
    if (routeDefault) {
      this.activeTab.set(routeDefault);
    }
    this.route.queryParamMap.subscribe((params) => {
      const tab = params.get('tab') as SettingsTab | null;
      if (tab && ['children', 'event-types', 'ha', 'users'].includes(tab)) {
        if (tab === 'users' && !this.auth.isAdmin()) {
          this.activeTab.set('children');
        } else {
          this.activeTab.set(tab);
        }
      }
    });
  }

  selectTab(tab: SettingsTab): void {
    this.activeTab.set(tab);
    this.router.navigate(['/settings'], {
      queryParams: { tab },
      replaceUrl: true,
    });
  }

  setLang(lang: 'de' | 'en'): void {
    this.transloco.setActiveLang(lang);
    this.currentLang.set(lang);
    localStorage.setItem('sproutscout_lang', lang);
  }
}
