import { CommonModule } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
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
    <div class="page-container">
      <div class="page-header">
        <h1>{{ 'children.title' | transloco }}</h1>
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
          <form (ngSubmit)="save()" class="inline-form">
            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>{{ 'children.name' | transloco }}</mat-label>
              <input matInput name="name" [(ngModel)]="name" required />
            </mat-form-field>

            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>{{ 'children.birthDate' | transloco }}</mat-label>
              <input matInput type="date" name="birthDate" [(ngModel)]="birthDate" required />
            </mat-form-field>

            <mat-form-field appearance="outline" subscriptSizing="dynamic" class="color-field">
              <mat-label>{{ 'children.color' | transloco }}</mat-label>
              <input matInput type="color" name="color" [(ngModel)]="color" />
            </mat-form-field>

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
      .form-card { padding: 18px; margin-bottom: 18px; h3 { margin: 0 0 14px; font-weight: 700; } }
      .inline-form { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; }
      .color-field { width: 100px; }
      .form-actions { display: flex; gap: 8px; }
      .child-card { padding: 16px; &:hover { box-shadow: var(--app-shadow-md) !important; } }
      .row { display: flex; align-items: center; gap: 12px; }
      .avatar {
        width: 46px; height: 46px; border-radius: 15px; color: #fff;
        display: flex; align-items: center; justify-content: center; font-weight: 800; font-size: 1.15rem;
      }
      .info { flex: 1; strong { font-size: 1rem; } }
    `,
  ],
})
export class ChildrenComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly api = inject(ApiService);
  private readonly snack = inject(MatSnackBar);
  private readonly transloco = inject(TranslocoService);

  readonly children = signal<ChildDto[]>([]);
  readonly editingId = signal<string | null>(null);
  readonly showForm = signal(false);

  name = '';
  birthDate = '';
  color = '#00838f';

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
    this.color = '#00838f';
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
