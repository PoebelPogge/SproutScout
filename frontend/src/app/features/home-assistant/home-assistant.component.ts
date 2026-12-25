import { CommonModule } from '@angular/common';
import { Component, inject, input, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatTabsModule } from '@angular/material/tabs';
import { TranslocoModule } from '@jsverse/transloco';
import {
  ChildDto,
  EventFieldValues,
  EventTypeDto,
  HaTriggerDirection,
  HomeAssistantTriggerDto,
  MqttSettingsDto,
} from '@sproutscout/shared';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';

@Component({
  selector: 'app-home-assistant',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    TranslocoModule,
    MatTabsModule,
    MatCardModule,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatCheckboxModule,
    MatSlideToggleModule,
    MatSnackBarModule,
  ],
  template: `
    <div [class.page-container]="!embedded()">
      @if (!embedded()) {
        <div class="page-header">
          <h1>{{ 'ha.title' | transloco }}</h1>
        </div>
      }

      <mat-tab-group>
        <!-- Tab 1: HA Triggers / Presets -->
        <mat-tab [label]="'ha.triggersTab' | transloco">
          <div class="tab-content">
            @if (auth.canWrite() && !showTriggerForm()) {
              <div style="margin-bottom:16px">
                <button mat-flat-button color="primary" (click)="showTriggerForm.set(true)">
                  <mat-icon>add</mat-icon>
                  {{ 'ha.addTrigger' | transloco }}
                </button>
              </div>
            }
            @if (auth.canWrite() && showTriggerForm()) {
              <mat-card class="form-card">
                <h3>{{ 'ha.addTrigger' | transloco }}</h3>
                <div class="form-grid">
                  <mat-form-field appearance="outline">
                    <mat-label>{{ 'ha.triggerName' | transloco }}</mat-label>
                    <input matInput [(ngModel)]="tName" placeholder="Windel gewechselt (Nass)" />
                  </mat-form-field>

                  <mat-form-field appearance="outline">
                    <mat-label>{{ 'timeline.child' | transloco }}</mat-label>
                    <mat-select [(ngModel)]="tChildId">
                      @for (c of children(); track c.id) {
                        <mat-option [value]="c.id">{{ c.name }}</mat-option>
                      }
                    </mat-select>
                  </mat-form-field>

                  <mat-form-field appearance="outline">
                    <mat-label>{{ 'timeline.eventType' | transloco }}</mat-label>
                    <mat-select [(ngModel)]="tEventTypeId" (ngModelChange)="tDefaultFields = {}">
                      @for (et of eventTypes(); track et.id) {
                        <mat-option [value]="et.id">{{ et.name }}</mat-option>
                      }
                    </mat-select>
                  </mat-form-field>

                  <mat-form-field appearance="outline">
                    <mat-label>{{ 'ha.direction' | transloco }}</mat-label>
                    <mat-select [(ngModel)]="tDirection">
                      <mat-option value="BOTH">{{ 'ha.dirBoth' | transloco }}</mat-option>
                      <mat-option value="INBOUND">{{ 'ha.dirInbound' | transloco }}</mat-option>
                      <mat-option value="OUTBOUND">{{ 'ha.dirOutbound' | transloco }}</mat-option>
                    </mat-select>
                  </mat-form-field>

                  <mat-form-field appearance="outline">
                    <mat-label>{{ 'ha.defaultTitle' | transloco }}</mat-label>
                    <input matInput [(ngModel)]="tDefaultTitle" />
                  </mat-form-field>

                  <mat-form-field appearance="outline">
                    <mat-label>{{ 'ha.debounce' | transloco }}</mat-label>
                    <input matInput type="number" min="0" [(ngModel)]="tDebounceSeconds" />
                  </mat-form-field>
                </div>

                @if (selectedTriggerEventType()?.fieldDefinitions?.length) {
                  <div class="preset-fields">
                    @for (field of selectedTriggerEventType()!.fieldDefinitions; track field.key) {
                      @if (field.type === 'select' && field.options?.length) {
                        <mat-form-field appearance="outline">
                          <mat-label>{{ field.label }} (Preset)</mat-label>
                          <mat-select [(ngModel)]="tDefaultFields[field.key]">
                            <mat-option [value]="null">—</mat-option>
                            @for (opt of field.options; track opt) {
                              <mat-option [value]="opt">{{ opt }}</mat-option>
                            }
                          </mat-select>
                        </mat-form-field>
                      } @else if (field.type === 'number' || field.type === 'rating') {
                        <mat-form-field appearance="outline">
                          <mat-label>{{ field.label }} (Preset)</mat-label>
                          <input matInput type="number" [(ngModel)]="tDefaultFields[field.key]" />
                        </mat-form-field>
                      } @else if (field.type === 'text') {
                        <mat-form-field appearance="outline">
                          <mat-label>{{ field.label }} (Preset)</mat-label>
                          <input matInput [(ngModel)]="tDefaultFields[field.key]" />
                        </mat-form-field>
                      }
                    }
                  </div>
                }

                <div class="btn-row">
                  <button
                    mat-flat-button
                    color="primary"
                    (click)="createTrigger()"
                    [disabled]="!tName.trim() || !tChildId || !tEventTypeId"
                  >
                    <mat-icon>add</mat-icon>
                    {{ 'ha.addTrigger' | transloco }}
                  </button>
                  <button mat-button (click)="showTriggerForm.set(false)">
                    {{ 'common.cancel' | transloco }}
                  </button>
                </div>
              </mat-card>
            }

            <div class="card-grid">
              @for (tr of triggers(); track tr.id) {
                <mat-card class="trigger-card">
                  <div class="trigger-top">
                    <div>
                      <strong>{{ tr.name }}</strong>
                      <div class="muted sub">
                        {{ tr.child?.name }} · {{ tr.eventType?.name }}
                      </div>
                    </div>
                    <span class="pill">{{ tr.direction }}</span>
                  </div>

                  <div class="muted sub">
                    Topic slug: <code>{{ tr.slug }}</code> · Debounce: {{ tr.debounceSeconds }}s
                  </div>

                  @if (auth.canWrite()) {
                    <div class="trigger-actions">
                      <mat-slide-toggle [checked]="tr.enabled" (change)="toggleTrigger(tr, $event.checked)">
                        {{ 'ha.enabled' | transloco }}
                      </mat-slide-toggle>
                      <span class="spacer"></span>
                      <button mat-icon-button color="warn" (click)="deleteTrigger(tr)">
                        <mat-icon>delete</mat-icon>
                      </button>
                    </div>
                  }
                </mat-card>
              }
            </div>
          </div>
        </mat-tab>

        <!-- Tab 2: Admin MQTT Broker Settings -->
        @if (auth.isAdmin()) {
          <mat-tab [label]="'ha.settingsTab' | transloco">
            <div class="tab-content">
              <mat-card class="form-card">
                <div class="status-bar">
                  <mat-slide-toggle [(ngModel)]="mEnabled">
                    {{ 'ha.brokerEnabled' | transloco }}
                  </mat-slide-toggle>
                  <span class="spacer"></span>
                  @if (mqttSettings(); as ms) {
                    <span class="pill" [class.connected]="ms.connected" [class.disconnected]="!ms.connected">
                      <mat-icon style="font-size:16px;width:16px;height:16px">
                        {{ ms.connected ? 'cloud_done' : 'cloud_off' }}
                      </mat-icon>
                      {{ (ms.connected ? 'ha.statusConnected' : 'ha.statusDisconnected') | transloco }}
                    </span>
                  }
                </div>

                @if (mqttSettings()?.lastError) {
                  <div class="error-box">{{ mqttSettings()!.lastError }}</div>
                }

                <div class="form-grid">
                  <mat-form-field appearance="outline">
                    <mat-label>{{ 'ha.host' | transloco }}</mat-label>
                    <input matInput [(ngModel)]="mHost" placeholder="192.168.1.10" />
                  </mat-form-field>

                  <mat-form-field appearance="outline">
                    <mat-label>{{ 'ha.port' | transloco }}</mat-label>
                    <input matInput type="number" [(ngModel)]="mPort" />
                  </mat-form-field>

                  <mat-form-field appearance="outline">
                    <mat-label>{{ 'ha.username' | transloco }}</mat-label>
                    <input matInput [(ngModel)]="mUsername" />
                  </mat-form-field>

                  <mat-form-field appearance="outline">
                    <mat-label>{{ 'ha.password' | transloco }}</mat-label>
                    <input matInput type="password" [(ngModel)]="mPassword" />
                  </mat-form-field>

                  <mat-form-field appearance="outline">
                    <mat-label>{{ 'ha.discoveryPrefix' | transloco }}</mat-label>
                    <input matInput [(ngModel)]="mDiscoveryPrefix" />
                  </mat-form-field>

                  <mat-form-field appearance="outline">
                    <mat-label>{{ 'ha.baseTopic' | transloco }}</mat-label>
                    <input matInput [(ngModel)]="mBaseTopic" />
                  </mat-form-field>

                  <mat-form-field appearance="outline">
                    <mat-label>{{ 'ha.clientId' | transloco }}</mat-label>
                    <input matInput [(ngModel)]="mClientId" />
                  </mat-form-field>
                </div>

                <div style="margin-bottom:14px">
                  <mat-checkbox [(ngModel)]="mUseTls">{{ 'ha.useTls' | transloco }}</mat-checkbox>
                </div>

                <div class="btn-row">
                  <button mat-flat-button color="primary" (click)="saveMqttSettings()">
                    {{ 'common.save' | transloco }}
                  </button>
                  <button mat-stroked-button (click)="testMqtt()">
                    <mat-icon>wifi_tethering</mat-icon>
                    {{ 'ha.testConnection' | transloco }}
                  </button>
                  <button mat-stroked-button (click)="republishDiscovery()">
                    <mat-icon>sync</mat-icon>
                    {{ 'ha.republishDiscovery' | transloco }}
                  </button>
                </div>
              </mat-card>
            </div>
          </mat-tab>
        }
      </mat-tab-group>
    </div>
  `,
  styles: [
    `
      .tab-content { padding-top: 16px; }
      .form-card { padding: 16px; margin-bottom: 18px; h3 { margin: 0 0 12px; } }
      .form-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 10px; }
      .preset-fields { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 10px; margin-top: 4px; }
      .trigger-card { padding: 14px; display: flex; flex-direction: column; gap: 10px; }
      .trigger-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; }
      .trigger-actions { display: flex; align-items: center; }
      .sub { font-size: 0.82rem; }
      .status-bar { display: flex; align-items: center; margin-bottom: 14px; }
      .connected { background: rgba(46, 125, 50, 0.2); color: #2e7d32; }
      .disconnected { background: rgba(211, 47, 47, 0.16); color: #c62828; }
      .error-box { background: rgba(211, 47, 47, 0.12); color: #c62828; padding: 10px; border-radius: 8px; margin-bottom: 12px; font-size: 0.88rem; }
      .btn-row { display: flex; flex-wrap: wrap; gap: 10px; }
    `,
  ],
})
export class HomeAssistantComponent implements OnInit {
  readonly embedded = input(false);
  readonly auth = inject(AuthService);
  private readonly api = inject(ApiService);
  private readonly snack = inject(MatSnackBar);

