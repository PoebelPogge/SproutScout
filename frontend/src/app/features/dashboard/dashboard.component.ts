import { CommonModule } from '@angular/common';
import { Component, computed, effect, inject, OnInit, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { RouterLink } from '@angular/router';
import { TranslocoModule, TranslocoService } from '@jsverse/transloco';
import {
  ChildDto,
  DashboardChildSummaryDto,
  EventDto,
  EventFieldDefinition,
  EventFieldValues,
  EventTypeDto,
} from '@sproutscout/shared';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { ActiveLiveTimer, TrackerStateService } from '../../core/tracker-state.service';
import { EventDialogComponent, EventDialogData } from '../events/event-dialog.component';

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
    MatTooltipModule,
  ],
  template: `
    <div class="page-container cockpit-page">
      @if (loading() && summaries().length === 0) {
        <div class="center-spin"><mat-spinner diameter="38" /></div>
      } @else if (summaries().length === 0) {
        <!-- First-Run Onboarding Card -->
        <div class="onboarding-hero">
          <div class="hero-orb">
            <mat-icon>eco</mat-icon>
          </div>
          <h1>SproutScout</h1>
          <p class="muted">{{ 'dashboard.noChildren' | transloco }}</p>
          @if (auth.canWrite()) {
            <a class="cta-pill-btn" routerLink="/settings" [queryParams]="{ tab: 'children' }">
              <mat-icon>add</mat-icon>
              <span>{{ 'dashboard.addFirstChild' | transloco }}</span>
            </a>
          }
        </div>
      } @else {
        <!-- Greeting & Compact Rhythm Header -->
        <section class="cockpit-greeting">
          <div class="greet-copy">
            <span class="greet-eyebrow">{{ greetingKey() | transloco }}{{ firstName() ? ', ' + firstName() : '' }}</span>
            <h1>
              @if (focusedSummary(); as fs) {
                {{ fs.child.name }}
                <span class="age-pill">{{ formatAge(fs.child.birthDate) }}</span>
              } @else {
                {{ 'dashboard.title' | transloco }}
              }
            </h1>
          </div>

          @if (focusedSummary(); as fs) {
            <div class="today-counter-orb" [matTooltip]="'dashboard.todayEvents' | transloco">
              <span class="orb-num">{{ totalTodayCount(fs) }}</span>
              <span class="orb-lbl">{{ 'common.today' | transloco }}</span>
            </div>
          }
        </section>

        <!-- Child Orbit Switcher (when > 1 child, or quick profile pill) -->
        @if (summaries().length > 1) {
          <div class="child-orbit-bar">
            @for (s of summaries(); track s.child.id) {
              <button
                type="button"
                class="orbit-pill"
                [class.active]="activeChildId() === s.child.id"
                [style.--c-color]="s.child.color"
                (click)="selectChild(s.child.id)"
              >
                <span class="orbit-avatar" [style.background]="s.child.color">
                  {{ s.child.name.slice(0, 1).toUpperCase() }}
                </span>
                <span class="orbit-name">{{ s.child.name }}</span>
              </button>
            }
            <button
              type="button"
              class="orbit-pill"
              [class.active]="activeChildId() === '__ALL__'"
              (click)="selectChild('__ALL__')"
            >
              <mat-icon class="all-ic">diversity_1</mat-icon>
              <span class="orbit-name">{{ 'common.all' | transloco }}</span>
            </button>
          </div>
        }

        <!-- Active Live Stopwatches -->
        @if (tracker.hasRunningTimers()) {
          <section class="live-timers-stack">
            @for (timer of tracker.activeTimers(); track timer.id) {
              <div class="live-timer-banner" [style.--t-color]="timer.color">
                <div class="timer-pulse-icon" [style.background]="timer.color">
                  <span class="pulse-halo" [style.borderColor]="timer.color"></span>
                  <mat-icon>{{ timer.icon }}</mat-icon>
                </div>

                <div class="timer-meta">
                  <div class="timer-title-row">
                    <strong>{{ timer.eventTypeName }}</strong>
                    <span class="timer-child-tag">
                      <span class="dot" [style.background]="timer.childColor"></span>
                      {{ timer.childName }}
                    </span>
                  </div>
                  <div class="timer-sub muted">
                    {{ 'dashboard.startedAt' | transloco : { time: (timer.startedAt | date : 'HH:mm') } }}
                  </div>
                </div>

                <div class="timer-clock">{{ tracker.formatElapsed(timer.startedAt) }}</div>

                <div class="timer-actions">
                  <button
                    type="button"
                    class="timer-stop-btn"
                    (click)="finishTimer(timer)"
                  >
                    <mat-icon>stop_rounded</mat-icon>
                    <span class="hide-xs">{{ 'dashboard.timerStopSave' | transloco }}</span>
                  </button>
                  <button
                    type="button"
                    class="timer-discard-btn"
                    [matTooltip]="'dashboard.timerDiscard' | transloco"
                    (click)="tracker.discardTimer(timer.id)"
                  >
                    <mat-icon>close</mat-icon>
                  </button>
                </div>
              </div>
            }
          </section>
        }

        <!-- Visible Child Pad(s) -->
        @for (summary of visibleSummaries(); track summary.child.id) {
          <section class="launchpad-section">
            @if (visibleSummaries().length > 1) {
              <div class="multi-child-header">
                <span class="mini-avatar" [style.background]="summary.child.color">
                  {{ summary.child.name.slice(0, 1).toUpperCase() }}
                </span>
                <h2>{{ summary.child.name }}</h2>
                <span class="muted">{{ formatAge(summary.child.birthDate) }}</span>
              </div>
            }

            @if (auth.canWrite()) {
              <div class="hint-strip">
                <mat-icon>touch_app</mat-icon>
                <span>{{ 'dashboard.tapHint' | transloco }}</span>
              </div>
            }

            <!-- Tactile Bento Launchpad Grid -->
            <div class="bento-launchpad">
              @for (item of summary.recurringItems; track item.eventType.id) {
                <div
                  class="bento-pad"
                  [class.interactive]="auth.canWrite()"
                  [class.just-logged]="justLoggedKey() === summary.child.id + '_' + item.eventType.id"
                  [class.has-timer]="!!tracker.isTimerRunning(summary.child.id, item.eventType.id)"
                  [style.--pad-color]="item.eventType.color"
                  (click)="auth.canWrite() ? quickLog(summary.child, item.eventType) : null"
                >
                  <!-- Ambient corner glow -->
                  <div class="pad-glow"></div>

                  <!-- Top Row: Icon + Micro Controls -->
                  <div class="pad-top">
                    <div
                      class="pad-icon"
                      [style.background]="item.eventType.color + '20'"
                      [style.color]="item.eventType.color"
                    >
                      @if (justLoggedKey() === summary.child.id + '_' + item.eventType.id) {
                        <mat-icon class="pop-check">check_rounded</mat-icon>
                      } @else {
                        <mat-icon>{{ item.eventType.icon }}</mat-icon>
                      }
                    </div>

                    <div class="pad-controls" (click)="$event.stopPropagation()">
                      @if (item.todayCount > 0) {
                        <span class="count-badge">{{ item.todayCount }}×</span>
                      }
                      @if (auth.canWrite() && item.eventType.hasDuration) {
                        <button
                          type="button"
                          class="pad-micro-btn"
                          [class.timer-on]="!!tracker.isTimerRunning(summary.child.id, item.eventType.id)"
                          [matTooltip]="'dashboard.timerStart' | transloco"
                          (click)="toggleTimer(summary.child, item.eventType)"
                        >
                          <mat-icon>{{
                            tracker.isTimerRunning(summary.child.id, item.eventType.id)
                              ? 'timer'
                              : 'play_arrow_rounded'
                          }}</mat-icon>
                        </button>
                      }
                      @if (auth.canWrite()) {
                        <button
                          type="button"
                          class="pad-micro-btn"
                          [matTooltip]="'common.details' | transloco"
                          (click)="openEventDialog(summary.child.id, item.eventType.id, 'RECURRING')"
                        >
                          <mat-icon>more_horiz</mat-icon>
                        </button>
                      }
                    </div>
                  </div>

                  <!-- Main Info -->
                  <div class="pad-body">
                    <div class="pad-title">{{ item.eventType.name }}</div>
                    <div class="pad-last">
                      @if (item.lastEvent) {
                        <span class="rel-time">{{ formatRelative(item.lastEvent.occurredAt) }}</span>
                        @if (lastEventSnippet(item.lastEvent, item.eventType); as snippet) {
                          <span class="last-snippet">· {{ snippet }}</span>
                        }
                      } @else {
                        <span class="never-text">{{ 'common.never' | transloco }}</span>
                      }
                    </div>
                  </div>

                  <!-- Optional Inline 1-Tap Quick Sub-Presets (e.g. Nass / Voll / Beides) -->
                  @if (auth.canWrite() && primarySelectField(item.eventType); as selField) {
                    <div class="pad-subpresets" (click)="$event.stopPropagation()">
                      @for (opt of (selField.options || []).slice(0, 3); track opt) {
                        <button
                          type="button"
                          class="subpreset-chip"
                          (click)="quickLog(summary.child, item.eventType, { key: selField.key, value: opt })"
                        >
                          {{ opt }}
                        </button>
                      }
                    </div>
                  }
                </div>
              }
            </div>

            <!-- Milestones & Special Moments Carousel -->
            <div class="milestones-showcase">
              <div class="showcase-header">
                <h3>
                  <mat-icon>auto_awesome</mat-icon>
                  <span>{{ 'dashboard.recentOneTime' | transloco }}</span>
                </h3>
              </div>

              <div class="moments-strip">
                @if (auth.canWrite()) {
                  <button
                    type="button"
                    class="moment-add-card"
                    (click)="openEventDialog(summary.child.id, undefined, 'ONE_TIME')"
                  >
                    <span class="moment-add-orb">
                      <mat-icon>auto_awesome</mat-icon>
                    </span>
                    <span class="moment-add-label">{{ 'dashboard.logMilestone' | transloco }}</span>
                  </button>
                }

                @for (ev of summary.recentOneTimeEvents; track ev.id) {
                  <div class="moment-card" (click)="auth.canWrite() ? openEditEvent(ev) : null">
                    <div class="moment-ic">
                      <mat-icon>{{ ev.eventType?.icon || 'auto_awesome' }}</mat-icon>
                    </div>
                    <div class="moment-copy">
                      <strong>{{ ev.title }}</strong>
                      <span class="muted">{{ ev.occurredAt | date : 'mediumDate' }}</span>
                    </div>
                  </div>
                }
              </div>
            </div>
          </section>
        }
      }
    </div>
  `,
  styles: [
    `
      .cockpit-page {
        display: flex;
        flex-direction: column;
        gap: 16px;
      }

      .center-spin {
        display: flex;
        justify-content: center;
        padding: 64px 0;
      }

      /* Onboarding Hero */
      .onboarding-hero {
        margin-top: 32px;
        padding: 48px 24px;
        border-radius: 32px;
        background: var(--app-card-bg);
        border: 1px solid var(--app-border);
        box-shadow: var(--app-shadow-md);
        text-align: center;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 12px;

        h1 {
          margin: 6px 0 0;
          font-family: var(--app-font-display);
          font-size: 1.9rem;
          letter-spacing: -0.03em;
        }
        p {
          max-width: 360px;
          margin: 0 0 8px;
          line-height: 1.5;
        }
      }
      .hero-orb {
        width: 72px;
        height: 72px;
        border-radius: 24px;
        background: var(--app-gradient-orb);
        color: #fff;
        display: flex;
        align-items: center;
        justify-content: center;
        box-shadow: 0 14px 32px rgba(var(--app-primary-rgb), 0.32);
        mat-icon { font-size: 36px; width: 36px; height: 36px; }
      }
      .cta-pill-btn {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        padding: 13px 22px;
        border-radius: 999px;
        background: var(--app-gradient-orb);
        color: #fff;
        text-decoration: none;
        font-weight: 800;
        box-shadow: 0 10px 26px rgba(var(--app-primary-rgb), 0.28);
      }

      /* Greeting Header */
      .cockpit-greeting {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 4px 2px 0;
      }
      .greet-eyebrow {
        font-size: 0.82rem;
        font-weight: 700;
        color: var(--app-muted);
        letter-spacing: 0.01em;
      }
      .greet-copy h1 {
        margin: 2px 0 0;
        font-family: var(--app-font-display);
        font-size: 1.75rem;
        font-weight: 700;
        letter-spacing: -0.03em;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 10px;
      }
      .age-pill {
        font-family: 'Plus Jakarta Sans', sans-serif;
        font-size: 0.78rem;
        font-weight: 700;
        padding: 4px 11px;
        border-radius: 999px;
        background: var(--app-pill-bg);
        color: var(--app-primary);
        letter-spacing: 0;
      }
      .today-counter-orb {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        min-width: 62px;
        height: 62px;
        padding: 0 12px;
        border-radius: 22px;
        background: var(--app-card-bg);
        border: 1px solid var(--app-border);
        box-shadow: var(--app-shadow-sm);
      }
      .orb-num {
        font-family: var(--app-font-display);
        font-size: 1.3rem;
        font-weight: 700;
        line-height: 1.1;
        color: var(--app-primary);
      }
      .orb-lbl {
        font-size: 0.67rem;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        color: var(--app-muted);
      }

      /* Child Orbit Bar */
      .child-orbit-bar {
        display: flex;
        gap: 8px;
        overflow-x: auto;
        padding: 2px 2px 4px;
        scrollbar-width: none;
        &::-webkit-scrollbar { display: none; }
      }
      .orbit-pill {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        padding: 6px 14px 6px 6px;
        border-radius: 999px;
        border: 1.5px solid var(--app-border);
        background: var(--app-card-bg);
        color: var(--app-text);
        font: inherit;
        font-size: 0.86rem;
        font-weight: 700;
        cursor: pointer;
        white-space: nowrap;
        box-shadow: var(--app-shadow-sm);
        transition: all 160ms cubic-bezier(0.22, 1, 0.36, 1);

        .all-ic {
          font-size: 18px;
          width: 28px;
          height: 28px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          border-radius: 50%;
          background: var(--app-surface);
          color: var(--app-muted);
        }

        &.active {
          border-color: var(--c-color, var(--app-primary));
          background: color-mix(in srgb, var(--c-color, var(--app-primary)) 13%, var(--app-card-bg));
          transform: translateY(-1px);
        }
        &:active { transform: scale(0.96); }
      }
      .orbit-avatar {
        width: 28px;
        height: 28px;
        border-radius: 50%;
        color: #fff;
        font-size: 0.8rem;
        font-weight: 800;
        display: inline-flex;
        align-items: center;
        justify-content: center;
      }

      /* Live Stopwatch Stack */
      .live-timers-stack {
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .live-timer-banner {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 12px 14px;
        border-radius: 22px;
        background: color-mix(in srgb, var(--t-color, var(--app-primary)) 10%, var(--app-card-bg));
        border: 1.5px solid color-mix(in srgb, var(--t-color, var(--app-primary)) 38%, transparent);
        box-shadow: var(--app-shadow-md);
        animation: pop-in 200ms ease-out;
      }
      .timer-pulse-icon {
        position: relative;
        width: 42px;
        height: 42px;
        border-radius: 14px;
        color: #fff;
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;

        .pulse-halo {
          position: absolute;
          inset: -4px;
          border-radius: 18px;
          border: 2px solid;
          animation: pulse-ring 1.8s cubic-bezier(0.215, 0.61, 0.355, 1) infinite;
        }
      }
      .timer-meta {
        flex: 1;
        min-width: 0;
      }
      .timer-title-row {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 6px;
        strong { font-size: 0.94rem; }
      }
      .timer-child-tag {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        font-size: 0.74rem;
        font-weight: 700;
        padding: 1px 8px;
        border-radius: 999px;
        background: var(--app-card-bg);
        .dot { width: 7px; height: 7px; border-radius: 50%; }
      }
      .timer-sub { font-size: 0.76rem; }
      .timer-clock {
        font-family: var(--app-font-display);
        font-size: 1.2rem;
        font-weight: 700;
        font-variant-numeric: tabular-nums;
        letter-spacing: -0.02em;
      }
      .timer-actions {
        display: flex;
        align-items: center;
        gap: 6px;
      }
      .timer-stop-btn {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        height: 38px;
        padding: 0 13px;
        border-radius: 13px;
        border: none;
        background: var(--app-text);
        color: var(--app-card-bg);
        font: inherit;
        font-size: 0.8rem;
        font-weight: 800;
        cursor: pointer;
        mat-icon { font-size: 19px; width: 19px; height: 19px; }
        &:active { transform: scale(0.95); }
      }
      .timer-discard-btn {
        width: 34px;
        height: 34px;
        border-radius: 11px;
        border: 1px solid var(--app-border);
        background: var(--app-card-bg);
        color: var(--app-muted);
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        mat-icon { font-size: 17px; width: 17px; height: 17px; }
      }

      /* Launchpad Section */
      .launchpad-section {
        display: flex;
        flex-direction: column;
        gap: 12px;
        margin-bottom: 12px;
      }
      .multi-child-header {
        display: flex;
        align-items: center;
        gap: 10px;
        margin-top: 8px;
        h2 {
          margin: 0;
          font-family: var(--app-font-display);
          font-size: 1.25rem;
        }
      }
      .mini-avatar {
        width: 32px;
        height: 32px;
        border-radius: 11px;
        color: #fff;
        font-weight: 800;
        display: inline-flex;
        align-items: center;
        justify-content: center;
      }

      .hint-strip {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        font-size: 0.76rem;
        font-weight: 600;
        color: var(--app-muted);
        padding-left: 2px;
        mat-icon { font-size: 15px; width: 15px; height: 15px; color: var(--app-primary); }
      }

      /* Tactile Bento Launchpad */
      .bento-launchpad {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 12px;
      }
      @media (min-width: 720px) {
        .bento-launchpad {
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 14px;
        }
      }

      .bento-pad {
        position: relative;
        overflow: hidden;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        gap: 14px;
        min-height: 142px;
        padding: 15px;
        border-radius: 26px;
        background: var(--app-card-bg);
        border: 1px solid var(--app-border);
        box-shadow: var(--app-shadow-sm);
        user-select: none;
        transition:
          transform 160ms cubic-bezier(0.22, 1, 0.36, 1),
          box-shadow 180ms ease,
          border-color 180ms ease;

        &.interactive {
          cursor: pointer;

          &:hover {
            transform: translateY(-2px);
            box-shadow: var(--app-shadow-md);
            border-color: color-mix(in srgb, var(--pad-color, var(--app-primary)) 40%, var(--app-border));
          }
          &:active {
            transform: scale(0.965);
          }
        }

        &.just-logged {
          border-color: var(--pad-color, var(--app-primary));
          background: color-mix(in srgb, var(--pad-color, var(--app-primary)) 11%, var(--app-card-bg));
        }

        &.has-timer {
          border-color: var(--pad-color, var(--app-primary));
        }
      }

      .pad-glow {
        position: absolute;
        top: -28px;
        left: -28px;
        width: 110px;
        height: 110px;
        border-radius: 50%;
        background: radial-gradient(circle, var(--pad-color, var(--app-primary)) 0%, transparent 72%);
        opacity: 0.13;
        pointer-events: none;
      }

      .pad-top {
        position: relative;
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 6px;
      }
      .pad-icon {
        width: 44px;
        height: 44px;
        border-radius: 15px;
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        mat-icon { font-size: 23px; width: 23px; height: 23px; }
      }
      .pop-check {
        animation: pop-in 180ms ease-out;
      }

      .pad-controls {
        display: flex;
        align-items: center;
        gap: 4px;
      }
      .count-badge {
        font-family: var(--app-font-display);
        font-size: 0.74rem;
        font-weight: 700;
        padding: 3px 8px;
        border-radius: 999px;
        background: var(--app-surface);
        color: var(--app-text);
        border: 1px solid var(--app-border);
      }
      .pad-micro-btn {
        width: 32px;
        height: 32px;
        border-radius: 11px;
        border: 1px solid var(--app-border);
        background: var(--app-surface);
        color: var(--app-muted);
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        transition: all 140ms ease;

        mat-icon { font-size: 18px; width: 18px; height: 18px; }

        &:hover {
          color: var(--app-text);
          border-color: var(--app-border-strong);
        }
        &.timer-on {
          background: var(--pad-color, var(--app-primary));
          border-color: var(--pad-color, var(--app-primary));
          color: #fff;
        }
        &:active { transform: scale(0.9); }
      }

      .pad-body {
        position: relative;
        display: flex;
        flex-direction: column;
        gap: 3px;
      }
      .pad-title {
        font-size: 0.98rem;
        font-weight: 800;
        letter-spacing: -0.02em;
        line-height: 1.22;
      }
      .pad-last {
        font-size: 0.8rem;
        font-weight: 600;
        line-height: 1.3;
        display: flex;
        flex-wrap: wrap;
        gap: 4px;
      }
      .rel-time {
        color: var(--pad-color, var(--app-primary));
        font-weight: 700;
      }
      .last-snippet {
        color: var(--app-muted);
      }
      .never-text {
        color: var(--app-muted);
        font-weight: 500;
      }

      /* Inline Sub-Preset Pills */
      .pad-subpresets {
        position: relative;
        display: flex;
        flex-wrap: wrap;
        gap: 5px;
        margin-top: -2px;
      }
      .subpreset-chip {
        flex: 1 1 auto;
        padding: 5px 8px;
        border-radius: 10px;
        border: 1px solid var(--app-border);
        background: var(--app-surface);
        color: var(--app-text);
        font: inherit;
        font-size: 0.73rem;
        font-weight: 700;
        text-align: center;
        cursor: pointer;
        transition: all 130ms ease;

        &:hover {
          border-color: var(--pad-color, var(--app-primary));
          color: var(--pad-color, var(--app-primary));
        }
        &:active {
          transform: scale(0.93);
          background: var(--pad-color, var(--app-primary));
          color: #fff;
        }
      }

      /* Milestones Carousel */
      .milestones-showcase {
        margin-top: 8px;
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .showcase-header h3 {
        margin: 0;
        display: inline-flex;
        align-items: center;
        gap: 6px;
        font-size: 0.82rem;
        font-weight: 800;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        color: var(--app-muted);
        mat-icon { font-size: 17px; width: 17px; height: 17px; color: var(--app-accent-warm); }
      }
      .moments-strip {
        display: flex;
        gap: 10px;
        overflow-x: auto;
        padding: 2px 2px 6px;
        scrollbar-width: none;
        &::-webkit-scrollbar { display: none; }
      }
      .moment-add-card {
        display: inline-flex;
        align-items: center;
        gap: 10px;
        padding: 12px 16px;
        border-radius: 20px;
        border: 1.5px dashed rgba(245, 158, 11, 0.45);
        background: var(--app-gold-soft);
        color: var(--app-text);
        font: inherit;
        font-size: 0.86rem;
        font-weight: 800;
        white-space: nowrap;
        cursor: pointer;
        flex-shrink: 0;
        transition: transform 140ms ease;
        &:active { transform: scale(0.96); }
      }
      .moment-add-orb {
        width: 34px;
        height: 34px;
        border-radius: 12px;
        background: linear-gradient(135deg, #f59e0b, #ea580c);
        color: #fff;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        mat-icon { font-size: 18px; width: 18px; height: 18px; }
      }

      .moment-card {
        display: inline-flex;
        align-items: center;
        gap: 11px;
        padding: 12px 16px;
        border-radius: 20px;
        background: var(--app-card-bg);
        border: 1px solid var(--app-border);
        box-shadow: var(--app-shadow-sm);
        white-space: nowrap;
        flex-shrink: 0;
        cursor: pointer;
        transition: transform 150ms ease;
        &:hover { transform: translateY(-2px); }
      }
      .moment-ic {
        width: 36px;
        height: 36px;
        border-radius: 12px;
        background: var(--app-gold-soft);
        color: var(--app-accent);
        display: inline-flex;
        align-items: center;
        justify-content: center;
        mat-icon { font-size: 19px; width: 19px; height: 19px; }
      }
      .moment-copy {
        display: flex;
        flex-direction: column;
        strong { font-size: 0.88rem; }
        span { font-size: 0.74rem; }
      }

      @media (max-width: 520px) {
        .hide-xs { display: none; }
        .bento-pad {
          padding: 13px;
          min-height: 134px;
          border-radius: 22px;
        }
      }
    `,
  ],
})
export class DashboardComponent implements OnInit {
  readonly auth = inject(AuthService);
  readonly tracker = inject(TrackerStateService);
  private readonly api = inject(ApiService);
  private readonly dialog = inject(MatDialog);
  private readonly snack = inject(MatSnackBar);
  private readonly transloco = inject(TranslocoService);

