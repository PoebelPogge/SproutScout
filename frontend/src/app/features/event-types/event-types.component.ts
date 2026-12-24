import { CommonModule } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { TranslocoModule, TranslocoService } from '@jsverse/transloco';
import { CustomFieldType, EventFieldDefinition, EventKind, EventTypeDto } from '@sproutscout/shared';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';

interface EditableField {
  key: string;
  label: string;
  type: CustomFieldType;
  unit: string;
  optionsCsv: string;
}

@Component({
  selector: 'app-event-types',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    TranslocoModule,
    MatCardModule,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatCheckboxModule,
    MatSnackBarModule,
  ],
  template: `
    <div class="page-container">
      <div class="page-header">
        <h1>{{ 'eventTypes.title' | transloco }}</h1>
        @if (auth.canWrite() && !showForm()) {
          <button mat-flat-button color="primary" (click)="openNew()">
            <mat-icon>add</mat-icon>
            {{ 'eventTypes.add' | transloco }}
          </button>
        }
      </div>

      @if (auth.canWrite() && showForm()) {
        <mat-card class="form-card">
          <h3>{{ (editingId() ? 'common.edit' : 'eventTypes.add') | transloco }}</h3>
          <div class="form-grid">
            <mat-form-field appearance="outline">
              <mat-label>{{ 'eventTypes.name' | transloco }}</mat-label>
              <input matInput [(ngModel)]="name" required />
            </mat-form-field>

            <mat-form-field appearance="outline">
              <mat-label>{{ 'eventTypes.kind' | transloco }}</mat-label>
              <mat-select [(ngModel)]="kind">
                <mat-option value="RECURRING">{{ 'common.recurring' | transloco }}</mat-option>
                <mat-option value="ONE_TIME">{{ 'common.oneTime' | transloco }}</mat-option>
              </mat-select>
            </mat-form-field>

            <mat-form-field appearance="outline">
              <mat-label>{{ 'eventTypes.icon' | transloco }}</mat-label>
              <input matInput [(ngModel)]="icon" placeholder="event_repeat" />
              <mat-icon matSuffix>{{ icon || 'event' }}</mat-icon>
            </mat-form-field>

            <mat-form-field appearance="outline">
              <mat-label>{{ 'eventTypes.color' | transloco }}</mat-label>
              <input matInput type="color" [(ngModel)]="color" />
            </mat-form-field>
          </div>

          <div class="checks-row">
            <mat-checkbox [(ngModel)]="hasDuration">{{ 'eventTypes.hasDuration' | transloco }}</mat-checkbox>
            @if (kind === 'ONE_TIME') {
              <mat-checkbox [(ngModel)]="isMilestoneTemplate">
                {{ 'eventTypes.milestoneTemplate' | transloco }}
              </mat-checkbox>
            }
          </div>

          <div class="fields-section">
            <div class="fields-header">
              <strong>{{ 'eventTypes.customFields' | transloco }}</strong>
              <button mat-stroked-button type="button" (click)="addField()">
                <mat-icon>add</mat-icon>
                {{ 'eventTypes.addField' | transloco }}
              </button>
            </div>

            @for (f of fields; track $index) {
              <div class="field-row">
                <mat-form-field appearance="outline">
                  <mat-label>{{ 'eventTypes.fieldKey' | transloco }}</mat-label>
                  <input matInput [(ngModel)]="f.key" placeholder="amount_ml" />
                </mat-form-field>
                <mat-form-field appearance="outline">
                  <mat-label>{{ 'eventTypes.fieldLabel' | transloco }}</mat-label>
                  <input matInput [(ngModel)]="f.label" placeholder="Menge" />
                </mat-form-field>
                <mat-form-field appearance="outline">
                  <mat-label>{{ 'eventTypes.fieldType' | transloco }}</mat-label>
                  <mat-select [(ngModel)]="f.type">
                    <mat-option value="number">Number</mat-option>
                    <mat-option value="text">Text</mat-option>
                    <mat-option value="rating">Rating (1–5)</mat-option>
                    <mat-option value="boolean">Checkbox</mat-option>
                    <mat-option value="select">Select</mat-option>
                  </mat-select>
                </mat-form-field>
                @if (f.type === 'number') {
                  <mat-form-field appearance="outline">
                    <mat-label>{{ 'eventTypes.fieldUnit' | transloco }}</mat-label>
                    <input matInput [(ngModel)]="f.unit" placeholder="ml / °C / kg" />
                  </mat-form-field>
                }
                @if (f.type === 'select') {
                  <mat-form-field appearance="outline">
                    <mat-label>{{ 'eventTypes.fieldOptions' | transloco }}</mat-label>
                    <input matInput [(ngModel)]="f.optionsCsv" placeholder="Nass, Voll, Beides" />
                  </mat-form-field>
                }
                <button mat-icon-button color="warn" type="button" (click)="fields.splice($index, 1)">
                  <mat-icon>delete</mat-icon>
                </button>
              </div>
            }
          </div>

          <div class="actions">
            <button mat-flat-button color="primary" (click)="save()" [disabled]="!name.trim()">
              {{ 'common.save' | transloco }}
            </button>
            <button mat-button (click)="resetForm()">{{ 'common.cancel' | transloco }}</button>
          </div>
        </mat-card>
      }

      <div class="card-grid">
        @for (et of eventTypes(); track et.id) {
          <mat-card class="type-card">
            <div class="type-top">
              <div class="icon-badge" [style.background]="et.color + '22'" [style.color]="et.color">
                <mat-icon>{{ et.icon }}</mat-icon>
              </div>
              <div class="info">
                <strong>{{ et.name }}</strong>
                <div class="muted sub">
                  {{ (et.kind === 'ONE_TIME' ? 'common.oneTime' : 'common.recurring') | transloco }}
                  @if (et.isMilestoneTemplate) {
                    · {{ 'common.milestone' | transloco }}
                  }
                  · {{ et.eventCount ?? 0 }} Events
                </div>
              </div>
              @if (auth.canWrite()) {
                <button mat-icon-button (click)="startEdit(et)"><mat-icon>edit</mat-icon></button>
                <button mat-icon-button color="warn" (click)="remove(et)"><mat-icon>delete</mat-icon></button>
              }
            </div>
            @if (et.fieldDefinitions.length > 0) {
              <div class="field-tags">
                @for (fd of et.fieldDefinitions; track fd.key) {
                  <span class="pill">{{ fd.label }} ({{ fd.type }}{{ fd.unit ? ', ' + fd.unit : '' }})</span>
                }
              </div>
            }
          </mat-card>
        }
      </div>
    </div>
  `,
  styles: [
    `
      .form-card { padding: 16px; margin-bottom: 18px; h3 { margin: 0 0 12px; } }
      .form-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 10px; }
      .checks-row { display: flex; flex-wrap: wrap; gap: 16px; margin-bottom: 12px; }
      .fields-section { border-top: 1px solid var(--app-border); padding-top: 12px; margin-bottom: 12px; }
      .fields-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px; }
      .field-row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
      .actions { display: flex; gap: 8px; }
      .type-card { padding: 14px; display: flex; flex-direction: column; gap: 10px; }
      .type-top { display: flex; align-items: center; gap: 10px; }
      .icon-badge { width: 40px; height: 40px; border-radius: 10px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
      .info { flex: 1; min-width: 0; }
      .sub { font-size: 0.8rem; }
      .field-tags { display: flex; flex-wrap: wrap; gap: 6px; }
    `,
  ],
})
export class EventTypesComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly api = inject(ApiService);
  private readonly snack = inject(MatSnackBar);
  private readonly transloco = inject(TranslocoService);

  readonly eventTypes = signal<EventTypeDto[]>([]);
  readonly editingId = signal<string | null>(null);
  readonly showForm = signal(false);

  name = '';
  kind: EventKind = 'RECURRING';
  icon = 'event_repeat';
  color = '#00897b';
  isMilestoneTemplate = false;
  hasDuration = false;
  fields: EditableField[] = [];

  async ngOnInit() {
    await this.load();
  }

  async load() {
    this.eventTypes.set(await firstValueFrom(this.api.getEventTypes()));
  }

  addField() {
    this.fields.push({ key: '', label: '', type: 'number', unit: '', optionsCsv: '' });
  }

  openNew() {
    this.resetForm();
    this.showForm.set(true);
  }

  startEdit(et: EventTypeDto) {
    this.editingId.set(et.id);
    this.showForm.set(true);
    this.name = et.name;
    this.kind = et.kind;
    this.icon = et.icon;
    this.color = et.color;
    this.isMilestoneTemplate = et.isMilestoneTemplate;
    this.hasDuration = et.hasDuration;
    this.fields = et.fieldDefinitions.map((fd) => ({
      key: fd.key,
      label: fd.label,
      type: fd.type,
      unit: fd.unit || '',
      optionsCsv: (fd.options || []).join(', '),
    }));
  }

  resetForm() {
    this.editingId.set(null);
    this.name = '';
    this.kind = 'RECURRING';
    this.icon = 'event_repeat';
    this.color = '#00897b';
    this.isMilestoneTemplate = false;
    this.hasDuration = false;
    this.fields = [];
    this.showForm.set(false);
  }

  async save() {
    const fieldDefinitions: EventFieldDefinition[] = this.fields
      .filter((f) => f.key.trim() && f.label.trim())
      .map((f) => ({
        key: f.key.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_'),
        label: f.label.trim(),
        type: f.type,
        ...(f.unit.trim() ? { unit: f.unit.trim() } : {}),
        ...(f.type === 'select'
          ? {
              options: f.optionsCsv
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean),
            }
          : {}),
      }));

    const payload = {
      name: this.name.trim(),
      kind: this.kind,
      icon: this.icon.trim() || 'event',
      color: this.color,
      isMilestoneTemplate: this.kind === 'ONE_TIME' ? this.isMilestoneTemplate : false,
      hasDuration: this.hasDuration,
      fieldDefinitions,
    };

    try {
      const id = this.editingId();
      if (id) {
        await firstValueFrom(this.api.updateEventType(id, payload));
      } else {
        await firstValueFrom(this.api.createEventType(payload));
      }
      this.resetForm();
      this.snack.open('Saved', 'OK', { duration: 1800 });
      await this.load();
    } catch (err: any) {
      this.snack.open(err?.error?.message || 'Error', 'OK', { duration: 3500 });
    }
  }

  async remove(et: EventTypeDto) {
    const msg = this.transloco.translate('eventTypes.deleteConfirm', {
      name: et.name,
      count: et.eventCount ?? 0,
    });
    if (!confirm(msg)) return;
    await firstValueFrom(this.api.deleteEventType(et.id));
    await this.load();
  }
}