  readonly children = signal<ChildDto[]>([]);
  readonly eventTypes = signal<EventTypeDto[]>([]);
  readonly triggers = signal<HomeAssistantTriggerDto[]>([]);
  readonly mqttSettings = signal<MqttSettingsDto | null>(null);
  readonly showTriggerForm = signal(false);

  // Trigger form
  tName = '';
  tChildId = '';
  tEventTypeId = '';
  tDirection: HaTriggerDirection = 'BOTH';
  tDefaultTitle = '';
  tDebounceSeconds = 5;
  tDefaultFields: EventFieldValues = {};

  // MQTT broker form
  mEnabled = false;
  mHost = '';
  mPort = 1883;
  mUseTls = false;
  mUsername = '';
  mPassword = '';
  mDiscoveryPrefix = 'homeassistant';
  mBaseTopic = 'sproutscout';
  mClientId = 'sproutscout';

  async ngOnInit() {
    const [kids, types, trigs] = await Promise.all([
      firstValueFrom(this.api.getChildren()),
      firstValueFrom(this.api.getEventTypes()),
      firstValueFrom(this.api.getHaTriggers()),
    ]);
    this.children.set(kids);
    this.eventTypes.set(types);
    this.triggers.set(trigs);
    if (kids.length === 1) this.tChildId = kids[0].id;

    if (this.auth.isAdmin()) {
      await this.loadMqttSettings();
    }
  }

