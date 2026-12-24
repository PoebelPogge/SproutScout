import { CommonModule } from '@angular/common';
import { Component, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { TranslocoModule } from '@jsverse/transloco';
import {
  ChildDto,
  EventDto,
  EventFieldDefinition,
  EventFieldValues,
  EventKind,
  EventPhotoDto,
  EventTypeDto,
} from '@sproutscout/shared';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/api.service';

export interface EventDialogData {
  mode: 'create' | 'edit';
  event?: EventDto;
  preselectedChildId?: string;
  preselectedEventTypeId?: string;
  preselectedKind?: EventKind;
  prefilledOccurredAt?: string;
  prefilledDurationMinutes?: number;
}

interface PendingPhotoPreview {
  file: File;
  previewUrl: string;
}

function toDatetimeLocal(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

@Component({
  selector: 'app-event-dialog',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    TranslocoModule,
    MatDialogModule,
    MatButtonModule,
    MatIconModule,
    MatSnackBarModule,
  ],
  template: `
    <div class="sheet-shell">
      <div class="sheet-handle-bar">
        <span class="sheet-handle"></span>
      </div>

      <!-- Top Header & Segmented Kind Switch -->
      <header class="sheet-header">
        <div class="kind-pills">
          <button
            type="button"
            class="kind-pill"
            [class.active]="kind === 'RECURRING'"
            (click)="setKind('RECURRING')"
          >
            <mat-icon>bolt</mat-icon>
            <span>{{ 'common.recurring' | transloco }}</span>
          </button>
          <button
            type="button"
            class="kind-pill milestone"
            [class.active]="kind === 'ONE_TIME'"
            (click)="setKind('ONE_TIME')"
          >
            <mat-icon>auto_awesome</mat-icon>
            <span>{{ 'common.oneTime' | transloco }}</span>
          </button>
        </div>

        <button type="button" class="close-orb" (click)="dialogRef.close(false)" aria-label="Close">
          <mat-icon>close</mat-icon>
        </button>
      </header>

      <!-- Scrollable Sheet Body -->
      <div class="sheet-scroll">
        <!-- Child Selector Pills (Create Mode) -->
        @if (data.mode === 'create' && children().length > 0) {
          <div class="field-block">
            <div class="block-label">{{ 'eventDialog.children' | transloco }}</div>
            <div class="child-selector-row">
              @for (child of children(); track child.id) {
                <button
                  type="button"
                  class="child-chip"
                  [class.selected]="selectedChildIds.includes(child.id)"
                  [style.--child-color]="child.color"
                  (click)="toggleChild(child.id)"
                >
                  <span class="chip-avatar" [style.background]="child.color">
                    {{ child.name.slice(0, 1).toUpperCase() }}
                  </span>
                  <span>{{ child.name }}</span>
                  @if (selectedChildIds.includes(child.id)) {
                    <mat-icon class="check-ic">check_circle</mat-icon>
                  }
                </button>
              }
            </div>
          </div>
        }

        <!-- Visual Event Type Grid -->
        <div class="field-block">
          <div class="block-label">{{ 'eventDialog.eventType' | transloco }}</div>
          <div class="type-grid">
            @if (kind === 'ONE_TIME') {
              <button
                type="button"
                class="type-tile"
                [class.selected]="eventTypeId === null"
                style="--tile-color: #f59e0b"
                (click)="selectEventType(null)"
              >
                <span class="tile-ic" style="background: rgba(245, 158, 11, 0.16); color: #f59e0b">
                  <mat-icon>auto_awesome</mat-icon>
                </span>
                <span class="tile-name">{{ 'eventDialog.freeOneTime' | transloco }}</span>
              </button>
            }

            @for (et of filteredEventTypes(); track et.id) {
              <button
                type="button"
                class="type-tile"
                [class.selected]="eventTypeId === et.id"
                [class.blocked]="isMilestoneBlocked(et)"
                [disabled]="isMilestoneBlocked(et)"
                [style.--tile-color]="et.color"
                (click)="selectEventType(et)"
              >
                <span
                  class="tile-ic"
                  [style.background]="et.color + '20'"
                  [style.color]="et.color"
                >
                  <mat-icon>{{ et.icon }}</mat-icon>
                </span>
                <span class="tile-name">{{ et.name }}</span>
                @if (isMilestoneBlocked(et)) {
                  <span class="done-badge">✓</span>
                }
              </button>
            }
          </div>
        </div>

        <!-- Title Input (Prominent for Milestones / Custom, Subtle for Recurring) -->
        <div class="field-block">
          <div class="block-label">{{ 'eventDialog.title' | transloco }}</div>
          <div class="clean-input-wrap">
            <mat-icon class="input-ic">{{ selectedEventType()?.icon || (kind === 'ONE_TIME' ? 'auto_awesome' : 'edit_note') }}</mat-icon>
            <input
              type="text"
              class="clean-input"
              [(ngModel)]="title"
              name="title"
              [placeholder]="'eventDialog.title' | transloco"
              required
            />
          </div>
        </div>

        <!-- Quick Time-Travel Bar -->
        <div class="field-block">
          <div class="block-header-row">
            <span class="block-label">{{ 'eventDialog.when' | transloco }}</span>
            <button
              type="button"
              class="micro-link"
              (click)="showExactTime.set(!showExactTime())"
            >
              <mat-icon>schedule</mat-icon>
              <span>{{ occurredAtLocal | date : 'dd.MM.yyyy · HH:mm' }}</span>
            </button>
          </div>

          <div class="time-pills">
            @for (preset of timeOffsets; track preset.minutes) {
              <button
                type="button"
                class="time-chip"
                [class.active]="activeOffsetMinutes() === preset.minutes"
                (click)="applyTimeOffset(preset.minutes)"
              >
                {{ preset.minutes === 0 ? ('common.now' | transloco) : preset.label }}
              </button>
            }
            <button
              type="button"
              class="time-chip exact-btn"
              [class.active]="showExactTime()"
              (click)="showExactTime.set(!showExactTime())"
            >
              <mat-icon>calendar_month</mat-icon>
            </button>
          </div>

          @if (showExactTime() || kind === 'ONE_TIME' || data.mode === 'edit') {
            <div class="clean-input-wrap" style="margin-top: 8px">
              <mat-icon class="input-ic">event</mat-icon>
              <input
                type="datetime-local"
                class="clean-input"
                [(ngModel)]="occurredAtLocal"
                (ngModelChange)="activeOffsetMinutes.set(null)"
                name="occurredAt"
                required
              />
            </div>
          }
        </div>

        <!-- Tactile Custom Fields -->
        @if (selectedEventType()?.fieldDefinitions?.length) {
          @for (field of selectedEventType()!.fieldDefinitions; track field.key) {
            <div class="field-block">
              <div class="block-label">
                {{ field.label }}
                @if (field.unit) {
                  <span class="unit-tag">{{ field.unit }}</span>
                }
              </div>

              @if (field.type === 'select' && field.options?.length) {
                <div class="choice-pills">
                  @for (opt of field.options; track opt) {
                    <button
                      type="button"
                      class="choice-pill"
                      [class.selected]="fieldValues[field.key] === opt"
                      (click)="toggleSelectOption(field.key, opt)"
                    >
                      {{ opt }}
                    </button>
                  }
                </div>
              } @else if (field.type === 'rating') {
                <div class="rating-bar">
                  @for (star of [1, 2, 3, 4, 5]; track star) {
                    <button
                      type="button"
                      class="star-btn"
                      [class.filled]="asNumber(fieldValues[field.key]) >= star"
                      (click)="toggleRating(field.key, star)"
                    >
                      <mat-icon>{{ asNumber(fieldValues[field.key]) >= star ? 'star_rounded' : 'star_border_rounded' }}</mat-icon>
                      <span>{{ star }}</span>
                    </button>
                  }
                </div>
              } @else if (field.type === 'boolean') {
                <button
                  type="button"
                  class="bool-toggle-card"
                  [class.checked]="!!fieldValues[field.key]"
                  (click)="fieldValues[field.key] = !fieldValues[field.key]"
                >
                  <mat-icon>{{ fieldValues[field.key] ? 'check_box' : 'check_box_outline_blank' }}</mat-icon>
                  <span>{{ field.label }}</span>
                </button>
              } @else if (field.type === 'number') {
                @if (numberPresets(field).length > 0) {
                  <div class="choice-pills compact-pills">
                    @for (preset of numberPresets(field); track preset) {
                      <button
                        type="button"
                        class="choice-pill"
                        [class.selected]="fieldValues[field.key] === preset"
                        (click)="fieldValues[field.key] = preset"
                      >
                        {{ preset }}{{ field.unit ? ' ' + field.unit : '' }}
                      </button>
                    }
                  </div>
                }
                <div class="clean-input-wrap">
                  <input
                    type="number"
                    inputmode="decimal"
                    step="any"
                    class="clean-input"
                    [(ngModel)]="fieldValues[field.key]"
                    [name]="'f_' + field.key"
                    [placeholder]="field.label"
                  />
                  @if (field.unit) {
                    <span class="input-suffix">{{ field.unit }}</span>
                  }
                </div>
              } @else {
                <div class="clean-input-wrap">
                  <input
                    type="text"
                    class="clean-input"
                    [(ngModel)]="fieldValues[field.key]"
                    [name]="'f_' + field.key"
                    [placeholder]="field.label"
                  />
                </div>
              }
            </div>
          }
        }

        <!-- Duration Section -->
        @if (showDuration()) {
          <div class="field-block">
            <div class="block-label">{{ 'eventDialog.durationMinutes' | transloco }}</div>
            <div class="choice-pills compact-pills">
              @for (d of durationPresets; track d) {
                <button
                  type="button"
                  class="choice-pill"
                  [class.selected]="durationMinutes === d"
                  (click)="durationMinutes = durationMinutes === d ? null : d"
                >
                  {{ d }} {{ 'common.minutes' | transloco }}
                </button>
              }
            </div>
            <div class="clean-input-wrap">
              <mat-icon class="input-ic">timer</mat-icon>
              <input
                type="number"
                inputmode="numeric"
                min="0"
                class="clean-input"
                [(ngModel)]="durationMinutes"
                name="durationMinutes"
                placeholder="0"
              />
              <span class="input-suffix">{{ 'common.minutes' | transloco }}</span>
            </div>
          </div>
        }

        <!-- Quick Extra Toggles (Duration / Notes / Camera) -->
        <div class="extras-bar">
          @if (!showDuration()) {
            <button type="button" class="extra-pill" (click)="forceShowDuration.set(true)">
              <mat-icon>timer</mat-icon>
              <span>+ {{ 'eventDialog.durationMinutes' | transloco }}</span>
            </button>
          }
          @if (!showNotes() && !notes) {
            <button type="button" class="extra-pill" (click)="showNotes.set(true)">
              <mat-icon>notes</mat-icon>
              <span>+ {{ 'eventDialog.notes' | transloco }}</span>
            </button>
          }
          <input #fileInput type="file" accept="image/*" multiple hidden (change)="onFilesSelected($event)" />
          <button type="button" class="extra-pill accent-pill" (click)="fileInput.click()">
            <mat-icon>add_a_photo</mat-icon>
            <span>{{ 'eventDialog.addPhoto' | transloco }}</span>
          </button>
        </div>

        @if (showNotes() || notes) {
          <div class="field-block">
            <div class="block-label">{{ 'eventDialog.notes' | transloco }}</div>
            <textarea
              class="clean-textarea"
              rows="2"
              [(ngModel)]="notes"
              name="notes"
              [placeholder]="'eventDialog.notesPlaceholder' | transloco"
            ></textarea>
          </div>
        }

        <!-- Live Photo Strip -->
        @if (existingPhotos().length > 0 || pendingPhotos().length > 0) {
          <div class="field-block">
            <div class="block-label">{{ 'eventDialog.photos' | transloco }}</div>
            <div class="photo-gallery">
              @for (photo of existingPhotos(); track photo.id) {
                <div class="photo-tile">
                  <img [src]="api.photoUrl(photo.id, true)" [alt]="photo.originalName" />
                  <button type="button" class="photo-remove" (click)="removeExistingPhoto(photo)">
                    <mat-icon>close</mat-icon>
                  </button>
                </div>
              }
              @for (item of pendingPhotos(); track item.previewUrl) {
                <div class="photo-tile pending">
                  <img [src]="item.previewUrl" [alt]="item.file.name" />
                  <button type="button" class="photo-remove" (click)="removePendingPhoto($index)">
                    <mat-icon>close</mat-icon>
                  </button>
                </div>
              }
            </div>
          </div>
        }
      </div>

      <!-- Sticky Thumb-Zone Action Footer -->
      <footer class="sheet-footer">
        <button
          type="button"
          class="primary-save-btn"
          [disabled]="saving() || !title.trim() || (data.mode === 'create' && selectedChildIds.length === 0)"
          (click)="save()"
        >
          <mat-icon>{{ saving() ? 'hourglass_top' : 'check_rounded' }}</mat-icon>
          <span>{{ 'common.save' | transloco }}</span>
        </button>
      </footer>
    </div>
  `,
  styles: [
    `
      .sheet-shell {
        display: flex;
        flex-direction: column;
        max-height: 88dvh;
        background: var(--app-card-bg);
        color: var(--app-text);
      }

      .sheet-handle-bar {
        display: flex;
        justify-content: center;
        padding: 10px 0 4px;
      }
      .sheet-handle {
        width: 40px;
        height: 4px;
        border-radius: 999px;
        background: var(--app-border-strong);
      }

      .sheet-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 6px 18px 12px;
        border-bottom: 1px solid var(--app-border);
      }

      .kind-pills {
        display: inline-flex;
        padding: 4px;
        border-radius: 16px;
        background: var(--app-surface);
        border: 1px solid var(--app-border);
        gap: 4px;
      }
      .kind-pill {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 8px 14px;
        border-radius: 12px;
        border: none;
        background: transparent;
        color: var(--app-muted);
        font: inherit;
        font-size: 0.85rem;
        font-weight: 700;
        cursor: pointer;
        transition: all 160ms ease;

        mat-icon { font-size: 18px; width: 18px; height: 18px; }

        &.active {
          background: var(--app-card-bg);
          color: var(--app-primary);
          box-shadow: var(--app-shadow-sm);
        }
        &.milestone.active {
          color: var(--app-accent);
        }
      }

      .close-orb {
        width: 38px;
        height: 38px;
        border-radius: 50%;
        border: 1px solid var(--app-border);
        background: var(--app-surface);
        color: var(--app-muted);
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        transition: transform 140ms ease, color 140ms ease;

        &:active { transform: scale(0.92); }
      }

      .sheet-scroll {
        flex: 1;
        overflow-y: auto;
        padding: 16px 18px;
        display: flex;
        flex-direction: column;
        gap: 16px;
      }

      .field-block {
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .block-header-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .block-label {
        font-size: 0.78rem;
        font-weight: 800;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        color: var(--app-muted);
        display: inline-flex;
        align-items: center;
        gap: 6px;
      }
      .unit-tag {
        padding: 1px 7px;
        border-radius: 999px;
        background: var(--app-pill-bg);
        color: var(--app-primary);
        text-transform: none;
        font-size: 0.74rem;
      }

      .micro-link {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        border: none;
        background: transparent;
        color: var(--app-primary);
        font: inherit;
        font-size: 0.8rem;
        font-weight: 700;
        cursor: pointer;
        padding: 2px 6px;
        border-radius: 8px;
        mat-icon { font-size: 15px; width: 15px; height: 15px; }
      }

      /* Child Selector */
      .child-selector-row {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
      }
      .child-chip {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        padding: 6px 14px 6px 6px;
        border-radius: 999px;
        border: 1.5px solid var(--app-border);
        background: var(--app-surface);
        color: var(--app-text);
        font: inherit;
        font-size: 0.88rem;
        font-weight: 700;
        cursor: pointer;
        transition: all 150ms ease;

        &.selected {
          border-color: var(--child-color, var(--app-primary));
          background: color-mix(in srgb, var(--child-color, var(--app-primary)) 12%, var(--app-card-bg));
        }
        &:active { transform: scale(0.96); }
      }
      .chip-avatar {
        width: 28px;
        height: 28px;
        border-radius: 50%;
        color: #fff;
        font-size: 0.82rem;
        font-weight: 800;
        display: inline-flex;
        align-items: center;
        justify-content: center;
      }
      .check-ic {
        font-size: 18px;
        width: 18px;
        height: 18px;
        color: var(--child-color, var(--app-primary));
      }

      /* Visual Event Type Grid */
      .type-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(132px, 1fr));
        gap: 8px;
      }
      .type-tile {
        position: relative;
        display: flex;
        align-items: center;
        gap: 9px;
        padding: 9px 11px;
        border-radius: 16px;
        border: 1.5px solid var(--app-border);
        background: var(--app-surface);
        color: var(--app-text);
        font: inherit;
        font-size: 0.83rem;
        font-weight: 700;
        text-align: left;
        cursor: pointer;
        transition: all 150ms ease;

        &:active:not(:disabled) { transform: scale(0.96); }

        &.selected {
          border-color: var(--tile-color, var(--app-primary));
          background: color-mix(in srgb, var(--tile-color, var(--app-primary)) 12%, var(--app-card-bg));
          box-shadow: 0 4px 14px rgba(0, 0, 0, 0.06);
        }

        &.blocked {
          opacity: 0.48;
          cursor: not-allowed;
        }
      }
      .tile-ic {
        width: 34px;
        height: 34px;
        border-radius: 11px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        mat-icon { font-size: 19px; width: 19px; height: 19px; }
      }
      .tile-name {
        flex: 1;
        min-width: 0;
        line-height: 1.2;
        display: -webkit-box;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow: hidden;
      }
      .done-badge {
        font-size: 0.72rem;
        font-weight: 800;
        padding: 2px 6px;
        border-radius: 999px;
        background: var(--app-gold-soft);
        color: var(--app-accent);
      }

      /* Time-Travel Pills */
      .time-pills {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
      }
      .time-chip {
        flex: 1 1 auto;
        min-height: 38px;
        padding: 6px 11px;
        border-radius: 12px;
        border: 1px solid var(--app-border);
        background: var(--app-surface);
        color: var(--app-text);
        font: inherit;
        font-size: 0.83rem;
        font-weight: 700;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        transition: all 140ms ease;

        mat-icon { font-size: 18px; width: 18px; height: 18px; }

        &.active {
          background: var(--app-primary);
          border-color: var(--app-primary);
          color: #fff;
        }
        &:active { transform: scale(0.95); }
      }
      .exact-btn { flex: 0 0 42px; }

      /* Clean Tactile Inputs */
      .clean-input-wrap {
        display: flex;
        align-items: center;
        gap: 10px;
        min-height: 46px;
        padding: 0 14px;
        border-radius: 15px;
        background: var(--app-surface);
        border: 1.5px solid var(--app-border);
        transition: border-color 150ms ease;

        &:focus-within {
          border-color: var(--app-primary);
          background: var(--app-card-bg);
        }
      }
      .input-ic {
        font-size: 20px;
        width: 20px;
        height: 20px;
        color: var(--app-muted);
      }
      .clean-input {
        flex: 1;
        min-width: 0;
        border: none;
        outline: none;
        background: transparent;
        color: var(--app-text);
        font: inherit;
        font-size: 0.96rem;
        font-weight: 600;
        padding: 10px 0;
      }
      .input-suffix {
        font-size: 0.84rem;
        font-weight: 700;
        color: var(--app-muted);
      }
      .clean-textarea {
        width: 100%;
        padding: 12px 14px;
        border-radius: 15px;
        background: var(--app-surface);
        border: 1.5px solid var(--app-border);
        color: var(--app-text);
        font: inherit;
        font-size: 0.94rem;
        resize: vertical;
        outline: none;

        &:focus {
          border-color: var(--app-primary);
          background: var(--app-card-bg);
        }
      }

      /* Custom Field Choice Pills & Rating */
      .choice-pills {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
      }
      .compact-pills {
        margin-bottom: 4px;
      }
      .choice-pill {
        padding: 9px 15px;
        border-radius: 13px;
        border: 1.5px solid var(--app-border);
        background: var(--app-surface);
        color: var(--app-text);
        font: inherit;
        font-size: 0.86rem;
        font-weight: 700;
        cursor: pointer;
        transition: all 140ms ease;

        &.selected {
          background: var(--app-primary);
          border-color: var(--app-primary);
          color: #fff;
        }
        &:active { transform: scale(0.95); }
      }

      .rating-bar {
        display: grid;
        grid-template-columns: repeat(5, 1fr);
        gap: 8px;
      }
      .star-btn {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 2px;
        padding: 8px 4px;
        border-radius: 14px;
        border: 1.5px solid var(--app-border);
        background: var(--app-surface);
        color: var(--app-muted);
        font: inherit;
        font-size: 0.75rem;
        font-weight: 700;
        cursor: pointer;
        transition: all 140ms ease;

        &.filled {
          border-color: var(--app-accent-warm);
          background: var(--app-gold-soft);
          color: var(--app-accent);
        }
        &:active { transform: scale(0.94); }
      }

      .bool-toggle-card {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 12px 14px;
        border-radius: 15px;
        border: 1.5px solid var(--app-border);
        background: var(--app-surface);
        color: var(--app-text);
        font: inherit;
        font-size: 0.92rem;
        font-weight: 700;
        cursor: pointer;

        &.checked {
          border-color: var(--app-primary);
          background: var(--app-primary-soft);
          color: var(--app-primary);
        }
      }

      /* Extras & Photos */
      .extras-bar {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
      }
      .extra-pill {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 8px 13px;
        border-radius: 999px;
        border: 1px dashed var(--app-border-strong);
        background: transparent;
        color: var(--app-muted);
        font: inherit;
        font-size: 0.82rem;
        font-weight: 700;
        cursor: pointer;
        transition: all 140ms ease;

        mat-icon { font-size: 17px; width: 17px; height: 17px; }

        &:hover { border-color: var(--app-primary); color: var(--app-primary); }
        &.accent-pill {
          border-style: solid;
          background: var(--app-primary-soft);
          border-color: transparent;
          color: var(--app-primary);
        }
      }

      .photo-gallery {
        display: flex;
        flex-wrap: wrap;
        gap: 10px;
      }
      .photo-tile {
        position: relative;
        width: 78px;
        height: 78px;
        border-radius: 14px;
        overflow: hidden;
        border: 1px solid var(--app-border);

        img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
        }
      }
      .photo-remove {
        position: absolute;
        top: 4px;
        right: 4px;
        width: 24px;
        height: 24px;
        border-radius: 50%;
        border: none;
        background: rgba(0, 0, 0, 0.68);
        color: #fff;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        mat-icon { font-size: 15px; width: 15px; height: 15px; }
      }

      .sheet-footer {
        padding: 12px 18px calc(14px + env(safe-area-inset-bottom, 0px));
        border-top: 1px solid var(--app-border);
        background: var(--app-card-bg);
      }
      .primary-save-btn {
        width: 100%;
        height: 52px;
        border-radius: 18px;
        border: none;
        background: var(--app-gradient-orb);
        color: #fff;
        font: inherit;
        font-size: 1rem;
        font-weight: 800;
        letter-spacing: -0.01em;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        cursor: pointer;
        box-shadow: 0 10px 26px rgba(var(--app-primary-rgb), 0.3);
        transition: transform 140ms ease, opacity 140ms ease;

        &:active:not(:disabled) { transform: scale(0.98); }
        &:disabled { opacity: 0.45; cursor: not-allowed; box-shadow: none; }
      }

      @media (max-width: 420px) {
        .type-grid {
          grid-template-columns: repeat(2, 1fr);
        }
      }
    `,
  ],
})
export class EventDialogComponent implements OnInit, OnDestroy {
  readonly data = inject<EventDialogData>(MAT_DIALOG_DATA);
  readonly dialogRef = inject(MatDialogRef<EventDialogComponent>);
  readonly api = inject(ApiService);
  private readonly snack = inject(MatSnackBar);

  readonly children = signal<ChildDto[]>([]);
  readonly eventTypes = signal<EventTypeDto[]>([]);
  readonly existingPhotos = signal<EventPhotoDto[]>([]);
  readonly pendingPhotos = signal<PendingPhotoPreview[]>([]);
  readonly completedMilestones = signal<Set<string>>(new Set());
  readonly saving = signal(false);

  readonly activeOffsetMinutes = signal<number | null>(0);
  readonly showExactTime = signal(false);
  readonly forceShowDuration = signal(false);
  readonly showNotes = signal(false);

  readonly timeOffsets = [
    { minutes: 0, label: 'Jetzt' },
    { minutes: 5, label: '-5m' },
    { minutes: 15, label: '-15m' },
    { minutes: 30, label: '-30m' },
    { minutes: 60, label: '-1h' },
    { minutes: 120, label: '-2h' },
  ];

  readonly durationPresets = [10, 15, 30, 45, 60, 90];

  kind: EventKind = 'RECURRING';
  selectedChildIds: string[] = [];
  eventTypeId: string | null = null;
  title = '';
  occurredAtLocal = toDatetimeLocal(new Date().toISOString());
  durationMinutes: number | null = null;
  notes = '';
  fieldValues: EventFieldValues = {};

  async ngOnInit() {
    const [kids, types] = await Promise.all([
      firstValueFrom(this.api.getChildren()),
      firstValueFrom(this.api.getEventTypes()),
    ]);
    this.children.set(kids);
    this.eventTypes.set(types);

    if (this.data.mode === 'edit' && this.data.event) {
      const e = this.data.event;
      this.kind = e.kind;
      this.selectedChildIds = [e.childId];
      this.eventTypeId = e.eventTypeId;
      this.title = e.title;
      this.occurredAtLocal = toDatetimeLocal(e.occurredAt);
      this.durationMinutes = e.durationMinutes;
      this.notes = e.notes ?? '';
      this.fieldValues = { ...(e.fieldValues || {}) };
      this.existingPhotos.set([...(e.photos || [])]);
      this.activeOffsetMinutes.set(null);
      this.showExactTime.set(true);
      if (this.notes) this.showNotes.set(true);
      if (this.durationMinutes !== null) this.forceShowDuration.set(true);
    } else {
      this.kind = this.data.preselectedKind ?? 'RECURRING';
      if (this.data.preselectedChildId) {
        this.selectedChildIds = [this.data.preselectedChildId];
      } else if (kids.length >= 1) {
        this.selectedChildIds = [kids[0].id];
      }

      if (this.data.prefilledOccurredAt) {
        this.occurredAtLocal = toDatetimeLocal(this.data.prefilledOccurredAt);
        this.activeOffsetMinutes.set(null);
      }
      if (this.data.prefilledDurationMinutes !== undefined) {
        this.durationMinutes = this.data.prefilledDurationMinutes;
        this.forceShowDuration.set(true);
      }

      if (this.data.preselectedEventTypeId) {
        this.eventTypeId = this.data.preselectedEventTypeId;
        const found = types.find((t) => t.id === this.eventTypeId);
        if (found) {
          this.kind = found.kind;
          this.title = found.name;
        }
      } else if (this.kind === 'RECURRING') {
        const firstRecurring = types.find((t) => t.kind === 'RECURRING');
        if (firstRecurring) {
          this.eventTypeId = firstRecurring.id;
          this.title = firstRecurring.name;
        }
      }
    }

    await this.refreshCompletedMilestones();
  }

  ngOnDestroy(): void {
    for (const p of this.pendingPhotos()) {
      URL.revokeObjectURL(p.previewUrl);
    }
  }

  filteredEventTypes(): EventTypeDto[] {
    return this.eventTypes().filter((t) => t.kind === this.kind);
  }

  selectedEventType(): EventTypeDto | null {
    return this.eventTypes().find((t) => t.id === this.eventTypeId) ?? null;
  }

  showDuration(): boolean {
    return (
      this.forceShowDuration() ||
      this.durationMinutes !== null ||
      Boolean(this.selectedEventType()?.hasDuration)
    );
  }

  setKind(nextKind: EventKind) {
    if (this.kind === nextKind) return;
    this.kind = nextKind;
    const current = this.selectedEventType();
    if (current && current.kind !== nextKind) {
      this.eventTypeId = null;
      this.fieldValues = {};
      if (nextKind === 'RECURRING') {
        const first = this.filteredEventTypes()[0];
        if (first) {
          this.eventTypeId = first.id;
          this.title = first.name;
        }
      } else {
        this.title = '';
      }
    }
  }

  selectEventType(et: EventTypeDto | null) {
    if (!et) {
      this.eventTypeId = null;
      this.fieldValues = {};
      if (this.data.mode === 'create') {
        this.title = '';
      }
      return;
    }
    if (this.isMilestoneBlocked(et)) return;
    this.eventTypeId = et.id;
    this.fieldValues = {};
    if (this.data.mode === 'create' || !this.title.trim()) {
      this.title = et.name;
    }
  }

  applyTimeOffset(minutesAgo: number) {
    this.activeOffsetMinutes.set(minutesAgo);
    const target = new Date(Date.now() - minutesAgo * 60_000);
    this.occurredAtLocal = toDatetimeLocal(target.toISOString());
  }

  toggleSelectOption(key: string, opt: string) {
    this.fieldValues[key] = this.fieldValues[key] === opt ? null : opt;
  }

  asNumber(val: unknown): number {
    return typeof val === 'number' ? val : Number(val) || 0;
  }

  toggleRating(key: string, star: number) {
    this.fieldValues[key] = this.fieldValues[key] === star ? null : star;
  }

  numberPresets(field: EventFieldDefinition): number[] {
    const u = (field.unit || '').toLowerCase();
    if (u === 'ml') return [60, 90, 120, 150, 180, 210];
    if (u === '°c' || u === 'c') return [36.8, 37.5, 38.0, 38.5, 39.0];
    return [];
  }

  async toggleChild(id: string) {
    if (this.selectedChildIds.includes(id)) {
      if (this.selectedChildIds.length > 1) {
        this.selectedChildIds = this.selectedChildIds.filter((x) => x !== id);
      }
    } else {
      this.selectedChildIds = [...this.selectedChildIds, id];
    }
    await this.refreshCompletedMilestones();
  }

  async refreshCompletedMilestones() {
    if (this.selectedChildIds.length !== 1) {
      this.completedMilestones.set(new Set());
      return;
    }
    const ids = await firstValueFrom(this.api.getCompletedMilestones(this.selectedChildIds[0]));
    this.completedMilestones.set(new Set(ids));
  }

  isMilestoneBlocked(et: EventTypeDto): boolean {
    if (!et.isMilestoneTemplate) return false;
    if (this.data.mode === 'edit' && this.data.event?.eventTypeId === et.id) return false;
    return this.completedMilestones().has(et.id);
  }

  onFilesSelected(evt: Event) {
    const input = evt.target as HTMLInputElement;
    if (input.files) {
      const additions: PendingPhotoPreview[] = Array.from(input.files).map((file) => ({
        file,
        previewUrl: URL.createObjectURL(file),
      }));
      this.pendingPhotos.update((prev) => [...prev, ...additions]);
      input.value = '';
    }
  }

  removePendingPhoto(index: number) {
    this.pendingPhotos.update((list) => {
      const copy = [...list];
      const [removed] = copy.splice(index, 1);
      if (removed) URL.revokeObjectURL(removed.previewUrl);
      return copy;
    });
  }

  async removeExistingPhoto(photo: EventPhotoDto) {
    await firstValueFrom(this.api.deletePhoto(photo.id));
    this.existingPhotos.update((list) => list.filter((p) => p.id !== photo.id));
  }

  async save() {
    this.saving.set(true);
    try {
      const isoDate =
        this.activeOffsetMinutes() === 0
          ? new Date().toISOString()
          : new Date(this.occurredAtLocal).toISOString();

      const cleanedFields: EventFieldValues = {};
      for (const [k, v] of Object.entries(this.fieldValues)) {
        if (v !== '' && v !== undefined && v !== null) cleanedFields[k] = v;
      }

      if (this.data.mode === 'edit' && this.data.event) {
        await firstValueFrom(
          this.api.updateEvent(this.data.event.id, {
            eventTypeId: this.eventTypeId,
            kind: this.kind,
            title: this.title.trim(),
            occurredAt: isoDate,
            durationMinutes: this.durationMinutes ?? null,
            notes: this.notes.trim() || null,
            fieldValues: cleanedFields,
          }),
        );
        for (const item of this.pendingPhotos()) {
          await firstValueFrom(this.api.uploadEventPhoto(this.data.event.id, item.file));
        }
      } else {
        const created = await firstValueFrom(
          this.api.createEvents({
            childIds: this.selectedChildIds,
            eventTypeId: this.eventTypeId,
            kind: this.kind,
            title: this.title.trim(),
            occurredAt: isoDate,
            durationMinutes: this.durationMinutes ?? null,
            notes: this.notes.trim() || null,
            fieldValues: cleanedFields,
          }),
        );
        for (const ev of created) {
          for (const item of this.pendingPhotos()) {
            await firstValueFrom(this.api.uploadEventPhoto(ev.id, item.file));
          }
        }
      }

      this.dialogRef.close(true);
    } catch (err: any) {
      this.snack.open(err?.error?.message || 'Error saving event', 'OK', { duration: 4000 });
    } finally {
      this.saving.set(false);
    }
  }
}