  readonly loading = signal(true);
  readonly summaries = signal<DashboardChildSummaryDto[]>([]);
  readonly justLoggedKey = signal<string | null>(null);

  readonly activeChildId = computed(() => {
    const list = this.summaries();
    if (list.length === 0) return '';
    const stored = this.tracker.selectedChildId();
    if (stored === '__ALL__') return '__ALL__';
    if (stored && list.some((s) => s.child.id === stored)) {
      return stored;
    }
    return list[0].child.id;
  });

  readonly visibleSummaries = computed(() => {
    const id = this.activeChildId();
    const list = this.summaries();
    if (id === '__ALL__' || !id) return list;
    return list.filter((s) => s.child.id === id);
  });

  readonly focusedSummary = computed(() => {
    const vis = this.visibleSummaries();
    return vis.length === 1 ? vis[0] : null;
  });

  readonly firstName = computed(() => {
    const full = this.auth.user()?.displayName || '';
    return full.split(' ')[0] || '';
  });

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
    await this.load();
  }

  greetingKey(): string {
    const h = new Date(this.tracker.now()).getHours();
    if (h >= 22 || h < 5) return 'dashboard.greetingNight';
    if (h < 11) return 'dashboard.greetingMorning';
    if (h < 18) return 'dashboard.greetingDay';
    return 'dashboard.greetingEvening';
  }

  totalTodayCount(summary: DashboardChildSummaryDto): number {
    return summary.recurringItems.reduce((acc, it) => acc + (it.todayCount || 0), 0);
  }

  selectChild(childId: string) {
    this.tracker.setSelectedChild(childId);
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

  primarySelectField(et: EventTypeDto): EventFieldDefinition | null {
    return et.fieldDefinitions.find((f) => f.type === 'select' && (f.options?.length ?? 0) > 0) ?? null;
  }

  lastEventSnippet(ev: EventDto, et: EventTypeDto): string | null {
    const parts: string[] = [];
    if (ev.durationMinutes) {
      parts.push(`${ev.durationMinutes} ${this.transloco.translate('common.minutes')}`);
    }
    const vals = ev.fieldValues || {};
    for (const def of et.fieldDefinitions) {
      const v = vals[def.key];
      if (v !== undefined && v !== null && v !== '') {
        parts.push(def.unit ? `${v} ${def.unit}` : `${v}`);
        break;
      }
    }
    return parts.length > 0 ? parts.join(' · ') : null;
  }

  toggleTimer(child: ChildDto, eventType: EventTypeDto) {
    const running = this.tracker.isTimerRunning(child.id, eventType.id);
    if (running) {
      this.finishTimer(running);
    } else {
      this.tracker.startTimer(child, eventType);
    }
  }

  async finishTimer(timer: ActiveLiveTimer) {
    const stopped = this.tracker.stopTimer(timer.id);
    if (!stopped) return;

    try {
      const created = await firstValueFrom(
        this.api.createEvents({
          childIds: [stopped.timer.childId],
          eventTypeId: stopped.timer.eventTypeId,
          kind: stopped.timer.kind,
          title: stopped.timer.eventTypeName,
          occurredAt: stopped.timer.startedAt,
          durationMinutes: stopped.durationMinutes,
        }),
      );
      await this.load();
      if (created[0]) {
        this.showPostLogToast(created[0]);
      }
    } catch (err: any) {
      this.snack.open(err?.error?.message || 'Error', 'OK', { duration: 3500 });
    }
  }

  async quickLog(
    child: ChildDto,
    eventType: EventTypeDto,
    presetField?: { key: string; value: string },
  ) {
    const fieldValues: EventFieldValues = {};
    if (presetField) {
      fieldValues[presetField.key] = presetField.value;
    }

    try {
      const key = `${child.id}_${eventType.id}`;
      this.justLoggedKey.set(key);
      setTimeout(() => {
        if (this.justLoggedKey() === key) this.justLoggedKey.set(null);
      }, 1100);

      const created = await firstValueFrom(
        this.api.createEvents({
          childIds: [child.id],
          eventTypeId: eventType.id,
          kind: eventType.kind,
          title: eventType.name,
          occurredAt: new Date().toISOString(),
          fieldValues,
        }),
      );
      await this.load();
      if (created[0]) {
        this.showPostLogToast(created[0], presetField?.value);
      }
    } catch (err: any) {
      this.snack.open(err?.error?.message || 'Error', 'OK', { duration: 3500 });
    }
  }

  private showPostLogToast(createdEvent: EventDto, badge?: string) {
    const suffix = badge ? ` (${badge})` : '';
    const msg = `✓ ${createdEvent.title}${suffix}`;
    const actionLabel = this.transloco.translate('dashboard.addDetailsAction');
    const ref = this.snack.open(msg, actionLabel, { duration: 4500 });
    ref.onAction().subscribe(() => {
      this.openEditEvent(createdEvent);
    });
  }

  openEventDialog(
    preselectedChildId?: string,
    preselectedEventTypeId?: string,
    preselectedKind?: 'ONE_TIME' | 'RECURRING',
  ) {
    const data: EventDialogData = {
      mode: 'create',
      preselectedChildId:
        preselectedChildId ||
        (this.activeChildId() !== '__ALL__' ? this.activeChildId() : undefined),
      preselectedEventTypeId,
      preselectedKind,
    };
    const ref = this.dialog.open(EventDialogComponent, {
      data,
      panelClass: 'sprout-sheet-dialog',
      backdropClass: 'sprout-sheet-backdrop',
      maxWidth: '100vw',
    });
    ref.afterClosed().subscribe((saved) => {
      if (saved) this.load();
    });
  }

  openEditEvent(ev: EventDto) {
    const ref = this.dialog.open(EventDialogComponent, {
      data: { mode: 'edit', event: ev } satisfies EventDialogData,
      panelClass: 'sprout-sheet-dialog',
      backdropClass: 'sprout-sheet-backdrop',
      maxWidth: '100vw',
    });
    ref.afterClosed().subscribe((saved) => {
      if (saved) this.load();
    });
  }

  formatRelative(iso: string): string {
    const diffMs = this.tracker.now() - new Date(iso).getTime();
    const mins = Math.max(0, Math.floor(diffMs / 60000));
    const isDe = this.transloco.getActiveLang() === 'de';
    if (mins < 1) return isDe ? 'gerade eben' : 'just now';
    if (mins < 60) return isDe ? `vor ${mins} Min.` : `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) {
      const rem = mins % 60;
      return rem > 0
        ? isDe
          ? `vor ${hours}h ${rem}m`
          : `${hours}h ${rem}m ago`
        : isDe
          ? `vor ${hours} Std.`
          : `${hours}h ago`;
    }
    const days = Math.floor(hours / 24);
    if (days === 1) return isDe ? 'vor 1 Tag' : '1d ago';
    return isDe ? `vor ${days} Tagen` : `${days}d ago`;
  }

  formatAge(birthIso: string): string {
    const birth = new Date(birthIso);
    const now = new Date(this.tracker.now());
    const totalMonths =
      (now.getFullYear() - birth.getFullYear()) * 12 + (now.getMonth() - birth.getMonth());
    const isDe = this.transloco.getActiveLang() === 'de';
    if (totalMonths < 1) {
      const days = Math.max(0, Math.floor((now.getTime() - birth.getTime()) / 86_400_000));
      return isDe ? `${days} Tage` : `${days}d`;
    }
    if (totalMonths < 24) {
      return isDe ? `${totalMonths} Monate` : `${totalMonths} mo`;
    }
    const years = Math.floor(totalMonths / 12);
    const remMonths = totalMonths % 12;
    return remMonths > 0
      ? isDe
        ? `${years} J. ${remMonths} M.`
        : `${years}y ${remMonths}m`
      : isDe
        ? `${years} Jahre`
        : `${years}y`;
  }
}
