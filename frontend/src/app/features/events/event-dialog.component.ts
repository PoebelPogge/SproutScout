import { CommonModule } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { TranslocoModule } from '@jsverse/transloco';
import {
  ChildDto,
  EventDto,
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
    MatButtonToggleModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatCheckboxModule,
    MatIconModule,
    MatSnackBarModule,
  ],
  template: `
    <h2 mat-dialog-title>
      {{ (data.mode === 'edit' ? 'eventDialog.editTitle' : 'eventDialog.createTitle') | transloco }}
    </h2>

    <mat-dialog-content class="dialog-body">
      <div class="kind-row">
        <mat-button-toggle-group [(ngModel)]="kind" (ngModelChange)="onKindChange()" name="kind">
          <mat-button-toggle value="RECURRING">
            <mat-icon>event_repeat</mat-icon>
            {{ 'common.recurring' | transloco }}
          </mat-button-toggle>
          <mat-button-toggle value="ONE_TIME">
            <mat-icon>auto_awesome</mat-icon>
            {{ 'common.oneTime' | transloco }}
          </mat-button-toggle>
        </mat-button-toggle-group>
      </div>

      @if (data.mode === 'create') {
        <div class="section-label">{{ 'eventDialog.children' | transloco }}</div>
        <div class="children-checks">
          @for (child of children(); track child.id) {
            <mat-checkbox
              [checked]="selectedChildIds.includes(child.id)"
              (change)="toggleChild(child.id, $event.checked)"
            >
              {{ child.name }}
            </mat-checkbox>
          }
        </div>
      }

      <mat-form-field appearance="outline" class="full-width">
        <mat-label>{{ 'eventDialog.eventType' | transloco }}</mat-label>
        <mat-select [(ngModel)]="eventTypeId" (ngModelChange)="onEventTypeChange()" name="eventTypeId">
          @if (kind === 'ONE_TIME') {
            <mat-option [value]="null">{{ 'eventDialog.freeOneTime' | transloco }}</mat-option>
          }
          @for (et of filteredEventTypes(); track et.id) {
            <mat-option [value]="et.id" [disabled]="isMilestoneBlocked(et)">
              <mat-icon>{{ et.icon }}</mat-icon>
              {{ et.name }}
              @if (et.isMilestoneTemplate) {
                ({{ 'common.milestone' | transloco }})
              }
              @if (isMilestoneBlocked(et)) {
                – {{ 'eventDialog.alreadyCompleted' | transloco }}
              }
            </mat-option>
          }
        </mat-select>
      </mat-form-field>

      <mat-form-field appearance="outline" class="full-width">
        <mat-label>{{ 'eventDialog.title' | transloco }}</mat-label>
        <input matInput [(ngModel)]="title" name="title" required />
      </mat-form-field>

      <div class="two-col">
        <mat-form-field appearance="outline">
          <mat-label>{{ 'eventDialog.occurredAt' | transloco }}</mat-label>
          <input matInput type="datetime-local" [(ngModel)]="occurredAtLocal" name="occurredAt" required />
        </mat-form-field>

        <mat-form-field appearance="outline">
          <mat-label>{{ 'eventDialog.durationMinutes' | transloco }}</mat-label>
          <input matInput type="number" min="0" [(ngModel)]="durationMinutes" name="durationMinutes" />
        </mat-form-field>
      </div>

      @if (selectedEventType()?.fieldDefinitions?.length) {
        <div class="custom-fields">
          @for (field of selectedEventType()!.fieldDefinitions; track field.key) {
            @if (field.type === 'select' && field.options?.length) {
              <mat-form-field appearance="outline" class="full-width">
                <mat-label>{{ field.label }}</mat-label>
                <mat-select [(ngModel)]="fieldValues[field.key]" [name]="'f_' + field.key">
                  <mat-option [value]="null">—</mat-option>
                  @for (opt of field.options; track opt) {
                    <mat-option [value]="opt">{{ opt }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>
            } @else if (field.type === 'number' || field.type === 'rating') {
              <mat-form-field appearance="outline" class="full-width">
                <mat-label>{{ field.label }} {{ field.unit ? '(' + field.unit + ')' : '' }}</mat-label>
                <input
                  matInput
                  type="number"
                  [min]="field.type === 'rating' ? 1 : null"
                  [max]="field.type === 'rating' ? 5 : null"
                  step="any"
                  [(ngModel)]="fieldValues[field.key]"
                  [name]="'f_' + field.key"
                />
              </mat-form-field>
            } @else if (field.type === 'boolean') {
              <mat-checkbox
                [checked]="!!fieldValues[field.key]"
                (change)="fieldValues[field.key] = $event.checked"
              >
                {{ field.label }}
              </mat-checkbox>
            } @else {
              <mat-form-field appearance="outline" class="full-width">
                <mat-label>{{ field.label }}</mat-label>
                <input matInput [(ngModel)]="fieldValues[field.key]" [name]="'f_' + field.key" />
              </mat-form-field>
            }
          }
        </div>
      }

      <mat-form-field appearance="outline" class="full-width">
        <mat-label>{{ 'eventDialog.notes' | transloco }}</mat-label>
        <textarea matInput rows="3" [(ngModel)]="notes" name="notes"></textarea>
      </mat-form-field>

      <div class="photos-section">
        <div class="section-label">{{ 'eventDialog.photos' | transloco }}</div>
        <div class="photo-thumbs">
          @for (photo of existingPhotos(); track photo.id) {
            <div class="thumb-item">
              <img [src]="api.photoUrl(photo.id, true)" [alt]="photo.originalName" />
              <button mat-icon-button color="warn" class="del-btn" (click)="removeExistingPhoto(photo)">
                <mat-icon>close</mat-icon>
              </button>
            </div>
          }
          @for (file of pendingFiles; track file.name + $index) {
            <div class="thumb-chip">
              <mat-icon>image</mat-icon>
              <span>{{ file.name }}</span>
              <button mat-icon-button (click)="pendingFiles.splice($index, 1)">
                <mat-icon>close</mat-icon>
              </button>
            </div>
          }
        </div>
        <input #fileInput type="file" accept="image/*" multiple hidden (change)="onFilesSelected($event)" />
        <button mat-stroked-button type="button" (click)="fileInput.click()">
          <mat-icon>add_a_photo</mat-icon>
          {{ 'eventDialog.addPhoto' | transloco }}
        </button>
      </div>
    </mat-dialog-content>

    <mat-dialog-actions align="end">
      <button mat-button (click)="dialogRef.close(false)">{{ 'common.cancel' | transloco }}</button>
      <button
        mat-flat-button
        color="primary"
        [disabled]="saving() || !title.trim() || (data.mode === 'create' && selectedChildIds.length === 0)"
        (click)="save()"
      >
        {{ 'common.save' | transloco }}
      </button>
    </mat-dialog-actions>
  `,
  styles: [
    `
      .dialog-body {
        display: flex;
        flex-direction: column;
        gap: 10px;
        min-width: min(480px, 82vw);
        padding-top: 8px;
      }
      .kind-row {
        display: flex;
        justify-content: center;
        margin-bottom: 6px;
      }
      .section-label {
        font-size: 0.85rem;
        font-weight: 600;
        margin-bottom: 4px;
      }
      .children-checks {
        display: flex;
        flex-wrap: wrap;
        gap: 12px;
        margin-bottom: 8px;
      }
      .two-col {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 10px;
      }
      .custom-fields {
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .photo-thumbs {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        margin-bottom: 8px;
      }
      .thumb-item {
        position: relative;
        width: 76px;
        height: 76px;
        img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          border-radius: 8px;
        }
        .del-btn {
          position: absolute;
          top: -8px;
          right: -8px;
          background: rgba(0, 0, 0, 0.65);
          color: #fff;
          transform: scale(0.75);
        }
      }
      .thumb-chip {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 4px 8px;
        border-radius: 8px;
        border: 1px solid var(--app-border);
        font-size: 0.85rem;
      }
      @media (max-width: 560px) {
        .two-col {
          grid-template-columns: 1fr;
        }
      }
    `,
  ],
})
export class EventDialogComponent implements OnInit {
  readonly data = inject<EventDialogData>(MAT_DIALOG_DATA);
  readonly dialogRef = inject(MatDialogRef<EventDialogComponent>);
  readonly api = inject(ApiService);
  private readonly snack = inject(MatSnackBar);