  selectedTriggerEventType(): EventTypeDto | null {
    return this.eventTypes().find((t) => t.id === this.tEventTypeId) ?? null;
  }

  async loadMqttSettings() {
    const s = await firstValueFrom(this.api.getMqttSettings());
    this.mqttSettings.set(s);
    this.mEnabled = s.enabled;
    this.mHost = s.host;
    this.mPort = s.port;
    this.mUseTls = s.useTls;
    this.mUsername = s.username;
    this.mPassword = '';
    this.mDiscoveryPrefix = s.discoveryPrefix;
    this.mBaseTopic = s.baseTopic;
    this.mClientId = s.clientId;
  }

  async createTrigger() {
    await firstValueFrom(
      this.api.createHaTrigger({
        name: this.tName.trim(),
        childId: this.tChildId,
        eventTypeId: this.tEventTypeId,
        direction: this.tDirection,
        defaultTitle: this.tDefaultTitle.trim() || null,
        defaultFieldValues: this.tDefaultFields,
        debounceSeconds: this.tDebounceSeconds,
        enabled: true,
      }),
    );
    this.tName = '';
    this.tDefaultTitle = '';
    this.tDefaultFields = {};
    this.showTriggerForm.set(false);
    this.triggers.set(await firstValueFrom(this.api.getHaTriggers()));
    this.snack.open('Trigger created & published to HA', 'OK', { duration: 2500 });
  }

