import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { TranslocoModule, TranslocoService } from '@jsverse/transloco';
import { ChildDto, EventDto, EventFieldDefinition, EventPhotoDto } from '@sproutscout/shared';
import { ApiService } from '../../core/api.service';

export interface EventDetailDialogData {
  event: EventDto;
  child?: ChildDto;
  canWrite: boolean;
}

export type EventDetailDialogResult =
  | { action: 'edit'; event: EventDto }
  | { action: 'delete'; event: EventDto }
  | { action: 'focus'; event: EventDto }
  | undefined;

interface FormattedFieldEntry {
  key: string;
  label: string;
  displayValue: string;
  type: EventFieldDefinition['type'];
  ratingStars?: number;
  boolValue?: boolean;
}

@Component({
  selector: 'app-event-detail-dialog',
  standalone: true,
  imports: [
    CommonModule,
    TranslocoModule,
    MatDialogModule,
    MatButtonModule,
    MatIconModule,
    MatTooltipModule,
  ],
  template: `
    <div class="detail-popup" [class.is-milestone]="ev.kind === 'ONE_TIME'">
      <!-- Sheet Handle (Mobile) -->
      <div class="popup-handle-bar">
        <span class="popup-handle"></span>
      </div>

      <!-- Hero Banner -->
      <header class="popup-hero" [style.--ev-color]="accentColor()">
        <div class="hero-top-row">
          <div class="badges-row">
            @if (ev.kind === 'ONE_TIME') {
              <span class="badge-pill milestone-pill">
                <mat-icon>auto_awesome</mat-icon>
                <span>{{ 'common.oneTime' | transloco }}</span>
              </span>
            } @else {
              <span class="badge-pill kind-pill">
                <mat-icon>bolt</mat-icon>
                <span>{{ ev.eventType?.name || ('common.recurring' | transloco) }}</span>
              </span>
            }

            @if (ev.source === 'HOME_ASSISTANT') {
              <span class="badge-pill ha-pill">
                <mat-icon>sensors</mat-icon>
                <span>{{ 'common.sourceHa' | transloco }}</span>
              </span>
            }
          </div>

          <button
            type="button"
            class="close-orb"
            (click)="dialogRef.close()"
            [attr.aria-label]="'common.close' | transloco"
          >
            <mat-icon>close</mat-icon>
          </button>
        </div>

        <div class="hero-identity">
          <div
            class="hero-icon-squircle"
            [style.background]="accentColor() + '22'"
            [style.color]="accentColor()"
          >
            <mat-icon>{{ iconName() }}</mat-icon>
          </div>

          <div class="hero-titles">
            <h2>{{ ev.title }}</h2>
            @if (resolvedChild(); as child) {
              <div class="child-meta-row">
                <span class="child-badge">
                  <span class="child-dot" [style.background]="child.color"></span>
                  <strong>{{ child.name }}</strong>
                </span>
                @if (ageAtEvent()) {
                  <span class="age-chip">
                    {{ 'timeline.detailPopup.childAge' | transloco : { age: ageAtEvent() } }}
                  </span>
                }
              </div>
            }
          </div>
        </div>
      </header>

      <!-- Scrollable Details Body -->
      <div class="popup-body">
        <!-- Date, Time & Duration Card -->
        <section class="info-card time-card">
          <div class="time-main">
            <div class="time-icon-box">
              <mat-icon>schedule</mat-icon>
            </div>
            <div class="time-texts">
              <div class="date-headline">{{ formattedDate() }}</div>
              <div class="clock-line">
                <span class="clock-range">{{ formattedTimeRange() }}</span>
                <span class="rel-dot">·</span>
                <span class="rel-time">{{ relativeTime() }}</span>
              </div>
            </div>
          </div>

          @if (ev.durationMinutes) {
            <div class="duration-pill">
              <mat-icon>timer</mat-icon>
              <span>{{ ev.durationMinutes }} {{ 'common.minutes' | transloco }}</span>
            </div>
          }
        </section>

        <!-- Custom Metrics / Field Values -->
        @if (fields().length > 0) {
          <section class="detail-section">
            <div class="section-label">{{ 'timeline.detailPopup.metrics' | transloco }}</div>
            <div class="metrics-grid">
              @for (f of fields(); track f.key) {
                <div class="metric-tile">
                  <span class="metric-lbl">{{ f.label }}</span>
                  @if (f.type === 'rating' && f.ratingStars) {
                    <div class="rating-stars">
                      @for (s of [1, 2, 3, 4, 5]; track s) {
                        <mat-icon [class.filled]="s <= f.ratingStars!">
                          {{ s <= f.ratingStars! ? 'star_rounded' : 'star_border_rounded' }}
                        </mat-icon>
                      }
                    </div>
                  } @else if (f.type === 'boolean') {
                    <span class="metric-val bool-val" [class.is-yes]="f.boolValue">
                      <mat-icon>{{ f.boolValue ? 'check_circle' : 'cancel' }}</mat-icon>
                      {{ (f.boolValue ? 'timeline.detailPopup.yes' : 'timeline.detailPopup.no') | transloco }}
                    </span>
                  } @else {
                    <span class="metric-val">{{ f.displayValue }}</span>
                  }
                </div>
              }
            </div>
          </section>
        }

        <!-- Notes / Memories -->
        @if (ev.notes) {
          <section class="detail-section">
            <div class="section-label">{{ 'timeline.detailPopup.notes' | transloco }}</div>
            <div class="notes-box">
              <mat-icon class="quote-ic">format_quote</mat-icon>
              <p>{{ ev.notes }}</p>
            </div>
          </section>
        }

        <!-- Photos Gallery with Inline Lightbox -->
        @if (ev.photos && ev.photos.length > 0) {
          <section class="detail-section">
            <div class="section-label">
              {{ 'timeline.detailPopup.photos' | transloco : { count: ev.photos.length } }}
            </div>

            @if (activePhoto(); as selectedPhoto) {
              <div class="photo-spotlight">
                <img
                  [src]="api.photoUrl(selectedPhoto.id, false)"
                  [alt]="selectedPhoto.originalName"
                />
                <div class="spotlight-bar">
                  <span class="photo-name">{{ selectedPhoto.originalName }}</span>
                  <div class="spotlight-actions">
                    <a
                      class="mini-action-pill"
                      [href]="api.photoUrl(selectedPhoto.id, false)"
                      target="_blank"
                      rel="noopener"
                    >
                      <mat-icon>open_in_new</mat-icon>
                    </a>
                    @if (ev.photos.length > 1) {
                      <button
                        type="button"
                        class="mini-action-pill"
                        (click)="activePhoto.set(null)"
                      >
                        <mat-icon>grid_view</mat-icon>
                      </button>
                    }
                  </div>
                </div>
              </div>
            }

            @if (ev.photos.length > 1 || !activePhoto()) {
              <div class="photo-strip">
                @for (p of ev.photos; track p.id) {
                  <button
                    type="button"
                    class="photo-thumb"
                    [class.selected]="activePhoto()?.id === p.id"
                    (click)="togglePhoto(p)"
                  >
                    <img [src]="api.photoUrl(p.id, true)" [alt]="p.originalName" loading="lazy" />
                  </button>
                }
              </div>
            }
          </section>
        }

        <!-- Metadata Footer Info -->
        <div class="meta-footnote">
          @if (ev.createdBy) {
            <span>
              <mat-icon>person_outline</mat-icon>
              {{ 'timeline.recordedBy' | transloco : { name: ev.createdBy.displayName } }}
            </span>
          }
          <span>
            <mat-icon>hub</mat-icon>
            {{ (ev.source === 'HOME_ASSISTANT' ? 'common.sourceHa' : 'common.sourceManual') | transloco }}
          </span>
        </div>
      </div>

      <!-- Action Bar -->
      <footer class="popup-footer">
        <button
          type="button"
          class="footer-btn ghost"
          (click)="closeWith('focus')"
          [matTooltip]="'timeline.detailPopup.focusInTimeline' | transloco"
        >
          <mat-icon>center_focus_strong</mat-icon>
          <span>{{ 'timeline.detailPopup.focusInTimeline' | transloco }}</span>
        </button>

        <span class="spacer"></span>

        @if (data.canWrite) {
          <button
            type="button"
            class="footer-btn danger-icon"
            (click)="closeWith('delete')"
            [matTooltip]="'common.delete' | transloco"
            [attr.aria-label]="'common.delete' | transloco"
          >
            <mat-icon>delete_outline</mat-icon>
          </button>

          <button type="button" class="footer-btn primary" (click)="closeWith('edit')">
            <mat-icon>edit</mat-icon>
            <span>{{ 'common.edit' | transloco }}</span>
          </button>
        }
      </footer>
    </div>
  `,
  styles: [
    `
      .detail-popup {
        display: flex;
        flex-direction: column;
        max-height: 88dvh;
        background: var(--app-card-bg);
        color: var(--app-text);
      }

      .popup-handle-bar {
        display: none;
        justify-content: center;
        padding: 10px 0 2px;
      }
      .popup-handle {
        width: 40px;
        height: 4px;
        border-radius: 999px;
        background: var(--app-border-strong);
      }
      @media (max-width: 640px) {
        .popup-handle-bar {
          display: flex;
        }
      }

      .popup-hero {
        padding: 16px 20px 18px;
        border-bottom: 1px solid var(--app-border);
        background: radial-gradient(
          circle at 12% 0%,
          color-mix(in srgb, var(--ev-color, #0d9488) 15%, transparent),
          transparent 72%
        );
      }
      .is-milestone .popup-hero {
        background: linear-gradient(
          135deg,
          color-mix(in srgb, #f59e0b 16%, var(--app-card-bg)) 0%,
          var(--app-card-bg) 75%
        );
      }

      .hero-top-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        margin-bottom: 14px;
      }
      .badges-row {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 6px;
      }
      .badge-pill {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 4px 10px;
        border-radius: 999px;
        font-size: 0.74rem;
        font-weight: 800;
        letter-spacing: 0.01em;

        mat-icon {
          font-size: 14px;
          width: 14px;
          height: 14px;
        }
      }
      .kind-pill {
        background: color-mix(in srgb, var(--ev-color, #0d9488) 14%, var(--app-surface));
        color: var(--ev-color, var(--app-primary));
      }
      .milestone-pill {
        background: linear-gradient(135deg, #f59e0b, #ea580c);
        color: #fff;
        box-shadow: 0 4px 12px rgba(245, 158, 11, 0.28);
      }
      .ha-pill {
        background: rgba(14, 165, 233, 0.14);
        color: #0284c7;
      }

      .close-orb {
        width: 36px;
        height: 36px;
        border-radius: 50%;
        border: 1px solid var(--app-border);
        background: var(--app-surface);
        color: var(--app-muted);
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        flex-shrink: 0;
        transition: all 140ms ease;

        mat-icon {
          font-size: 19px;
          width: 19px;
          height: 19px;
        }
        &:hover {
          color: var(--app-text);
          border-color: var(--app-border-strong);
        }
        &:active {
          transform: scale(0.92);
        }
      }

      .hero-identity {
        display: flex;
        align-items: center;
        gap: 14px;
      }
      .hero-icon-squircle {
        width: 54px;
        height: 54px;
        border-radius: 18px;
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.12);

        mat-icon {
          font-size: 28px;
          width: 28px;
          height: 28px;
        }
      }
      .hero-titles {
        min-width: 0;
        flex: 1;

        h2 {
          margin: 0;
          font-family: var(--app-font-display);
          font-size: 1.3rem;
          font-weight: 700;
          letter-spacing: -0.025em;
          line-height: 1.22;
          word-break: break-word;
        }
      }
      .child-meta-row {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px;
        margin-top: 6px;
      }
      .child-badge {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        font-size: 0.82rem;
        color: var(--app-text);
      }
      .child-dot {
        width: 9px;
        height: 9px;
        border-radius: 50%;
      }
      .age-chip {
        font-size: 0.74rem;
        font-weight: 700;
        padding: 2px 8px;
        border-radius: 999px;
        background: var(--app-surface);
        border: 1px solid var(--app-border);
        color: var(--app-muted);
      }

      .popup-body {
        flex: 1;
        overflow-y: auto;
        padding: 16px 20px;
        display: flex;
        flex-direction: column;
        gap: 16px;
      }

      .info-card {
        padding: 13px 15px;
        border-radius: 18px;
        background: var(--app-surface);
        border: 1px solid var(--app-border);
      }
      .time-card {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 10px;
      }
      .time-main {
        display: flex;
        align-items: center;
        gap: 12px;
      }
      .time-icon-box {
        width: 38px;
        height: 38px;
        border-radius: 12px;
        background: var(--app-card-bg);
        border: 1px solid var(--app-border);
        color: var(--app-primary);
        display: flex;
        align-items: center;
        justify-content: center;
        mat-icon {
          font-size: 20px;
          width: 20px;
          height: 20px;
        }
      }
      .date-headline {
        font-weight: 800;
        font-size: 0.92rem;
      }
      .clock-line {
        display: flex;
        align-items: center;
        gap: 6px;
        margin-top: 2px;
        font-size: 0.82rem;
      }
      .clock-range {
        font-family: var(--app-font-display);
        font-weight: 700;
        color: var(--app-primary);
      }
      .rel-dot,
      .rel-time {
        color: var(--app-muted);
      }
      .duration-pill {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 6px 12px;
        border-radius: 12px;
        background: var(--app-primary-soft);
        color: var(--app-primary);
        font-family: var(--app-font-display);
        font-size: 0.83rem;
        font-weight: 700;

        mat-icon {
          font-size: 16px;
          width: 16px;
          height: 16px;
        }
      }

      .detail-section {
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .section-label {
        font-size: 0.73rem;
        font-weight: 800;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        color: var(--app-muted);
      }

      .metrics-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(135px, 1fr));
        gap: 8px;
      }
      .metric-tile {
        padding: 11px 13px;
        border-radius: 15px;
        background: var(--app-surface);
        border: 1px solid var(--app-border);
        display: flex;
        flex-direction: column;
        gap: 4px;
      }
      .metric-lbl {
        font-size: 0.75rem;
        font-weight: 700;
        color: var(--app-muted);
      }
      .metric-val {
        font-family: var(--app-font-display);
        font-size: 1.02rem;
        font-weight: 700;
        color: var(--app-text);
      }
      .bool-val {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        font-size: 0.9rem;
        color: var(--app-muted);
        mat-icon {
          font-size: 17px;
          width: 17px;
          height: 17px;
        }
        &.is-yes {
          color: var(--app-primary);
        }
      }
      .rating-stars {
        display: inline-flex;
        gap: 2px;
        mat-icon {
          font-size: 19px;
          width: 19px;
          height: 19px;
          color: var(--app-border-strong);
          &.filled {
            color: #f59e0b;
          }
        }
      }

      .notes-box {
        position: relative;
        padding: 13px 15px 13px 40px;
        border-radius: 16px;
        background: var(--app-surface);
        border: 1px solid var(--app-border);

        .quote-ic {
          position: absolute;
          left: 11px;
          top: 11px;
          font-size: 20px;
          width: 20px;
          height: 20px;
          color: var(--app-primary);
          opacity: 0.65;
        }
        p {
          margin: 0;
          font-size: 0.92rem;
          line-height: 1.55;
          white-space: pre-wrap;
          word-break: break-word;
        }
      }

      .photo-spotlight {
        position: relative;
        border-radius: 18px;
        overflow: hidden;
        border: 1px solid var(--app-border);
        background: var(--app-surface-2);

        img {
          width: 100%;
          max-height: 300px;
          object-fit: contain;
          display: block;
          background: rgba(0, 0, 0, 0.04);
        }
      }
      .spotlight-bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 8px 12px;
        background: var(--app-surface);
        border-top: 1px solid var(--app-border);
      }
      .photo-name {
        font-size: 0.76rem;
        color: var(--app-muted);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .spotlight-actions {
        display: flex;
        gap: 6px;
      }
      .mini-action-pill {
        width: 30px;
        height: 30px;
        border-radius: 9px;
        border: 1px solid var(--app-border);
        background: var(--app-card-bg);
        color: var(--app-text);
        display: inline-flex;
        align-items: center;
        justify-content: center;
        text-decoration: none;
        cursor: pointer;
        mat-icon {
          font-size: 16px;
          width: 16px;
          height: 16px;
        }
      }

      .photo-strip {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
      }
      .photo-thumb {
        width: 72px;
        height: 72px;
        padding: 0;
        border-radius: 14px;
        overflow: hidden;
        border: 2px solid var(--app-border);
        background: var(--app-surface);
        cursor: pointer;
        transition: transform 140ms ease, border-color 140ms ease;

        img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
        }
        &.selected {
          border-color: var(--app-primary);
          transform: scale(1.03);
        }
      }

      .meta-footnote {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 14px;
        padding-top: 4px;
        font-size: 0.75rem;
        color: var(--app-muted);

        span {
          display: inline-flex;
          align-items: center;
          gap: 4px;
        }
        mat-icon {
          font-size: 15px;
          width: 15px;
          height: 15px;
        }
      }

      .popup-footer {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 12px 20px calc(14px + env(safe-area-inset-bottom, 0px));
        border-top: 1px solid var(--app-border);
        background: var(--app-card-bg);
      }
      .footer-btn {
        height: 42px;
        padding: 0 14px;
        border-radius: 13px;
        border: 1px solid var(--app-border);
        background: var(--app-surface);
        color: var(--app-text);
        font: inherit;
        font-size: 0.84rem;
        font-weight: 700;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        cursor: pointer;
        transition: all 140ms ease;

        mat-icon {
          font-size: 18px;
          width: 18px;
          height: 18px;
        }
        &:active {
          transform: scale(0.96);
        }

        &.ghost {
          color: var(--app-primary);
          border-color: rgba(var(--app-primary-rgb), 0.25);
          background: var(--app-primary-soft);
        }
        &.danger-icon {
          width: 42px;
          padding: 0;
          color: var(--app-muted);
          &:hover {
            color: #ef4444;
            border-color: rgba(239, 68, 68, 0.35);
            background: rgba(239, 68, 68, 0.1);
          }
        }
        &.primary {
          background: var(--app-text);
          border-color: var(--app-text);
          color: var(--app-card-bg);
        }
      }

      @media (max-width: 440px) {
        .footer-btn.ghost span {
          display: none;
        }
        .footer-btn.ghost {
          width: 42px;
          padding: 0;
        }
      }
    `,
  ],
})
export class EventDetailDialogComponent {
  readonly data = inject<EventDetailDialogData>(MAT_DIALOG_DATA);
  readonly dialogRef = inject(MatDialogRef<EventDetailDialogComponent, EventDetailDialogResult>);
  readonly api = inject(ApiService);
  private readonly transloco = inject(TranslocoService);