  readonly children = signal<ChildDto[]>([]);
  readonly eventTypes = signal<EventTypeDto[]>([]);
  readonly existingPhotos = signal<EventPhotoDto[]>([]);
  readonly completedMilestones = signal<Set<string>>(new Set());
  readonly saving = signal(false);

  kind: EventKind = 'RECURRING';
  selectedChildIds: string[] = [];
  eventTypeId: string | null = null;
  title = '';
  occurredAtLocal = toDatetimeLocal(new Date().toISOString());
  durationMinutes: number | null = null;
  notes = '';
  fieldValues: EventFieldValues = {};
  pendingFiles: File[] = [];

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
    } else {
      this.kind = this.data.preselectedKind ?? 'RECURRING';
      if (this.data.preselectedChildId) {
        this.selectedChildIds = [this.data.preselectedChildId];
      } else if (kids.length === 1) {
        this.selectedChildIds = [kids[0].id];
      }
      if (this.data.preselectedEventTypeId) {
        this.eventTypeId = this.data.preselectedEventTypeId;
        const found = types.find((t) => t.id === this.eventTypeId);
        if (found) {
          this.kind = found.kind;
          this.title = found.name;
        }
      }
    }

    await this.refreshCompletedMilestones();
  }

  filteredEventTypes(): EventTypeDto[] {
    return this.eventTypes().filter((t) => t.kind === this.kind);
  }

  selectedEventType(): EventTypeDto | null {
    return this.eventTypes().find((t) => t.id === this.eventTypeId) ?? null;
  }

  async toggleChild(id: string, checked: boolean) {
    if (checked) {
      if (!this.selectedChildIds.includes(id)) this.selectedChildIds.push(id);
    } else {
      this.selectedChildIds = this.selectedChildIds.filter((x) => x !== id);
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

  onKindChange() {
    const current = this.selectedEventType();
    if (current && current.kind !== this.kind) {
      this.eventTypeId = null;
      this.fieldValues = {};
    }
  }

  onEventTypeChange() {
    const et = this.selectedEventType();
    if (et && !this.title.trim()) {
      this.title = et.name;
    } else if (et && this.data.mode === 'create') {
      this.title = et.name;
    }
  }

  onFilesSelected(evt: Event) {
    const input = evt.target as HTMLInputElement;
    if (input.files) {
      this.pendingFiles.push(...Array.from(input.files));
      input.value = '';
    }
  }

  async removeExistingPhoto(photo: EventPhotoDto) {
    await firstValueFrom(this.api.deletePhoto(photo.id));
    this.existingPhotos.update((list) => list.filter((p) => p.id !== photo.id));
  }

  async save() {
    this.saving.set(true);
    try {
      const isoDate = new Date(this.occurredAtLocal).toISOString();
      const cleanedFields: EventFieldValues = {};
      for (const [k, v] of Object.entries(this.fieldValues)) {
        if (v !== '' && v !== undefined) cleanedFields[k] = v;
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
        for (const file of this.pendingFiles) {
          await firstValueFrom(this.api.uploadEventPhoto(this.data.event.id, file));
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
          for (const file of this.pendingFiles) {
            await firstValueFrom(this.api.uploadEventPhoto(ev.id, file));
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