  async toggleTrigger(tr: HomeAssistantTriggerDto, enabled: boolean) {
    await firstValueFrom(this.api.updateHaTrigger(tr.id, { enabled }));
    this.triggers.set(await firstValueFrom(this.api.getHaTriggers()));
  }

  async deleteTrigger(tr: HomeAssistantTriggerDto) {
    if (!confirm(`Delete HA trigger "${tr.name}"?`)) return;
    await firstValueFrom(this.api.deleteHaTrigger(tr.id));
    this.triggers.set(await firstValueFrom(this.api.getHaTriggers()));
  }

  private buildMqttPayload() {
    return {
      enabled: this.mEnabled,
      host: this.mHost,
      port: Number(this.mPort),
      useTls: this.mUseTls,
      username: this.mUsername,
      ...(this.mPassword ? { password: this.mPassword } : {}),
      discoveryPrefix: this.mDiscoveryPrefix,
      baseTopic: this.mBaseTopic,
      clientId: this.mClientId,
    };
  }

  async saveMqttSettings() {
    try {
      const updated = await firstValueFrom(this.api.updateMqttSettings(this.buildMqttPayload()));
      this.mqttSettings.set(updated);
      this.mPassword = '';
      if (updated.connected) {
        this.snack.open('MQTT settings saved & connected!', 'OK', { duration: 3000 });
      } else if (updated.enabled) {
        this.snack.open(
          updated.lastError
            ? `Saved, but broker connection failed: ${updated.lastError}`
            : 'Saved, but broker is not connected',
          'OK',
          { duration: 5000 },
        );
      } else {
        this.snack.open('MQTT settings saved (Broker disabled)', 'OK', { duration: 2500 });
      }
    } catch (err: any) {
      this.snack.open(err.error?.message || 'Failed to save MQTT settings', 'OK', {
        duration: 4000,
      });
    }
  }

  async testMqtt() {
    try {
      const res = await firstValueFrom(this.api.testMqttSettings(this.buildMqttPayload()));
      this.snack.open(res.ok ? 'MQTT connection OK!' : `Error: ${res.error}`, 'OK', {
        duration: 4000,
      });
    } catch (err: any) {
      this.snack.open(err.error?.message || 'Connection test failed', 'OK', { duration: 4000 });
    }
  }

  async republishDiscovery() {
    try {
      const res = await firstValueFrom(this.api.republishHaDiscovery());
      this.snack.open(`Published ${res.published} trigger(s) to Home Assistant`, 'OK', {
        duration: 3000,
      });
    } catch (err: any) {
      this.snack.open(
        err.error?.message || 'Failed to publish discovery (Broker not connected?)',
        'OK',
        { duration: 5000 },
      );
    }
  }
}