  readonly ev = this.data.event;
  readonly activePhoto = signal<EventPhotoDto | null>(
    this.ev.photos?.length ? this.ev.photos[0] : null,
  );

  readonly resolvedChild = computed<ChildDto | undefined>(() => this.ev.child ?? this.data.child);

  readonly accentColor = computed(() => {
    if (this.ev.eventType?.color) return this.ev.eventType.color;
    return this.ev.kind === 'ONE_TIME' ? '#f59e0b' : '#0d9488';
  });

  readonly iconName = computed(() => {
    if (this.ev.eventType?.icon) return this.ev.eventType.icon;
    return this.ev.kind === 'ONE_TIME' ? 'auto_awesome' : 'event';
  });

  readonly formattedDate = computed(() => {
    const locale = this.transloco.getActiveLang() === 'en' ? 'en-US' : 'de-DE';
    return new Intl.DateTimeFormat(locale, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(new Date(this.ev.occurredAt));
  });

  readonly formattedTimeRange = computed(() => {
    const locale = this.transloco.getActiveLang() === 'en' ? 'en-US' : 'de-DE';
    const fmt = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' });
    const start = new Date(this.ev.occurredAt);
    if (!this.ev.durationMinutes || this.ev.durationMinutes <= 0) {
      return fmt.format(start);
    }
    const end = new Date(start.getTime() + this.ev.durationMinutes * 60_000);
    return `${fmt.format(start)} – ${fmt.format(end)}`;
  });

  readonly relativeTime = computed(() => {
    const locale = this.transloco.getActiveLang() === 'en' ? 'en-US' : 'de-DE';
    const diffSec = Math.round((new Date(this.ev.occurredAt).getTime() - Date.now()) / 1000);
    const abs = Math.abs(diffSec);
    const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
    if (abs < 60) return this.transloco.translate('common.now');
    if (abs < 3600) return rtf.format(Math.round(diffSec / 60), 'minute');
    if (abs < 86400) return rtf.format(Math.round(diffSec / 3600), 'hour');
    if (abs < 86400 * 30) return rtf.format(Math.round(diffSec / 86400), 'day');
    if (abs < 86400 * 365) return rtf.format(Math.round(diffSec / (86400 * 30)), 'month');
    return rtf.format(Math.round(diffSec / (86400 * 365)), 'year');
  });

  readonly ageAtEvent = computed(() => {
    const child = this.resolvedChild();
    if (!child?.birthDate) return '';
    const birth = new Date(child.birthDate);
    const at = new Date(this.ev.occurredAt);
    if (isNaN(birth.getTime()) || at < birth) return '';

    const isEn = this.transloco.getActiveLang() === 'en';
    const diffDays = Math.floor((at.getTime() - birth.getTime()) / 86_400_000);
    if (diffDays < 14) {
      return isEn ? `${diffDays}d` : `${diffDays} Tg.`;
    }
    if (diffDays < 60) {
      const weeks = Math.floor(diffDays / 7);
      return isEn ? `${weeks} wk` : `${weeks} Wo.`;
    }
    let months =
      (at.getFullYear() - birth.getFullYear()) * 12 + (at.getMonth() - birth.getMonth());
    if (at.getDate() < birth.getDate()) months--;
    if (months < 24) {
      return isEn ? `${months} mo` : `${months} Mon.`;
    }
    const years = Math.floor(months / 12);
    const remMonths = months % 12;
    if (remMonths === 0) {
      return isEn ? `${years} yr` : `${years} J.`;
    }
    return isEn ? `${years}y ${remMonths}m` : `${years} J. ${remMonths} M.`;
  });

  readonly fields = computed<FormattedFieldEntry[]>(() => {
    const defs = this.ev.eventType?.fieldDefinitions ?? [];
    const values = this.ev.fieldValues || {};
    return Object.entries(values)
      .filter(([, v]) => v !== null && v !== undefined && v !== '')
      .map(([key, val]) => {
        const def = defs.find((d) => d.key === key);
        const type = def?.type ?? 'text';
        const unit = def?.unit ? ` ${def.unit}` : '';
        return {
          key,
          label: def?.label || key,
          type,
          displayValue: `${val}${unit}`,
          ratingStars: type === 'rating' ? Math.max(0, Math.min(5, Number(val) || 0)) : undefined,
          boolValue: type === 'boolean' ? Boolean(val) : undefined,
        };
      });
  });

  togglePhoto(photo: EventPhotoDto) {
    if (this.activePhoto()?.id === photo.id && (this.ev.photos?.length ?? 0) > 1) {
      return;
    }
    this.activePhoto.set(photo);
  }

  closeWith(action: 'edit' | 'delete' | 'focus') {
    this.dialogRef.close({ action, event: this.ev });
  }
}
