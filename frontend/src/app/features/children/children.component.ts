import { CommonModule } from '@angular/common';
import { Component, inject, input, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { TranslocoModule, TranslocoService } from '@jsverse/transloco';
import { ChildDto } from '@sproutscout/shared';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';

@Component({
  selector: 'app-children',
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
    MatSnackBarModule,
  ],
  template: `
    <div [class.page-container]="!embedded()">
      <div class="section-head">
        <div>
          <h2>{{ 'children.title' | transloco }}</h2>
          <p class="muted sub">{{ 'children.subtitle' | transloco }}</p>
        </div>
        @if (auth.canWrite() && !showForm()) {
          <button mat-flat-button color="primary" (click)="openNew()">
            <mat-icon>add</mat-icon>
            {{ 'children.add' | transloco }}
          </button>
        }
      </div>

      @if (auth.canWrite() && showForm()) {
        <mat-card class="form-card">
          <h3>{{ (editingId() ? 'common.edit' : 'children.add') | transloco }}</h3>
          <form (ngSubmit)="save()" class="child-form">
            <div class="inputs-row">
              <mat-form-field appearance="outline" subscriptSizing="dynamic">
                <mat-label>{{ 'children.name' | transloco }}</mat-label>
                <input matInput name="name" [(ngModel)]="name" required />
              </mat-form-field>

              <mat-form-field appearance="outline" subscriptSizing="dynamic">
                <mat-label>{{ 'children.birthDate' | transloco }}</mat-label>
                <input matInput type="date" name="birthDate" [(ngModel)]="birthDate" required />
              </mat-form-field>
            </div>

            <div class="swatches-block">
              <span class="swatch-label">{{ 'children.color' | transloco }}</span>
              <div class="swatches-row">
                @for (c of colorSwatches; track c) {
                  <button
                    type="button"
                    class="swatch-dot"
                    [style.background]="c"
                    [class.selected]="color === c"
                    (click)="color = c"
                  >
                    @if (color === c) {
                      <mat-icon>check</mat-icon>
                    }
                  </button>
                }
                <label class="custom-color-chip">
                  <input type="color" name="color" [(ngModel)]="color" />
                  <mat-icon>palette</mat-icon>
                </label>
              </div>
            </div>

            <div class="form-actions">
              <button mat-flat-button color="primary" type="submit" [disabled]="!name.trim() || !birthDate">
                {{ 'common.save' | transloco }}
              </button>
              <button mat-button type="button" (click)="resetForm()">{{ 'common.cancel' | transloco }}</button>
            </div>
          </form>
        </mat-card>
      }

      <div class="card-grid">
        @for (child of children(); track child.id) {
          <mat-card class="child-card">
            <div class="row">
              <span class="avatar" [style.background]="child.color">
                {{ child.name.slice(0, 1).toUpperCase() }}
              </span>
              <div class="info">
                <strong>{{ child.name }}</strong>
                <div class="muted">{{ child.birthDate | date : 'mediumDate' }}</div>
              </div>
              @if (auth.canWrite()) {
                <button mat-icon-button (click)="startEdit(child)">
                  <mat-icon>edit</mat-icon>
                </button>
                <button mat-icon-button color="warn" (click)="remove(child)">
                  <mat-icon>delete_outline</mat-icon>
                </button>
              }
            </div>
          </mat-card>
        }
      </div>
    </div>
  `,
  styles: [
    `
      .section-head {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        margin-bottom: 16px;
        h2 { margin: 0; font-family: var(--app-font-display); font-size: 1.3rem; font-weight: 700; }
        .sub { margin: 2px 0 0; font-size: 0.84rem; }
      }
      .form-card { padding: 18px; margin-bottom: 18px; h3 { margin: 0 0 14px; font-weight: 700; } }
      .child-form { display: flex; flex-direction: column; gap: 14px; }
      .inputs-row { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 12px; }
      .swatches-block { display: flex; flex-direction: column; gap: 8px; }
      .swatch-label { font-size: 0.78rem; font-weight: 700; color: var(--app-muted); text-transform: uppercase; letter-spacing: 0.04em; }
      .swatches-row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
      .swatch-dot {
        width: 36px; height: 36px; border-radius: 12px; border: 2px solid transparent;
        color: #fff; display: inline-flex; align-items: center; justify-content: center;
        cursor: pointer; transition: transform 140ms ease;
        mat-icon { font-size: 18px; width: 18px; height: 18px; }
        &.selected { transform: scale(1.08); box-shadow: 0 0 0 2px var(--app-card-bg), 0 0 0 4px var(--app-text); }
      }
      .custom-color-chip {
        width: 36px; height: 36px; border-radius: 12px; border: 1px dashed var(--app-border-strong);
        display: inline-flex; align-items: center; justify-content: center; cursor: pointer; position: relative; overflow: hidden;
        input { position: absolute; opacity: 0; inset: 0; cursor: pointer; }
        mat-icon { font-size: 18px; width: 18px; height: 18px; color: var(--app-muted); }
      }
      .form-actions { display: flex; gap: 8px; }
      .child-card { padding: 16px; &:hover { box-shadow: var(--app-shadow-md) !important; } }
      .row { display: flex; align-items: center; gap: 12px; }
      .avatar {
        width: 48px; height: 48px; border-radius: 16px; color: #fff;
        display: flex; align-items: center; justify-content: center; font-weight: 800; font-size: 1.2rem;
      }
      .info { flex: 1; strong { font-size: 1.02rem; } }
    `,
  ],
})
export class ChildrenComponent implements OnInit {
  readonly embedded = input(false);
  readonly auth = inject(AuthService);
  private readonly api = inject(ApiService);
  private readonly snack = inject(MatSnackBar);
  private readonly transloco = inject(TranslocoService);

  readonly children = signal<ChildDto[]>([]);
  readonly editingId = signal<string | null>(null);
  readonly showForm = signal(false);

  readonly colorSwatches = [
    '#0d9488',
    '#3b82f6',
    '#8b5cf6',
    '#ec4899',
    '#f59e0b',
    '#10b981',
    '#ef4444',
    '#6366f1',
  ];

  name = '';
  birthDate = '';
  color = '#0d9488';

  async ngOnInit() {
    await this.load();
    if (this.children().length === 0) {
      this.showForm.set(true);
    }
  }

  async load() {
    this.children.set(await firstValueFrom(this.api.getChildren()));
  }

  openNew() {
    this.resetForm();
    this.showForm.set(true);
  }

  startEdit(child: ChildDto) {
    this.editingId.set(child.id);
    this.name = child.name;
    this.birthDate = child.birthDate.slice(0, 10);
    this.color = child.color;
    this.showForm.set(true);
  }

  resetForm() {
    this.editingId.set(null);
    this.name = '';
    this.birthDate = '';
    this.color = '#0d9488';
    this.showForm.set(false);
  }

  async save() {
    const id = this.editingId();
    if (id) {
      await firstValueFrom(
        this.api.updateChild(id, { name: this.name, birthDate: this.birthDate, color: this.color }),
      );
    } else {
      await firstValueFrom(
        this.api.createChild({ name: this.name, birthDate: this.birthDate, color: this.color }),
      );
    }
    this.resetForm();
    this.snack.open('OK', 'OK', { duration: 1800 });
    await this.load();
  }

  async remove(child: ChildDto) {
    const msg = this.transloco.translate('children.confirmDelete', { name: child.name });
    if (!confirm(msg)) return;
    await firstValueFrom(this.api.deleteChild(child.id));
    await this.load();
  }
}
