import { CommonModule } from '@angular/common';
import {
  AfterViewInit,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  output,
  signal,
  ViewChild,
} from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { TranslocoModule, TranslocoService } from '@jsverse/transloco';
import { ChildDto, EventDto, EventTypeDto } from '@sproutscout/shared';

type ZoomLod = 'detail' | 'compact' | 'macro';

interface PreparedEvent {
  event: EventDto;
  timeMs: number;
  endTimeMs: number;
  color: string;
  icon: string;
  timeLabel: string;
  metricBadge: string;
  childName: string;
  childColor: string;
  photoCount: number;
  hasNotes: boolean;
  isMilestone: boolean;
}

interface SvgEventNode extends PreparedEvent {
  trueY: number;
  endY: number;
  hasDurationBar: boolean;
  durationBarTop: number;
  durationBarHeight: number;
  displayY: number;
  x: number;
  width: number;
  height: number;
  connectorPath: string;
  truncatedTitle: string;
  truncatedMeta: string;
  ariaLabel: string;
  lod: ZoomLod;
}

interface TimeTick {
  key: string;
  y: number;
  label: string;
  sublabel?: string;
  isMajor: boolean;
}

interface DayBanner {
  key: string;
  y: number;
  label: string;
  isToday: boolean;
}

interface NightBand {
  key: string;
  top: number;
  height: number;
}

interface MacroColumn {
  id: string;
  name: string;
  icon: string;
  color: string;
  centerX: number;
}

interface MinimapDot {
  id: string;
  y: number;
  color: string;
  isMilestone: boolean;
}

const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;
const MIN_PX_PER_HOUR = 0.04; // ~1.6 years in view
const MAX_PX_PER_HOUR = 240; // ~2.3 hours in view

@Component({
  selector: 'app-timeline-svg',
  standalone: true,
  imports: [CommonModule, TranslocoModule, MatIconModule, MatTooltipModule],
  template: `
    <div class="svg-journal-card" [class.is-fullscreen]="isFullscreen()">
      <!-- Top Interactive HUD Bar -->
      <div class="svg-hud-top">
        <div class="hud-date-capsule">
          <mat-icon class="cal-ic">calendar_today</mat-icon>
          <span class="hud-date-text">{{ visibleRangeLabel() }}</span>
          <span class="hud-count-pill" [matTooltip]="loadedCountTooltip()">
            {{ events().length }}@if (totalCount() > events().length) {/{{ totalCount() }}}
          </span>
        </div>

        <div class="hud-controls" (wheel)="onZoomBarWheel($event)">
          <!-- Quick Time-Scale Presets -->
          <div class="scale-presets" role="group">
            @for (preset of zoomPresets; track preset.id) {
              <button
                type="button"
                class="preset-btn"
                [class.active]="activePresetId() === preset.id"
                (click)="setZoomPreset(preset.pxPerHour)"
              >
                {{ preset.labelKey | transloco }}
              </button>
            }
          </div>

          <!-- Zoom +/- & Fit All -->
          <div class="zoom-stepper">
            <button
              type="button"
              class="hud-icon-btn"
              (click)="stepZoom(0.68)"
              [disabled]="pxPerHour() <= minZoom + 0.001"
              [matTooltip]="'timeline.zoomOut' | transloco"
              [attr.aria-label]="'timeline.zoomOut' | transloco"
            >
              <mat-icon>remove</mat-icon>
            </button>
            <button
              type="button"
              class="hud-icon-btn"
              (click)="stepZoom(1.47)"
              [disabled]="pxPerHour() >= maxZoom - 0.1"
              [matTooltip]="'timeline.zoomIn' | transloco"
              [attr.aria-label]="'timeline.zoomIn' | transloco"
            >
              <mat-icon>add</mat-icon>
            </button>
            @if (events().length > 1) {
              <button
                type="button"
                class="hud-icon-btn"
                (click)="fitAll(true)"
                [matTooltip]="'timeline.fitAll' | transloco"
                [attr.aria-label]="'timeline.fitAll' | transloco"
              >
                <mat-icon>fit_screen</mat-icon>
              </button>
            }
            <button
              type="button"
              class="hud-icon-btn"
              (click)="toggleFullscreen()"
              [matTooltip]="'timeline.fullscreen' | transloco"
              [attr.aria-label]="'timeline.fullscreen' | transloco"
            >
              <mat-icon>{{ isFullscreen() ? 'close_fullscreen' : 'open_in_full' }}</mat-icon>
            </button>
          </div>
        </div>
      </div>

      <!-- Dynamic Interactive SVG Viewport -->
      <div #canvasWrap class="svg-canvas-wrap">
        <svg
          #svgEl
          class="timeline-svg"
          [class.is-grabbing]="isGrabbing()"
          [attr.viewBox]="'0 0 ' + viewportWidth() + ' ' + viewportHeight()"
          [attr.width]="viewportWidth()"
          [attr.height]="viewportHeight()"
          tabindex="0"
          (wheel)="onSvgWheel($event)"
          (pointerdown)="onPointerDown($event)"
          (pointermove)="onPointerMove($event)"
          (pointerup)="onPointerUp($event)"
          (pointercancel)="onPointerUp($event)"
          (dblclick)="onDoubleClick($event)"
          (keydown)="onKeyDown($event)"
        >
          <defs>
            <linearGradient id="spineGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="var(--app-primary)" stop-opacity="0.18" />
              <stop offset="15%" stop-color="var(--app-primary)" stop-opacity="0.65" />
              <stop offset="85%" stop-color="var(--app-primary)" stop-opacity="0.65" />
              <stop offset="100%" stop-color="var(--app-primary)" stop-opacity="0.18" />
            </linearGradient>

            <linearGradient id="milestoneFill" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stop-color="#f59e0b" stop-opacity="0.16" />
              <stop offset="100%" stop-color="#ea580c" stop-opacity="0.05" />
            </linearGradient>

            <linearGradient id="milestonePillGrad" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stop-color="#f59e0b" />
              <stop offset="100%" stop-color="#ea580c" />
            </linearGradient>

            <linearGradient id="nightBandGrad" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stop-color="#6366f1" stop-opacity="0.075" />
              <stop offset="100%" stop-color="#6366f1" stop-opacity="0.025" />
            </linearGradient>

            <clipPath id="mainStageClip">
              <rect
                x="0"
                y="0"
                [attr.width]="Math.max(0, minimapX() - 4)"
                [attr.height]="viewportHeight()"
              />
            </clipPath>
          </defs>

          <!-- Main Clipped Stage -->
          <g clip-path="url(#mainStageClip)">
            <!-- Left Time Gutter Backdrop -->
            <rect
              x="0"
              y="0"
              [attr.width]="axisX()"
              [attr.height]="viewportHeight()"
              class="gutter-bg"
            />

            <!-- Ambient Night Bands (20:00 - 06:00) -->
            @for (nb of nightBands(); track nb.key) {
              <g class="night-band-group">
                <rect
                  [attr.x]="axisX()"
                  [attr.y]="nb.top"
                  [attr.width]="Math.max(0, minimapX() - axisX() - 6)"
                  [attr.height]="nb.height"
                  fill="url(#nightBandGrad)"
                />
                @if (nb.height >= 34) {
                  <text
                    class="svg-icon night-moon"
                    [attr.x]="minimapX() - 22"
                    [attr.y]="Math.max(20, Math.min(viewportHeight() - 16, nb.top + 18))"
                    text-anchor="middle"
                    dy="0.35em"
                  >
                    dark_mode
                  </text>
                }
              </g>
            }

            <!-- Macro Mode Rhythm Lane Guides -->
            @if (lod() === 'macro' && macroColumns().length > 0) {
              @for (col of macroColumns(); track col.id) {
                <line
                  [attr.x1]="col.centerX"
                  y1="44"
                  [attr.x2]="col.centerX"
                  [attr.y2]="viewportHeight()"
                  class="macro-lane-line"
                  [attr.stroke]="col.color"
                />
              }
            }

            <!-- Adaptive Horizontal Time Ticks -->
            @for (tick of timeTicks(); track tick.key) {
              <g class="tick-row" [class.major]="tick.isMajor">
                <line
                  [attr.x1]="axisX() - (tick.isMajor ? 8 : 4)"
                  [attr.y1]="tick.y"
                  [attr.x2]="tick.isMajor ? minimapX() - 8 : axisX() + 6"
                  [attr.y2]="tick.y"
                  class="tick-grid-line"
                />
                @if (tick.label) {
                  <text
                    [attr.x]="axisX() - 12"
                    [attr.y]="tick.y"
                    text-anchor="end"
                    dy="0.34em"
                    class="tick-label"
                  >
                    {{ tick.label }}
                  </text>
                }
                @if (tick.sublabel) {
                  <text
                    [attr.x]="axisX() - 12"
                    [attr.y]="tick.y + 12"
                    text-anchor="end"
                    dy="0.34em"
                    class="tick-sublabel"
                  >
                    {{ tick.sublabel }}
                  </text>
                }
              </g>
            }

            <!-- Central Chronological Spine -->
            <line
              [attr.x1]="axisX()"
              y1="0"
              [attr.x2]="axisX()"
              [attr.y2]="viewportHeight()"
              stroke="url(#spineGrad)"
              stroke-width="2.5"
            />

            <!-- Day / Month Divider Banners -->
            @for (day of dayBanners(); track day.key) {
              <g class="day-divider-group" [attr.transform]="'translate(0,' + day.y + ')'">
                <line
                  [attr.x1]="axisX()"
                  y1="0"
                  [attr.x2]="minimapX() - 8"
                  y2="0"
                  class="day-divider-line"
                  [class.today]="day.isToday"
                />
                <rect
                  [attr.x]="axisX() + 10"
                  y="-11"
                  [attr.width]="measurePillWidth(day.label, 22)"
                  height="22"
                  rx="11"
                  class="day-pill-bg"
                  [class.today]="day.isToday"
                />
                <text
                  [attr.x]="axisX() + 21"
                  y="0"
                  dy="0.35em"
                  class="day-pill-text"
                  [class.today]="day.isToday"
                >
                  ↑ {{ day.label }}
                </text>
              </g>
            }

            <!-- Duration Bars on Spine -->
            @for (node of visibleNodes(); track node.event.id) {
              @if (node.hasDurationBar) {
                <rect
                  [attr.x]="axisX() - 4.5"
                  [attr.y]="node.durationBarTop"
                  width="9"
                  [attr.height]="node.durationBarHeight"
                  rx="4.5"
                  [attr.fill]="node.color"
                  fill-opacity="0.38"
                  [attr.stroke]="node.color"
                  stroke-opacity="0.65"
                  stroke-width="1"
                />
              }
            }

            <!-- Curved Connectors & Spine Anchors (Detail & Compact & Macro Milestones) -->
            @for (node of visibleNodes(); track node.event.id) {
              @if (node.lod !== 'macro' || node.isMilestone) {
                <path
                  [attr.d]="node.connectorPath"
                  fill="none"
                  [attr.stroke]="node.color"
                  [attr.stroke-width]="activeEventId() === node.event.id ? 2.4 : 1.6"
                  [attr.stroke-opacity]="activeEventId() === node.event.id ? 0.9 : 0.45"
                  stroke-linecap="round"
                />

                @if (node.isMilestone) {
                  <circle
                    [attr.cx]="axisX()"
                    [attr.cy]="node.trueY"
                    r="7"
                    fill="#f59e0b"
                    fill-opacity="0.24"
                  />
                  <rect
                    [attr.x]="axisX() - 4.5"
                    [attr.y]="node.trueY - 4.5"
                    width="9"
                    height="9"
                    rx="2.5"
                    [attr.transform]="'rotate(45 ' + axisX() + ' ' + node.trueY + ')'"
                    fill="#f59e0b"
                    stroke="var(--app-card-bg)"
                    stroke-width="1.5"
                  />
                } @else {
                  <circle
                    [attr.cx]="axisX()"
                    [attr.cy]="node.trueY"
                    r="5"
                    [attr.fill]="node.color"
                    stroke="var(--app-card-bg)"
                    stroke-width="2"
                  />
                }
              }
            }

            <!-- Live "NOW" Marker -->
            @if (nowY(); as ny) {
              <g class="now-marker-group" [attr.transform]="'translate(0,' + ny + ')'">
                <line
                  [attr.x1]="axisX() - 6"
                  y1="0"
                  [attr.x2]="minimapX() - 10"
                  y2="0"
                  class="now-line"
                />
                <circle [attr.cx]="axisX()" cy="0" r="9" class="now-pulse-circle" />
                <circle [attr.cx]="axisX()" cy="0" r="4.5" class="now-dot" />
                <rect
                  x="6"
                  y="-10"
                  [attr.width]="Math.max(40, axisX() - 16)"
                  height="20"
                  rx="10"
                  class="now-tag-bg"
                />
                <text
                  [attr.x]="6 + Math.max(40, axisX() - 16) / 2"
                  y="0"
                  text-anchor="middle"
                  dy="0.35em"
                  class="now-tag-text"
                >
                  {{ 'common.now' | transloco }}
                </text>
              </g>
            }

            <!-- Interactive Clickable Event Nodes -->
            @for (node of visibleNodes(); track node.event.id) {
              @if (node.lod === 'detail') {
                <!-- LOD 1: Rich Editorial SVG Card -->
                <g
                  class="svg-event-node detail-card"
                  [class.is-selected]="activeEventId() === node.event.id"
                  [class.is-milestone]="node.isMilestone"
                  [attr.transform]="
                    'translate(' + node.x + ',' + (node.displayY - node.height / 2) + ')'
                  "
                  role="button"
                  tabindex="0"
                  [attr.aria-label]="node.ariaLabel"
                  (click)="onNodeClick(node.event, $event)"
                  (keydown.enter)="onNodeClick(node.event, $event)"
                  (keydown.space)="onNodeClick(node.event, $event); $event.preventDefault()"
                >
                  <title>{{ node.ariaLabel }}</title>

                  <!-- Card Base -->
                  <rect
                    x="0"
                    y="0"
                    [attr.width]="node.width"
                    [attr.height]="node.height"
                    rx="16"
                    class="node-card-bg"
                  />
                  @if (node.isMilestone) {
                    <rect
                      x="0"
                      y="0"
                      [attr.width]="node.width"
                      [attr.height]="node.height"
                      rx="16"
                      fill="url(#milestoneFill)"
                      class="milestone-overlay"
                    />
                  }

                  <!-- Left Accent Bar -->
                  <rect
                    x="0"
                    y="12"
                    width="3.5"
                    [attr.height]="node.height - 24"
                    rx="2"
                    [attr.fill]="node.color"
                  />

                  <!-- Squircle Icon -->
                  <rect
                    x="11"
                    y="10"
                    width="40"
                    height="40"
                    rx="13"
                    [attr.fill]="node.color"
                    fill-opacity="0.16"
                  />
                  <text
                    class="svg-icon"
                    x="31"
                    y="30"
                    text-anchor="middle"
                    dy="0.36em"
                    [attr.fill]="node.color"
                    font-size="20"
                  >
                    {{ node.icon }}
                  </text>

                  <!-- Top Meta Row: Time + Child -->
                  <text x="61" y="21" dy="0.35em" class="card-time-text">
                    {{ node.timeLabel }}
                  </text>

                  @if (showChildTag() && node.childName) {
                    <circle
                      [attr.cx]="66 + node.timeLabel.length * 6.5"
                      cy="21"
                      r="3.5"
                      [attr.fill]="node.childColor"
                    />
                    <text
                      [attr.x]="74 + node.timeLabel.length * 6.5"
                      y="21"
                      dy="0.35em"
                      class="card-child-text"
                    >
                      {{ node.truncatedMeta }}
                    </text>
                  }

                  <!-- Bottom Row: Event Title -->
                  <text x="61" y="41" dy="0.35em" class="card-title-text">
                    {{ node.truncatedTitle }}
                  </text>

                  <!-- Right Side Metric / Media Indicators -->
                  @if (node.metricBadge && node.width >= 210) {
                    <g
                      [attr.transform]="
                        'translate(' +
                        (node.width - measurePillWidth(node.metricBadge, 16) - 24) +
                        ', 10)'
                      "
                    >
                      <rect
                        x="0"
                        y="0"
                        [attr.width]="measurePillWidth(node.metricBadge, 16)"
                        height="20"
                        rx="10"
                        [attr.fill]="node.color"
                        fill-opacity="0.13"
                      />
                      <text
                        [attr.x]="measurePillWidth(node.metricBadge, 16) / 2"
                        y="10"
                        text-anchor="middle"
                        dy="0.35em"
                        class="card-metric-text"
                        [attr.fill]="node.color"
                      >
                        {{ node.metricBadge }}
                      </text>
                    </g>
                  }

                  <!-- Photo / Note micro icons -->
                  @if (node.photoCount > 0) {
                    <text
                      class="svg-icon"
                      [attr.x]="node.width - (node.hasNotes ? 38 : 24)"
                      y="42"
                      text-anchor="middle"
                      dy="0.35em"
                      font-size="14"
                      fill="var(--app-primary)"
                    >
                      photo_camera
                    </text>
                  }
                  @if (node.hasNotes) {
                    <text
                      class="svg-icon"
                      [attr.x]="node.width - 24"
                      y="42"
                      text-anchor="middle"
                      dy="0.35em"
                      font-size="14"
                      fill="var(--app-muted)"
                    >
                      notes
                    </text>
                  }

                  <!-- Chevron Indicator -->
                  <text
                    class="svg-icon card-chevron"
                    [attr.x]="node.width - 11"
                    [attr.y]="node.height / 2"
                    text-anchor="middle"
                    dy="0.35em"
                    font-size="16"
                  >
                    chevron_right
                  </text>
                </g>
              } @else if (node.lod === 'compact') {
                <!-- LOD 2: Sleek Multi-Lane SVG Pill -->
                <g
                  class="svg-event-node compact-pill"
                  [class.is-selected]="activeEventId() === node.event.id"
                  [class.is-milestone]="node.isMilestone"
                  [attr.transform]="
                    'translate(' + node.x + ',' + (node.displayY - node.height / 2) + ')'
                  "
                  role="button"
                  tabindex="0"
                  [attr.aria-label]="node.ariaLabel"
                  (click)="onNodeClick(node.event, $event)"
                  (keydown.enter)="onNodeClick(node.event, $event)"
                  (keydown.space)="onNodeClick(node.event, $event); $event.preventDefault()"
                >
                  <title>{{ node.ariaLabel }}</title>

                  <rect
                    x="0"
                    y="0"
                    [attr.width]="node.width"
                    [attr.height]="node.height"
                    rx="16"
                    class="node-card-bg"
                  />
                  @if (node.isMilestone) {
                    <rect
                      x="0"
                      y="0"
                      [attr.width]="node.width"
                      [attr.height]="node.height"
                      rx="16"
                      fill="url(#milestoneFill)"
                    />
                  }

                  <circle
                    cx="16"
                    cy="16"
                    r="11"
                    [attr.fill]="node.color"
                    fill-opacity="0.18"
                  />
                  <text
                    class="svg-icon"
                    x="16"
                    y="16"
                    text-anchor="middle"
                    dy="0.36em"
                    [attr.fill]="node.color"
                    font-size="14"
                  >
                    {{ node.icon }}
                  </text>

                  <text x="33" y="16" dy="0.35em" class="compact-title-text">
                    {{ node.truncatedTitle }}
                  </text>

                  @if (showChildTag() && node.childColor) {
                    <circle
                      [attr.cx]="node.width - 11"
                      cy="16"
                      r="3.5"
                      [attr.fill]="node.childColor"
                    />
                  }
                </g>
              } @else {
                <!-- LOD 3: Macro Constellation / Milestone Flag -->
                @if (node.isMilestone) {
                  <g
                    class="svg-event-node macro-milestone"
                    [class.is-selected]="activeEventId() === node.event.id"
                    [attr.transform]="
                      'translate(' + node.x + ',' + (node.displayY - node.height / 2) + ')'
                    "
                    role="button"
                    tabindex="0"
                    [attr.aria-label]="node.ariaLabel"
                    (click)="onNodeClick(node.event, $event)"
                    (keydown.enter)="onNodeClick(node.event, $event)"
                    (keydown.space)="onNodeClick(node.event, $event); $event.preventDefault()"
                  >
                    <title>{{ node.ariaLabel }}</title>
                    <rect
                      x="0"
                      y="0"
                      [attr.width]="node.width"
                      [attr.height]="node.height"
                      rx="14"
                      fill="url(#milestonePillGrad)"
                    />
                    <text
                      class="svg-icon"
                      x="15"
                      y="14"
                      text-anchor="middle"
                      dy="0.36em"
                      fill="#ffffff"
                      font-size="14"
                    >
                      {{ node.icon }}
                    </text>
                    <text x="28" y="14" dy="0.35em" class="macro-milestone-text">
                      {{ node.truncatedTitle }}
                    </text>
                  </g>
                } @else {
                  <g
                    class="svg-event-node macro-orb"
                    [class.is-selected]="activeEventId() === node.event.id"
                    [attr.transform]="'translate(' + node.x + ',' + node.displayY + ')'"
                    role="button"
                    tabindex="0"
                    [attr.aria-label]="node.ariaLabel"
                    (click)="onNodeClick(node.event, $event)"
                    (keydown.enter)="onNodeClick(node.event, $event)"
                    (keydown.space)="onNodeClick(node.event, $event); $event.preventDefault()"
                  >
                    <title>{{ node.ariaLabel }}</title>
                    <!-- Invisible 32px touch target -->
                    <circle cx="0" cy="0" r="16" fill="transparent" />
                    <circle
                      cx="0"
                      cy="0"
                      r="11"
                      [attr.fill]="node.color"
                      fill-opacity="0.2"
                      [attr.stroke]="node.color"
                      stroke-width="1.5"
                      class="orb-ring"
                    />
                    <text
                      class="svg-icon"
                      x="0"
                      y="0"
                      text-anchor="middle"
                      dy="0.36em"
                      [attr.fill]="node.color"
                      font-size="13"
                    >
                      {{ node.icon }}
                    </text>
                  </g>
                }
              }
            }

            <!-- Macro Mode Floating Column Header Legend -->
            @if (lod() === 'macro' && macroColumns().length > 0) {
              <g class="macro-header-strip">
                <rect
                  [attr.x]="axisX() + 6"
                  y="6"
                  [attr.width]="Math.max(0, minimapX() - axisX() - 14)"
                  height="32"
                  rx="12"
                  class="macro-legend-bg"
                />
                @for (col of macroColumns(); track col.id) {
                  <g [attr.transform]="'translate(' + col.centerX + ', 22)'">
                    <title>{{ col.name }}</title>
                    <circle
                      cx="0"
                      cy="0"
                      r="11"
                      [attr.fill]="col.color"
                      fill-opacity="0.18"
                    />
                    <text
                      class="svg-icon"
                      x="0"
                      y="0"
                      text-anchor="middle"
                      dy="0.36em"
                      [attr.fill]="col.color"
                      font-size="14"
                    >
                      {{ col.icon }}
                    </text>
                  </g>
                }
              </g>
            }
          </g>

          <!-- Right-Side Interactive Time Minimap / Scrub Rail -->
          <g class="minimap-rail" [attr.transform]="'translate(' + minimapX() + ', 0)'">
            <rect
              x="0"
              y="8"
              [attr.width]="minimapW() - 4"
              [attr.height]="Math.max(20, viewportHeight() - 16)"
              [attr.rx]="(minimapW() - 4) / 2"
              class="minimap-track"
            />

            @for (dot of minimapDots(); track dot.id) {
              @if (dot.isMilestone) {
                <rect
                  [attr.x]="(minimapW() - 4) / 2 - 3"
                  [attr.y]="dot.y - 3"
                  width="6"
                  height="6"
                  rx="1.5"
                  [attr.transform]="
                    'rotate(45 ' + (minimapW() - 4) / 2 + ' ' + dot.y + ')'
                  "
                  fill="#f59e0b"
                />
              } @else {
                <circle
                  [attr.cx]="(minimapW() - 4) / 2"
                  [attr.cy]="dot.y"
                  r="2.3"
                  [attr.fill]="dot.color"
                  fill-opacity="0.75"
                />
              }
            }

            <!-- Active Viewport Lens -->
            <rect
              x="1.5"
              [attr.y]="minimapLens().top"
              [attr.width]="minimapW() - 7"
              [attr.height]="minimapLens().height"
              [attr.rx]="(minimapW() - 7) / 2"
              class="minimap-lens"
            />
          </g>
        </svg>

        <!-- Empty Time-Window Helper Overlay -->
        @if (events().length > 0 && visibleNodes().length === 0) {
          <div class="empty-window-toast">
            <span>{{ 'timeline.noVisibleInWindow' | transloco }}</span>
            <button type="button" class="jump-nearest-btn" (click)="jumpToNearestEvent()">
              <mat-icon>my_location</mat-icon>
              <span>{{ 'timeline.jumpNearest' | transloco }}</span>
            </button>
          </div>
        }

        <!-- Loading Older Indicator -->
        @if (loadingMore()) {
          <div class="loading-older-pill">
            <mat-icon class="spin-ic">autorenew</mat-icon>
            <span>{{ 'timeline.loadingOlder' | transloco }}</span>
          </div>
        }

        <!-- Floating Vertical Time Navigation Controls -->
        <div class="floating-nav-cluster">
          @if (showJumpNow()) {
            <button
              type="button"
              class="nav-pill-btn now-jump"
              (click)="jumpToLatest()"
            >
              <mat-icon>vertical_align_top</mat-icon>
              <span>{{ 'timeline.jumpNow' | transloco }}</span>
            </button>
          }

          <div class="vert-step-pair">
            <button
              type="button"
              class="nav-orb-btn"
              (click)="panVerticalByRatio(0.65)"
              [matTooltip]="'timeline.jumpNewer' | transloco"
              [attr.aria-label]="'timeline.jumpNewer' | transloco"
            >
              <mat-icon>keyboard_arrow_up</mat-icon>
            </button>
            <button
              type="button"
              class="nav-orb-btn"
              (click)="panVerticalByRatio(-0.65)"
              [matTooltip]="'timeline.jumpOlder' | transloco"
              [attr.aria-label]="'timeline.jumpOlder' | transloco"
            >
              <mat-icon>keyboard_arrow_down</mat-icon>
            </button>
          </div>
        </div>
      </div>

      <!-- Subtle Gesture Legend Footer -->
      <div class="svg-gesture-bar">
        <mat-icon>swipe_vertical</mat-icon>
        <span>{{ 'timeline.gestureHint' | transloco }}</span>
      </div>
    </div>
  `,
  styles: [
    `
      :host {
        display: block;
      }

      .svg-journal-card {
        display: flex;
        flex-direction: column;
        border-radius: 26px;
        background: var(--app-card-bg);
        border: 1px solid var(--app-border);
        box-shadow: var(--app-shadow-sm);
        overflow: hidden;
        transition: box-shadow 180ms ease;

        &.is-fullscreen {
          position: fixed;
          inset: calc(8px + env(safe-area-inset-top, 0px))
            calc(8px + env(safe-area-inset-right, 0px))
            calc(86px + env(safe-area-inset-bottom, 0px))
            calc(8px + env(safe-area-inset-left, 0px));
          z-index: 35;
          box-shadow: var(--app-shadow-dock);

          .svg-canvas-wrap {
            flex: 1;
            height: auto;
          }
        }
      }

      /* Top HUD */
      .svg-hud-top {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 10px 14px;
        border-bottom: 1px solid var(--app-border);
        background: var(--app-surface-elevated);
        backdrop-filter: blur(12px);
        -webkit-backdrop-filter: blur(12px);
      }

      .hud-date-capsule {
        display: inline-flex;
        align-items: center;
        gap: 7px;
        min-width: 0;

        .cal-ic {
          font-size: 18px;
          width: 18px;
          height: 18px;
          color: var(--app-primary);
          flex-shrink: 0;
        }
      }
      .hud-date-text {
        font-family: var(--app-font-display);
        font-size: 0.9rem;
        font-weight: 700;
        letter-spacing: -0.02em;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .hud-count-pill {
        font-size: 0.72rem;
        font-weight: 800;
        padding: 2px 8px;
        border-radius: 999px;
        background: var(--app-pill-bg);
        color: var(--app-primary);
        font-variant-numeric: tabular-nums;
      }

      .hud-controls {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
      }

      .scale-presets {
        display: inline-flex;
        padding: 3px;
        border-radius: 12px;
        background: var(--app-surface);
        border: 1px solid var(--app-border);
        gap: 2px;
      }
      .preset-btn {
        height: 28px;
        padding: 0 10px;
        border-radius: 9px;
        border: none;
        background: transparent;
        color: var(--app-muted);
        font: inherit;
        font-size: 0.76rem;
        font-weight: 800;
        cursor: pointer;
        transition: all 140ms ease;

        &:hover {
          color: var(--app-text);
        }
        &.active {
          background: var(--app-card-bg);
          color: var(--app-primary);
          box-shadow: var(--app-shadow-sm);
        }
      }

      .zoom-stepper {
        display: inline-flex;
        align-items: center;
        gap: 4px;
      }
      .hud-icon-btn {
        width: 32px;
        height: 32px;
        border-radius: 10px;
        border: 1px solid var(--app-border);
        background: var(--app-surface);
        color: var(--app-text);
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        transition: all 140ms ease;

        mat-icon {
          font-size: 18px;
          width: 18px;
          height: 18px;
        }
        &:hover:not(:disabled) {
          border-color: var(--app-primary);
          color: var(--app-primary);
        }
        &:active:not(:disabled) {
          transform: scale(0.92);
        }
        &:disabled {
          opacity: 0.38;
          cursor: not-allowed;
        }
      }

      /* Interactive SVG Stage */
      .svg-canvas-wrap {
        position: relative;
        width: 100%;
        height: clamp(440px, calc(100dvh - 290px), 740px);
        overflow: hidden;
        user-select: none;
        -webkit-user-select: none;
      }

      .timeline-svg {
        display: block;
        width: 100%;
        height: 100%;
        touch-action: none;
        cursor: grab;
        outline: none;

        &.is-grabbing {
          cursor: grabbing;
        }
      }

      .svg-icon {
        font-family: 'Material Icons Round', 'Material Icons';
        font-weight: normal;
        font-style: normal;
        font-feature-settings: 'liga';
        -webkit-font-feature-settings: 'liga';
        user-select: none;
      }

      .gutter-bg {
        fill: var(--app-surface);
        fill-opacity: 0.52;
      }

      .night-moon {
        font-size: 15px;
        fill: #6366f1;
        fill-opacity: 0.32;
        pointer-events: none;
      }

      .macro-lane-line {
        stroke-width: 1;
        stroke-opacity: 0.16;
        stroke-dasharray: 3 5;
      }
      .macro-legend-bg {
        fill: var(--app-surface-elevated);
        stroke: var(--app-border);
        stroke-width: 1;
      }

      .tick-grid-line {
        stroke: var(--app-border);
        stroke-width: 1;
      }
      .tick-row.major .tick-grid-line {
        stroke: var(--app-border-strong);
        stroke-opacity: 0.65;
      }
      .tick-label {
        font-family: var(--app-font-display);
        font-size: 11px;
        font-weight: 700;
        fill: var(--app-muted);
      }
      .tick-sublabel {
        font-size: 9.5px;
        font-weight: 600;
        fill: var(--app-muted);
        fill-opacity: 0.75;
      }

      .day-divider-line {
        stroke: var(--app-border-strong);
        stroke-width: 1.2;
        stroke-dasharray: 5 4;
        &.today {
          stroke: var(--app-primary);
          stroke-opacity: 0.55;
        }
      }
      .day-pill-bg {
        fill: var(--app-surface);
        stroke: var(--app-border-strong);
        stroke-width: 1;
        &.today {
          fill: var(--app-primary-soft);
          stroke: var(--app-primary);
          stroke-opacity: 0.5;
        }
      }
      .day-pill-text {
        font-family: var(--app-font-display);
        font-size: 10.5px;
        font-weight: 700;
        fill: var(--app-muted);
        &.today {
          fill: var(--app-primary);
        }
      }

      /* Live NOW Line */
      .now-line {
        stroke: var(--app-accent);
        stroke-width: 1.5;
        stroke-dasharray: 4 3;
        stroke-opacity: 0.78;
      }
      .now-dot {
        fill: var(--app-accent);
        stroke: var(--app-card-bg);
        stroke-width: 1.5;
      }
      .now-pulse-circle {
        fill: var(--app-accent);
        fill-opacity: 0.22;
      }
      .now-tag-bg {
        fill: var(--app-accent);
      }
      .now-tag-text {
        font-family: var(--app-font-display);
        font-size: 9.5px;
        font-weight: 800;
        fill: #ffffff;
        letter-spacing: 0.02em;
      }

      /* Interactive Event Nodes */
      .svg-event-node {
        cursor: pointer;
        outline: none;

        text,
        .milestone-overlay {
          pointer-events: none;
        }

        .node-card-bg {
          fill: var(--app-card-bg);
          stroke: var(--app-border-strong);
          stroke-width: 1.1;
          transition: stroke 140ms ease, fill 140ms ease;
        }

        &.is-milestone .node-card-bg {
          stroke: rgba(245, 158, 11, 0.55);
          stroke-width: 1.4;
        }

        &:hover .node-card-bg,
        &:focus-visible .node-card-bg {
          fill: var(--app-card-hover);
          stroke: var(--app-primary);
          stroke-width: 1.8;
        }

        &.is-selected .node-card-bg {
          stroke: var(--app-primary);
          stroke-width: 2.2;
        }

        &:hover .card-chevron {
          fill: var(--app-primary);
        }

        &.macro-orb:hover .orb-ring,
        &.macro-orb.is-selected .orb-ring {
          fill-opacity: 0.36;
          stroke-width: 2.4;
        }
      }

      .card-time-text {
        font-family: var(--app-font-display);
        font-size: 11px;
        font-weight: 700;
        fill: var(--app-muted);
      }
      .card-child-text {
        font-size: 11px;
        font-weight: 700;
        fill: var(--app-muted);
      }
      .card-title-text {
        font-size: 13.5px;
        font-weight: 800;
        fill: var(--app-text);
      }
      .card-metric-text {
        font-family: var(--app-font-display);
        font-size: 10.5px;
        font-weight: 800;
      }
      .card-chevron {
        fill: var(--app-muted);
        fill-opacity: 0.65;
        transition: fill 140ms ease;
      }

      .compact-title-text {
        font-size: 11.5px;
        font-weight: 700;
        fill: var(--app-text);
      }

      .macro-milestone-text {
        font-size: 11.5px;
        font-weight: 800;
        fill: #ffffff;
      }

      /* Right Minimap Rail */
      .minimap-rail {
        cursor: ns-resize;
      }
      .minimap-track {
        fill: var(--app-surface);
        stroke: var(--app-border);
        stroke-width: 1;
      }
      .minimap-lens {
        fill: var(--app-primary);
        fill-opacity: 0.18;
        stroke: var(--app-primary);
        stroke-width: 1.5;
      }

      /* Overlays */
      .empty-window-toast {
        position: absolute;
        left: 50%;
        top: 50%;
        transform: translate(-50%, -50%);
        padding: 14px 18px;
        border-radius: 20px;
        background: var(--app-surface-elevated);
        backdrop-filter: blur(14px);
        -webkit-backdrop-filter: blur(14px);
        border: 1px solid var(--app-border-strong);
        box-shadow: var(--app-shadow-md);
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 10px;
        text-align: center;
        font-size: 0.84rem;
        color: var(--app-muted);
        pointer-events: auto;
      }
      .jump-nearest-btn {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 7px 14px;
        border-radius: 999px;
        border: none;
        background: var(--app-primary);
        color: #fff;
        font: inherit;
        font-size: 0.8rem;
        font-weight: 800;
        cursor: pointer;

        mat-icon {
          font-size: 16px;
          width: 16px;
          height: 16px;
        }
      }

      .loading-older-pill {
        position: absolute;
        left: 50%;
        bottom: 12px;
        transform: translateX(-50%);
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 6px 13px;
        border-radius: 999px;
        background: var(--app-surface-elevated);
        backdrop-filter: blur(10px);
        border: 1px solid var(--app-border);
        font-size: 0.76rem;
        font-weight: 700;
        color: var(--app-primary);
        pointer-events: none;

        .spin-ic {
          font-size: 15px;
          width: 15px;
          height: 15px;
          animation: spin 1s linear infinite;
        }
      }

      @keyframes spin {
        from {
          transform: rotate(0deg);
        }
        to {
          transform: rotate(360deg);
        }
      }

      .floating-nav-cluster {
        position: absolute;
        right: 36px;
        bottom: 14px;
        display: flex;
        align-items: flex-end;
        gap: 8px;
        pointer-events: none;
      }
      .nav-pill-btn {
        pointer-events: auto;
        height: 36px;
        padding: 0 13px;
        border-radius: 999px;
        border: 1px solid rgba(var(--app-primary-rgb), 0.35);
        background: var(--app-surface-elevated);
        backdrop-filter: blur(14px);
        -webkit-backdrop-filter: blur(14px);
        color: var(--app-primary);
        font: inherit;
        font-size: 0.8rem;
        font-weight: 800;
        display: inline-flex;
        align-items: center;
        gap: 4px;
        cursor: pointer;
        box-shadow: var(--app-shadow-sm);
        transition: transform 140ms ease;

        mat-icon {
          font-size: 17px;
          width: 17px;
          height: 17px;
        }
        &:active {
          transform: scale(0.94);
        }
      }
      .vert-step-pair {
        pointer-events: auto;
        display: flex;
        flex-direction: column;
        border-radius: 14px;
        overflow: hidden;
        border: 1px solid var(--app-border-strong);
        background: var(--app-surface-elevated);
        backdrop-filter: blur(14px);
        -webkit-backdrop-filter: blur(14px);
        box-shadow: var(--app-shadow-sm);
      }
      .nav-orb-btn {
        width: 36px;
        height: 34px;
        border: none;
        background: transparent;
        color: var(--app-text);
        display: flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        transition: background 140ms ease, color 140ms ease;

        &:first-child {
          border-bottom: 1px solid var(--app-border);
        }
        &:hover {
          background: var(--app-primary-soft);
          color: var(--app-primary);
        }
        mat-icon {
          font-size: 20px;
          width: 20px;
          height: 20px;
        }
      }

      .svg-gesture-bar {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        padding: 7px 14px;
        border-top: 1px solid var(--app-border);
        background: var(--app-surface);
        font-size: 0.74rem;
        font-weight: 600;
        color: var(--app-muted);
        text-align: center;

        mat-icon {
          font-size: 15px;
          width: 15px;
          height: 15px;
          color: var(--app-primary);
          flex-shrink: 0;
        }
      }

      @media (max-width: 600px) {
        .svg-hud-top {
          padding: 8px 10px;
        }
        .preset-btn {
          padding: 0 7px;
          font-size: 0.72rem;
        }
        .svg-canvas-wrap {
          height: clamp(410px, calc(100dvh - 275px), 660px);
        }
        .floating-nav-cluster {
          right: 28px;
          bottom: 10px;
        }
        .svg-gesture-bar {
          font-size: 0.69rem;
          padding: 6px 10px;
        }
      }
    `,
  ],
})
export class TimelineSvgComponent implements AfterViewInit {
  private readonly transloco = inject(TranslocoService);
  private readonly destroyRef = inject(DestroyRef);

  readonly Math = Math;
  readonly minZoom = MIN_PX_PER_HOUR;
  readonly maxZoom = MAX_PX_PER_HOUR;

  @ViewChild('canvasWrap', { static: true }) canvasWrapRef!: ElementRef<HTMLDivElement>;
  @ViewChild('svgEl', { static: true }) svgElRef!: ElementRef<SVGSVGElement>;

  readonly events = input.required<EventDto[]>();
  readonly children = input<ChildDto[]>([]);
  readonly eventTypes = input<EventTypeDto[]>([]);
  readonly selectedChildId = input<string>('');
  readonly totalCount = input<number>(0);
  readonly hasMore = input<boolean>(false);
  readonly loadingMore = input<boolean>(false);
  readonly resetToken = input<number>(0);

  readonly eventSelected = output<EventDto>();
  readonly reachOldest = output<void>();

  readonly viewportWidth = signal(820);
  readonly viewportHeight = signal(540);
  readonly centerTimeMs = signal(Date.now() - 4 * HOUR_MS);
  readonly pxPerHour = signal(32);
  readonly nowMs = signal(Date.now());
  readonly activeEventId = signal<string | null>(null);
  readonly isFullscreen = signal(false);
  readonly isGrabbing = signal(false);

  readonly zoomPresets = [
    { id: 'hours', labelKey: 'timeline.zoomHours', pxPerHour: 96 },
    { id: 'day', labelKey: 'timeline.zoomDay', pxPerHour: 32 },
    { id: 'week', labelKey: 'timeline.zoomWeek', pxPerHour: 5.5 },
    { id: 'month', labelKey: 'timeline.zoomMonth', pxPerHour: 0.75 },
  ] as const;

  readonly axisX = computed(() => (this.viewportWidth() < 520 ? 56 : 76));
  readonly minimapW = computed(() => (this.viewportWidth() < 520 ? 20 : 26));
  readonly minimapX = computed(() => this.viewportWidth() - this.minimapW());

  readonly lod = computed<ZoomLod>(() => {
    const px = this.pxPerHour();
    if (px >= 14) return 'detail';
    if (px >= 2.2) return 'compact';
    return 'macro';
  });

  readonly activePresetId = computed(() => {
    const px = this.pxPerHour();
    for (const p of this.zoomPresets) {
      const ratio = px / p.pxPerHour;
      if (ratio >= 0.76 && ratio <= 1.32) return p.id;
    }
    return '';
  });

  readonly showChildTag = computed(() => this.children().length > 1 && !this.selectedChildId());

  /** Pre-parsed chronological list (newest -> oldest) */
  readonly preparedEvents = computed<PreparedEvent[]>(() => {
    const locale = this.transloco.getActiveLang() === 'en' ? 'en-US' : 'de-DE';
    const timeFmt = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' });
    const dateFmt = new Intl.DateTimeFormat(locale, { day: '2-digit', month: '2-digit' });
    const minUnit = this.transloco.translate('common.minutes');
    const kidsMap = new Map(this.children().map((c) => [c.id, c]));

    return this.events()
      .map((ev) => {
        const timeMs = new Date(ev.occurredAt).getTime();
        const durMs = ev.durationMinutes && ev.durationMinutes > 0 ? ev.durationMinutes * 60_000 : 0;
        const endTimeMs = timeMs + durMs;
        const isMilestone = ev.kind === 'ONE_TIME';
        const color = ev.eventType?.color || (isMilestone ? '#f59e0b' : '#0d9488');
        const icon = ev.eventType?.icon || (isMilestone ? 'auto_awesome' : 'event');
        const child = ev.child ?? kidsMap.get(ev.childId);

        const startDate = new Date(timeMs);
        let timeLabel = timeFmt.format(startDate);
        if (durMs > 0) {
          timeLabel = `${timeLabel}–${timeFmt.format(new Date(endTimeMs))}`;
        } else if (isMilestone) {
          timeLabel = `${dateFmt.format(startDate)} · ${timeLabel}`;
        }

        let metricBadge = '';
        if (ev.durationMinutes && ev.durationMinutes > 0) {
          metricBadge = `${ev.durationMinutes} ${minUnit}`;
        } else if (ev.fieldValues) {
          const defs = ev.eventType?.fieldDefinitions ?? [];
          for (const [k, val] of Object.entries(ev.fieldValues)) {
            if (val !== null && val !== undefined && val !== '') {
              const def = defs.find((d) => d.key === k);
              if (def?.type === 'rating') {
                metricBadge = `${val}★`;
              } else if (def?.type === 'boolean') {
                metricBadge = val ? '✓' : '';
              } else {
                const u = def?.unit ? ` ${def.unit}` : '';
                metricBadge = `${val}${u}`;
              }
              if (metricBadge) break;
            }
          }
        }

        return {
          event: ev,
          timeMs,
          endTimeMs,
          color,
          icon,
          timeLabel,
          metricBadge: this.truncate(metricBadge, 12),
          childName: child?.name ?? '',
          childColor: child?.color ?? color,
          photoCount: ev.photos?.length ?? 0,
          hasNotes: Boolean(ev.notes?.trim()),
          isMilestone,
        };
      })
      .sort((a, b) => b.timeMs - a.timeMs);
  });

  readonly timeBounds = computed(() => {
    const list = this.preparedEvents();
    const now = this.nowMs();
    if (list.length === 0) {
      return { newestMs: now, oldestMs: now - DAY_MS };
    }
    const newestMs = Math.max(now, list[0].endTimeMs, list[0].timeMs);
    const oldestMs = list[list.length - 1].timeMs;
    return { newestMs, oldestMs };
  });

  readonly visibleSpanMs = computed(() => (this.viewportHeight() / this.pxPerHour()) * HOUR_MS);

  readonly visibleWindow = computed(() => {
    const half = this.visibleSpanMs() / 2;
    const center = this.centerTimeMs();
    return {
      topMs: center + half,
      bottomMs: center - half,
    };
  });

  readonly visibleRangeLabel = computed(() => {
    const locale = this.transloco.getActiveLang() === 'en' ? 'en-US' : 'de-DE';
    const { topMs, bottomMs } = this.visibleWindow();
    const centerDate = new Date(this.centerTimeMs());
    const topDate = new Date(topMs);
    const botDate = new Date(bottomMs);
    const spanHours = (topMs - bottomMs) / HOUR_MS;

    if (spanHours <= 30) {
      return this.formatDayTitle(centerDate, locale);
    }
    if (spanHours <= 24 * 45) {
      const sameYear = topDate.getFullYear() === botDate.getFullYear();
      const fmtShort = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' });
      const fmtWithYear = new Intl.DateTimeFormat(locale, {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
      return `${fmtShort.format(botDate)} – ${
        sameYear ? fmtWithYear.format(topDate) : fmtWithYear.format(topDate)
      }`;
    }
    const fmtMonth = new Intl.DateTimeFormat(locale, { month: 'short', year: 'numeric' });
    return `${fmtMonth.format(botDate)} – ${fmtMonth.format(topDate)}`;
  });

  readonly macroColumns = computed<MacroColumn[]>(() => {
    if (this.lod() !== 'macro') return [];
    const ax = this.axisX();
    const trackLeft = ax + 18;
    const trackRight = this.minimapX() - 16;
    const availW = Math.max(80, trackRight - trackLeft);

    const seen = new Map<string, { id: string; name: string; icon: string; color: string }>();
    for (const p of this.preparedEvents()) {
      if (p.isMilestone) continue;
      const key = p.event.eventTypeId ?? '__custom__';
      if (!seen.has(key)) {
        seen.set(key, {
          id: key,
          name: p.event.eventType?.name || p.event.title,
          icon: p.icon,
          color: p.color,
        });
      }
    }
    const cols = Array.from(seen.values()).slice(0, 7);
    if (cols.length === 0) return [];
    const step = availW / cols.length;
    return cols.map((c, idx) => ({
      ...c,
      centerX: trackLeft + step * (idx + 0.5),
    }));
  });

  /** Full-dataset collision-free layout -> filtered to visible viewport for fast SVG DOM */
  readonly laidOutNodes = computed<SvgEventNode[]>(() => {
    const list = this.preparedEvents();
    if (list.length === 0) return [];

    const H = this.viewportHeight();
    const center = this.centerTimeMs();
    const px = this.pxPerHour();
    const lod = this.lod();
    const ax = this.axisX();
    const trackLeft = ax + (this.viewportWidth() < 520 ? 14 : 22);
    const trackRight = this.minimapX() - (this.viewportWidth() < 520 ? 8 : 14);
    const trackW = Math.max(110, trackRight - trackLeft);
    const showChild = this.showChildTag();

    const timeToY = (ms: number) => H / 2 + ((center - ms) / HOUR_MS) * px;

    if (lod === 'detail') {
      const cardH = 60;
      const gap = 7;
      const step = cardH + gap;
      const twoLanes = trackW >= 470;
      const lane0W = twoLanes ? Math.floor((trackW - 10) * 0.52) : trackW - 2;
      const lane1W = twoLanes ? trackW - lane0W - 10 : lane0W;
      const singleCardW = twoLanes ? Math.min(410, trackW - 4) : lane0W;

      // Assign lanes greedily when events cluster closely in time
      const laneItems: { idx: number; trueY: number; lane: number }[][] = twoLanes ? [[], []] : [[]];
      const laneLastTrueY = twoLanes ? [-Infinity, -Infinity] : [-Infinity];
      const itemLane = new Array<number>(list.length).fill(0);
      const itemPaired = new Array<boolean>(list.length).fill(false);

      for (let i = 0; i < list.length; i++) {
        const ty = timeToY(list[i].timeMs);
        let chosen = 0;
        if (twoLanes) {
          if (ty - laneLastTrueY[0] < step) {
            chosen = laneLastTrueY[1] <= laneLastTrueY[0] ? 1 : 0;
            if (chosen === 1) {
              itemPaired[i] = true;
              if (i > 0) itemPaired[i - 1] = true;
            }
          }
        }
        itemLane[i] = chosen;
        laneLastTrueY[chosen] = ty;
        laneItems[chosen].push({ idx: i, trueY: ty, lane: chosen });
      }

      const displayYs = new Array<number>(list.length);
      for (const group of laneItems) {
        const solved = this.solveNonOverlappingY(
          group.map((g) => g.trueY),
          step,
        );
        for (let k = 0; k < group.length; k++) {
          displayYs[group[k].idx] = solved[k];
        }
      }

      return list.map((p, i) => {
        const trueY = timeToY(p.timeMs);
        const endY = timeToY(p.endTimeMs);
        const displayY = displayYs[i];
        const lane = itemLane[i];
        const x = lane === 0 ? trackLeft : trackLeft + lane0W + 10;
        const width = twoLanes ? (lane === 1 ? lane1W : itemPaired[i] ? lane0W : singleCardW) : lane0W;
        const barH = Math.max(0, trueY - endY);
        const pillW =
          p.metricBadge && width >= 210 ? this.measurePillWidth(p.metricBadge, 16) + 30 : 26;
        const timeEndOffset = 66 + p.timeLabel.length * 6.6;
        const availMetaPx = width - timeEndOffset - 12 - pillW;
        const maxMetaChars = availMetaPx >= 28 ? Math.floor(availMetaPx / 6.6) : 0;
        const rightIconsW = (p.photoCount > 0 ? 18 : 0) + (p.hasNotes ? 18 : 0);
        const maxTitleChars = Math.max(10, Math.floor((width - 80 - rightIconsW) / 7.3));

        return {
          ...p,
          trueY,
          endY,
          hasDurationBar: barH >= 4,
          durationBarTop: endY,
          durationBarHeight: barH,
          displayY,
          x,
          width,
          height: cardH,
          connectorPath: this.buildCurvePath(ax + 4, trueY, x, displayY),
          truncatedTitle: this.truncate(p.event.title, maxTitleChars),
          truncatedMeta: showChild && maxMetaChars > 0 ? this.truncate(p.childName, maxMetaChars) : '',
          ariaLabel: `${p.timeLabel} · ${p.event.title}${p.childName ? ' (' + p.childName + ')' : ''}`,
          lod,
        };
      });
    }

    if (lod === 'compact') {
      const pillH = 32;
      const gap = 5;
      const step = pillH + gap;
      const laneCount = trackW >= 540 ? 3 : trackW >= 235 ? 2 : 1;
      const laneGap = 8;
      const pillW = Math.floor((trackW - laneGap * (laneCount - 1)) / laneCount);

      const laneItems: { idx: number; trueY: number }[][] = Array.from(
        { length: laneCount },
        () => [],
      );
      const laneLastY = new Array<number>(laneCount).fill(-Infinity);
      const assignedLane = new Array<number>(list.length).fill(0);

      for (let i = 0; i < list.length; i++) {
        const ty = timeToY(list[i].timeMs);
        let bestLane = 0;
        for (let l = 0; l < laneCount; l++) {
          if (ty - laneLastY[l] >= step) {
            bestLane = l;
            break;
          }
          if (laneLastY[l] < laneLastY[bestLane]) {
            bestLane = l;
          }
        }
        assignedLane[i] = bestLane;
        laneLastY[bestLane] = ty;
        laneItems[bestLane].push({ idx: i, trueY: ty });
      }

      const displayYs = new Array<number>(list.length);
      for (const group of laneItems) {
        const solved = this.solveNonOverlappingY(
          group.map((g) => g.trueY),
          step,
        );
        for (let k = 0; k < group.length; k++) {
          displayYs[group[k].idx] = solved[k];
        }
      }

      const maxChars = Math.max(7, Math.floor((pillW - 44) / 6.7));
      return list.map((p, i) => {
        const trueY = timeToY(p.timeMs);
        const endY = timeToY(p.endTimeMs);
        const barH = Math.max(0, trueY - endY);
        const lane = assignedLane[i];
        const x = trackLeft + lane * (pillW + laneGap);
        const displayY = displayYs[i];
        const compactLabel = `${p.timeLabel.slice(0, 5)} ${p.event.title}`;

        return {
          ...p,
          trueY,
          endY,
          hasDurationBar: barH >= 4,
          durationBarTop: endY,
          durationBarHeight: barH,
          displayY,
          x,
          width: pillW,
          height: pillH,
          connectorPath: this.buildCurvePath(ax + 4, trueY, x, displayY),
          truncatedTitle: this.truncate(compactLabel, maxChars),
          truncatedMeta: '',
          ariaLabel: `${p.timeLabel} · ${p.event.title}`,
          lod,
        };
      });
    }

    // LOD 3: Macro Mode (Month / Year Overview)
    const cols = this.macroColumns();
    const colMap = new Map(cols.map((c) => [c.id, c.centerX]));
    const milestoneIndices: number[] = [];
    const milestoneTrueYs: number[] = [];

    for (let i = 0; i < list.length; i++) {
      if (list[i].isMilestone) {
        milestoneIndices.push(i);
        milestoneTrueYs.push(timeToY(list[i].timeMs));
      }
    }
    const solvedMilestoneYs = this.solveNonOverlappingY(milestoneTrueYs, 33);
    const milestoneYMap = new Map<number, number>();
    milestoneIndices.forEach((origIdx, k) => milestoneYMap.set(origIdx, solvedMilestoneYs[k]));

    const milestoneW = Math.min(220, trackW - 6);
    const maxMsChars = Math.max(10, Math.floor((milestoneW - 36) / 6.8));

    return list.map((p, i) => {
      const trueY = timeToY(p.timeMs);
      if (p.isMilestone) {
        const displayY = milestoneYMap.get(i) ?? trueY;
        const x = trackLeft;
        return {
          ...p,
          trueY,
          endY: trueY,
          hasDurationBar: false,
          durationBarTop: trueY,
          durationBarHeight: 0,
          displayY,
          x,
          width: milestoneW,
          height: 28,
          connectorPath: this.buildCurvePath(ax + 5, trueY, x, displayY),
          truncatedTitle: this.truncate(p.event.title, maxMsChars),
          truncatedMeta: '',
          ariaLabel: `${p.timeLabel} · ${p.event.title}`,
          lod,
        };
      }

      const key = p.event.eventTypeId ?? '__custom__';
      const baseX = colMap.get(key) ?? trackLeft + trackW * 0.5;
      // Deterministic tiny horizontal offset based on index to keep dense orbs distinct
      const jitter = ((i % 3) - 1) * 5;
      return {
        ...p,
        trueY,
        endY: trueY,
        hasDurationBar: false,
        durationBarTop: trueY,
        durationBarHeight: 0,
        displayY: trueY,
        x: baseX + jitter,
        width: 24,
        height: 24,
        connectorPath: '',
        truncatedTitle: '',
        truncatedMeta: '',
        ariaLabel: `${p.timeLabel} · ${p.event.title}`,
        lod,
      };
    });
  });

  /** Virtualized slice of nodes intersecting the SVG viewport */
  readonly visibleNodes = computed<SvgEventNode[]>(() => {
    const H = this.viewportHeight();
    const pad = 90;
    return this.laidOutNodes().filter((n) => {
      const minY = Math.min(n.trueY, n.endY, n.displayY - n.height);
      const maxY = Math.max(n.trueY, n.displayY + n.height);
      return maxY >= -pad && minY <= H + pad;
    });
  });

  readonly timeTicks = computed<TimeTick[]>(() => {
    const H = this.viewportHeight();
    const px = this.pxPerHour();
    const { topMs, bottomMs } = this.visibleWindow();
    const locale = this.transloco.getActiveLang() === 'en' ? 'en-US' : 'de-DE';
    const timeToY = (ms: number) => H / 2 + ((this.centerTimeMs() - ms) / HOUR_MS) * px;
    const ticks: TimeTick[] = [];

    const padMs = (90 / px) * HOUR_MS;
    const startMs = bottomMs - padMs;
    const endMs = topMs + padMs;

    // Month / Quarter scale
    if (px < 0.35) {
      const monthStep = px < 0.09 ? 3 : 1;
      const d = new Date(startMs);
      d.setDate(1);
      d.setHours(0, 0, 0, 0);
      if (monthStep === 3) {
        d.setMonth(Math.floor(d.getMonth() / 3) * 3);
      }
      const fmtM = new Intl.DateTimeFormat(locale, { month: 'short' });
      let guard = 0;
      while (d.getTime() <= endMs && guard++ < 120) {
        const ms = d.getTime();
        const y = timeToY(ms);
        if (y >= -30 && y <= H + 30) {
          const isJan = d.getMonth() === 0;
          ticks.push({
            key: `m-${ms}`,
            y,
            label: fmtM.format(d),
            sublabel: isJan || ticks.length === 0 ? String(d.getFullYear()) : undefined,
            isMajor: isJan || monthStep === 1,
          });
        }
        d.setMonth(d.getMonth() + monthStep);
      }
      return ticks;
    }

    // Multi-day / Daily scale
    if (px < 3.5) {
      const dayStep = px < 0.9 ? 7 : px < 1.8 ? 2 : 1;
      const d = new Date(startMs);
      d.setHours(0, 0, 0, 0);
      if (dayStep === 7) {
        const dayOfWeek = (d.getDay() + 6) % 7; // Align to Monday
        d.setDate(d.getDate() - dayOfWeek);
      }
      const fmtD = new Intl.DateTimeFormat(locale, { day: '2-digit', month: 'short' });
      let guard = 0;
      while (d.getTime() <= endMs && guard++ < 160) {
        const ms = d.getTime();
        const y = timeToY(ms);
        if (y >= -30 && y <= H + 30) {
          ticks.push({
            key: `d-${ms}`,
            y,
            label: fmtD.format(d),
            isMajor: d.getDate() === 1 || d.getDay() === 1,
          });
        }
        d.setDate(d.getDate() + dayStep);
      }
      return ticks;
    }

    // Sub-day / Hourly / Sub-hourly scale
    let minuteStep = 360; // 6h
    let majorEvery = 720; // 12h
    if (px >= 160) {
      minuteStep = 15;
      majorEvery = 60;
    } else if (px >= 90) {
      minuteStep = 30;
      majorEvery = 60;
    } else if (px >= 38) {
      minuteStep = 60;
      majorEvery = 180;
    } else if (px >= 20) {
      minuteStep = 60;
      majorEvery = 180;
    } else if (px >= 11) {
      minuteStep = 180;
      majorEvery = 360;
    } else if (px >= 6) {
      minuteStep = 360;
      majorEvery = 720;
    } else {
      minuteStep = 720;
      majorEvery = 1440;
    }

    const d = new Date(startMs);
    d.setSeconds(0, 0);
    d.setMinutes(Math.floor(d.getMinutes() / minuteStep) * minuteStep);
    if (minuteStep >= 60) {
      const hStep = minuteStep / 60;
      d.setMinutes(0);
      d.setHours(Math.floor(d.getHours() / hStep) * hStep);
    }

    const fmtClock = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' });
    let guard = 0;
    while (d.getTime() <= endMs && guard++ < 220) {
      const ms = d.getTime();
      const y = timeToY(ms);
      if (y >= -24 && y <= H + 24) {
        const minsOfDay = d.getHours() * 60 + d.getMinutes();
        const isMajor = minsOfDay % majorEvery === 0;
        const showLabel = isMajor || px >= 44;
        ticks.push({
          key: `t-${ms}`,
          y,
          label: showLabel ? fmtClock.format(d) : '',
          isMajor,
        });
      }
      if (minuteStep >= 60) {
        d.setHours(d.getHours() + minuteStep / 60);
        if (d.getTime() <= ms) {
          d.setTime(ms + minuteStep * 60_000);
        }
      } else {
        d.setTime(ms + minuteStep * 60_000);
      }
    }

    return ticks;
  });

  readonly dayBanners = computed<DayBanner[]>(() => {
    const px = this.pxPerHour();
    if (px < 2.2) return [];
    const H = this.viewportHeight();
    const { topMs, bottomMs } = this.visibleWindow();
    const locale = this.transloco.getActiveLang() === 'en' ? 'en-US' : 'de-DE';
    const timeToY = (ms: number) => H / 2 + ((this.centerTimeMs() - ms) / HOUR_MS) * px;

    const todayStart = new Date(this.nowMs());
    todayStart.setHours(0, 0, 0, 0);
    const todayMs = todayStart.getTime();

    const d = new Date(bottomMs - DAY_MS);
    d.setHours(0, 0, 0, 0);

    const banners: DayBanner[] = [];
    let guard = 0;
    while (d.getTime() <= topMs + DAY_MS && guard++ < 60) {
      const ms = d.getTime();
      const y = timeToY(ms);
      if (y >= -24 && y <= H + 24) {
        banners.push({
          key: `day-${ms}`,
          y,
          label: this.formatDayTitle(d, locale),
          isToday: ms === todayMs,
        });
      }
      d.setDate(d.getDate() + 1);
    }
    return banners;
  });

  readonly nightBands = computed<NightBand[]>(() => {
    const px = this.pxPerHour();
    if (px < 5.5) return [];
    const H = this.viewportHeight();
    const { topMs, bottomMs } = this.visibleWindow();
    const timeToY = (ms: number) => H / 2 + ((this.centerTimeMs() - ms) / HOUR_MS) * px;

    const d = new Date(bottomMs - DAY_MS);
    d.setHours(20, 0, 0, 0);

    const bands: NightBand[] = [];
    let guard = 0;
    while (d.getTime() <= topMs + DAY_MS && guard++ < 40) {
      const startNight = d.getTime(); // 20:00
      const endNight = startNight + 10 * HOUR_MS; // 06:00 next morning
      const yTop = timeToY(endNight);
      const yBot = timeToY(startNight);
      const clampedTop = Math.max(0, yTop);
      const clampedBot = Math.min(H, yBot);
      if (clampedBot > clampedTop + 1) {
        bands.push({
          key: `nb-${startNight}`,
          top: clampedTop,
          height: clampedBot - clampedTop,
        });
      }
      d.setDate(d.getDate() + 1);
    }
    return bands;
  });

  readonly nowY = computed<number | null>(() => {
    const y =
      this.viewportHeight() / 2 +
      ((this.centerTimeMs() - this.nowMs()) / HOUR_MS) * this.pxPerHour();
    if (y < -20 || y > this.viewportHeight() + 20) return null;
    return y;
  });

  readonly showJumpNow = computed(() => {
    const { topMs } = this.visibleWindow();
    const refMs = Math.min(this.nowMs(), this.preparedEvents()[0]?.timeMs ?? this.nowMs());
    return topMs < refMs - 0.5 * HOUR_MS;
  });

  readonly minimapRange = computed(() => {
    const { newestMs, oldestMs } = this.timeBounds();
    const pad = Math.max(2 * HOUR_MS, (newestMs - oldestMs) * 0.04);
    const maxMs = newestMs + pad;
    const minMs = Math.min(oldestMs - pad, maxMs - 12 * HOUR_MS);
    return { maxMs, minMs, spanMs: Math.max(HOUR_MS, maxMs - minMs) };
  });

  readonly minimapDots = computed<MinimapDot[]>(() => {
    const list = this.preparedEvents();
    const H = this.viewportHeight();
    const railTop = 14;
    const railH = Math.max(20, H - 28);
    const { maxMs, spanMs } = this.minimapRange();

    // Downsample slightly only if huge (> 300)
    const stride = list.length > 300 ? Math.ceil(list.length / 300) : 1;
    const dots: MinimapDot[] = [];
    for (let i = 0; i < list.length; i += stride) {
      const p = list[i];
      if (stride > 1 && !p.isMilestone && i % stride !== 0) continue;
      const ratio = Math.max(0, Math.min(1, (maxMs - p.timeMs) / spanMs));
      dots.push({
        id: p.event.id,
        y: railTop + ratio * railH,
        color: p.color,
        isMilestone: p.isMilestone,
      });
    }
    return dots;
  });

  readonly minimapLens = computed(() => {
    const H = this.viewportHeight();
    const railTop = 10;
    const railH = Math.max(24, H - 20);
    const { maxMs, spanMs } = this.minimapRange();
    const { topMs, bottomMs } = this.visibleWindow();

    const rTop = Math.max(0, Math.min(1, (maxMs - topMs) / spanMs));
    const rBot = Math.max(0, Math.min(1, (maxMs - bottomMs) / spanMs));
    const top = railTop + rTop * railH;
    const height = Math.max(18, (rBot - rTop) * railH);
    return {
      top: Math.min(railTop + railH - height, top),
      height,
    };
  });

  readonly loadedCountTooltip = computed(() =>
    this.transloco.translate('timeline.loadedCount', {
      loaded: this.events().length,
      total: this.totalCount(),
    }),
  );

  // Pointer, Pinch & Kinetic Inertia State
  private readonly activePointers = new Map<number, { x: number; y: number }>();
  private isDraggingCanvas = false;
  private isScrubbingMinimap = false;
  private suppressNextClick = false;
  private dragStartX = 0;
  private dragStartY = 0;
  private lastMoveY = 0;
  private lastMoveTime = 0;
  private velocityY = 0; // px / ms
  private prevPinchDist = 0;
  private prevPinchMidY = 0;
  private inertiaRaf: number | null = null;
  private tweenRaf: number | null = null;
  private lastResetHandled = -1;

  constructor() {
    const nowTimer = setInterval(() => this.nowMs.set(Date.now()), 30_000);
    this.destroyRef.onDestroy(() => {
      clearInterval(nowTimer);
      this.stopAnimations();
    });

    // Frame camera automatically when fresh data loads or filters change
    effect(() => {
      const token = this.resetToken();
      const list = this.preparedEvents();
      if (token !== this.lastResetHandled) {
        this.lastResetHandled = token;
        if (list.length > 0) {
          this.frameInitialEvents(list);
        } else {
          this.centerTimeMs.set(Date.now() - 3 * HOUR_MS);
        }
      }
    });

    // Trigger infinite scroll when navigating down near the oldest loaded event
    effect(() => {
      if (!this.hasMore() || this.loadingMore()) return;
      const list = this.preparedEvents();
      if (list.length === 0) return;
      const oldestLoadedMs = list[list.length - 1].timeMs;
      const { bottomMs } = this.visibleWindow();
      const span = this.visibleSpanMs();
      if (bottomMs <= oldestLoadedMs + span * 0.85) {
        this.reachOldest.emit();
      }
    });
  }

  ngAfterViewInit(): void {
    const el = this.canvasWrapRef.nativeElement;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width >= 100 && rect.height >= 100) {
        this.viewportWidth.set(Math.round(rect.width));
        this.viewportHeight.set(Math.round(rect.height));
      }
    };
    updateSize();

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(() => updateSize());
      ro.observe(el);
      this.destroyRef.onDestroy(() => ro.disconnect());
    }
  }

  /** Smoothly zoom & center onto a specific event */
  focusEvent(ev: EventDto): void {
    this.activeEventId.set(ev.id);
    const targetMs = new Date(ev.occurredAt).getTime();
    const targetPx = Math.max(this.pxPerHour(), 48);
    this.animateCameraTo(targetMs, targetPx, 320);
  }

  fitAll(animate = true): void {
    const list = this.preparedEvents();
    if (list.length === 0) return;
    const newest = Math.max(list[0].endTimeMs, list[0].timeMs);
    const oldest = list[list.length - 1].timeMs;
    const spanHours = Math.max(2, (newest - oldest) / HOUR_MS);
    const usableH = Math.max(200, this.viewportHeight() * 0.76);
    const targetPx = this.clampZoom(usableH / spanHours);
    const midMs = (newest + oldest) / 2;
    if (animate) {
      this.animateCameraTo(midMs, targetPx, 320);
    } else {
      this.pxPerHour.set(targetPx);
      this.centerTimeMs.set(midMs);
    }
  }

  jumpToLatest(): void {
    const latest = this.preparedEvents()[0]?.timeMs ?? Date.now();
    const anchor = Math.max(latest, Date.now());
    const offsetMs = ((this.viewportHeight() * 0.24) / this.pxPerHour()) * HOUR_MS;
    this.animateCameraTo(anchor - offsetMs, this.pxPerHour(), 280);
  }

  jumpToNearestEvent(): void {
    const list = this.preparedEvents();
    if (list.length === 0) return;
    const center = this.centerTimeMs();
    let best = list[0];
    let bestDiff = Math.abs(best.timeMs - center);
    for (const item of list) {
      const diff = Math.abs(item.timeMs - center);
      if (diff < bestDiff) {
        best = item;
        bestDiff = diff;
      }
    }
    this.animateCameraTo(best.timeMs, this.pxPerHour(), 280);
  }

  setZoomPreset(targetPxPerHour: number): void {
    const clamped = this.clampZoom(targetPxPerHour);
    this.animateCameraTo(this.centerTimeMs(), clamped, 260);
  }

  stepZoom(factor: number): void {
    const nextPx = this.clampZoom(this.pxPerHour() * factor);
    this.animateCameraTo(this.centerTimeMs(), nextPx, 200);
  }

  panVerticalByRatio(screenFraction: number): void {
    const deltaMs = screenFraction * this.visibleSpanMs();
    const nextCenter = this.clampCenterTime(this.centerTimeMs() + deltaMs, this.pxPerHour());
    this.animateCameraTo(nextCenter, this.pxPerHour(), 220);
  }

  toggleFullscreen(): void {
    this.isFullscreen.update((v) => !v);
  }

  onZoomBarWheel(ev: WheelEvent): void {
    ev.preventDefault();
    ev.stopPropagation();
    this.stopAnimations();
    const zoomFactor = Math.exp(-ev.deltaY * 0.0022);
    const nextPx = this.clampZoom(this.pxPerHour() * zoomFactor);
    this.pxPerHour.set(nextPx);
    this.centerTimeMs.set(this.clampCenterTime(this.centerTimeMs(), nextPx));
  }

  onSvgWheel(ev: WheelEvent): void {
    ev.preventDefault();
    this.stopAnimations();

    // Normalize delta across pixel / line / page wheel modes
    const normDelta =
      ev.deltaMode === 1 ? ev.deltaY * 22 : ev.deltaMode === 2 ? ev.deltaY * 320 : ev.deltaY;

    // Ctrl / Cmd + Wheel (including trackpad pinch) or Alt + Wheel => Focal-point Zoom
    if (ev.ctrlKey || ev.metaKey || ev.altKey) {
      const rect = this.svgElRef.nativeElement.getBoundingClientRect();
      const localY = ev.clientY - rect.top;
      const anchorTime = this.yToTime(localY);
      const sensitivity = ev.ctrlKey ? 0.0065 : 0.0025;
      const factor = Math.exp(-normDelta * sensitivity);
      const nextPx = this.clampZoom(this.pxPerHour() * factor);
      const nextCenter =
        anchorTime + ((localY - this.viewportHeight() / 2) / nextPx) * HOUR_MS;
      this.pxPerHour.set(nextPx);
      this.centerTimeMs.set(this.clampCenterTime(nextCenter, nextPx));
      return;
    }

    // Standard Wheel / Trackpad Vertical Scroll => Smooth vertical navigation in time
    const nextCenter = this.clampCenterTime(
      this.centerTimeMs() - (normDelta / this.pxPerHour()) * HOUR_MS,
      this.pxPerHour(),
    );
    this.centerTimeMs.set(nextCenter);
  }

  onDoubleClick(ev: MouseEvent): void {
    if ((ev.target as Element)?.closest('.svg-event-node')) return;
    const rect = this.svgElRef.nativeElement.getBoundingClientRect();
    const localX = ev.clientX - rect.left;
    if (localX >= this.minimapX() - 6) return;

    const localY = ev.clientY - rect.top;
    const anchorTime = this.yToTime(localY);
    const nextPx = this.clampZoom(this.pxPerHour() * (ev.shiftKey ? 0.55 : 1.8));
    const nextCenter =
      anchorTime + ((localY - this.viewportHeight() / 2) / nextPx) * HOUR_MS;
    this.animateCameraTo(this.clampCenterTime(nextCenter, nextPx), nextPx, 240);
  }

  onKeyDown(ev: KeyboardEvent): void {
    if ((ev.target as Element)?.closest('.svg-event-node')) {
      if (ev.key === 'Enter' || ev.key === ' ') return;
    }
    if (ev.key === 'ArrowUp') {
      ev.preventDefault();
      this.panVerticalByRatio(0.35);
    } else if (ev.key === 'ArrowDown') {
      ev.preventDefault();
      this.panVerticalByRatio(-0.35);
    } else if (ev.key === '+' || ev.key === '=') {
      ev.preventDefault();
      this.stepZoom(1.35);
    } else if (ev.key === '-') {
      ev.preventDefault();
      this.stepZoom(0.74);
    } else if (ev.key === 'Escape' && this.isFullscreen()) {
      this.isFullscreen.set(false);
    }
  }

  onPointerDown(ev: PointerEvent): void {
    if (ev.pointerType === 'mouse' && ev.button !== 0) return;
    this.stopAnimations();

    const svg = this.svgElRef.nativeElement;
    const rect = svg.getBoundingClientRect();
    const localX = ev.clientX - rect.left;
    const localY = ev.clientY - rect.top;

    // Right-hand Minimap Scrubbing
    if (localX >= this.minimapX() - 8 && this.activePointers.size === 0) {
      this.isScrubbingMinimap = true;
      this.suppressNextClick = true;
      this.safeCapturePointer(svg, ev.pointerId);
      this.scrubMinimapAt(localY);
      return;
    }

    this.activePointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });

    if (this.activePointers.size === 1) {
      this.dragStartX = ev.clientX;
      this.dragStartY = ev.clientY;
      this.lastMoveY = ev.clientY;
      this.lastMoveTime = performance.now();
      this.velocityY = 0;
      this.isDraggingCanvas = false;
    } else if (this.activePointers.size === 2) {
      this.isDraggingCanvas = true;
      this.suppressNextClick = true;
      this.isGrabbing.set(true);
      for (const pid of this.activePointers.keys()) {
        this.safeCapturePointer(svg, pid);
      }
      const [p1, p2] = Array.from(this.activePointers.values());
      this.prevPinchDist = Math.max(20, Math.hypot(p2.x - p1.x, p2.y - p1.y));
      this.prevPinchMidY = (p1.y + p2.y) / 2;
    }
  }

  onPointerMove(ev: PointerEvent): void {
    const svg = this.svgElRef.nativeElement;
    const rect = svg.getBoundingClientRect();

    if (this.isScrubbingMinimap) {
      this.scrubMinimapAt(ev.clientY - rect.top);
      return;
    }

    if (!this.activePointers.has(ev.pointerId)) return;
    this.activePointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });

    // 2-Finger Pinch-to-Zoom + Simultaneous Vertical Pan
    if (this.activePointers.size >= 2) {
      const [p1, p2] = Array.from(this.activePointers.values());
      const dist = Math.max(20, Math.hypot(p2.x - p1.x, p2.y - p1.y));
      const midY = (p1.y + p2.y) / 2;

      const prevLocalY = this.prevPinchMidY - rect.top;
      const anchorTime = this.yToTime(prevLocalY);
      const scale = dist / Math.max(20, this.prevPinchDist);
      const nextPx = this.clampZoom(this.pxPerHour() * scale);

      const newLocalY = midY - rect.top;
      const nextCenter =
        anchorTime + ((newLocalY - this.viewportHeight() / 2) / nextPx) * HOUR_MS;

      this.pxPerHour.set(nextPx);
      this.centerTimeMs.set(this.clampCenterTime(nextCenter, nextPx));

      this.prevPinchDist = dist;
      this.prevPinchMidY = midY;
      return;
    }

    // 1-Finger / Mouse Vertical Time Pan
    const now = performance.now();
    const dy = ev.clientY - this.lastMoveY;
    const movedDist = Math.hypot(ev.clientX - this.dragStartX, ev.clientY - this.dragStartY);

    if (!this.isDraggingCanvas && movedDist > 6) {
      this.isDraggingCanvas = true;
      this.suppressNextClick = true;
      this.isGrabbing.set(true);
      this.safeCapturePointer(svg, ev.pointerId);
    }

    if (this.isDraggingCanvas) {
      const dt = Math.max(1, now - this.lastMoveTime);
      const instVel = dy / dt;
      this.velocityY = 0.72 * instVel + 0.28 * this.velocityY;

      const nextCenter = this.clampCenterTime(
        this.centerTimeMs() + (dy / this.pxPerHour()) * HOUR_MS,
        this.pxPerHour(),
      );
      this.centerTimeMs.set(nextCenter);
    }

    this.lastMoveY = ev.clientY;
    this.lastMoveTime = now;
  }

  onPointerUp(ev: PointerEvent): void {
    const svg = this.svgElRef.nativeElement;
    this.safeReleasePointer(svg, ev.pointerId);

    if (this.isScrubbingMinimap) {
      this.isScrubbingMinimap = false;
      this.clearClickSuppressionSoon();
      return;
    }

    this.activePointers.delete(ev.pointerId);

    if (this.activePointers.size === 1) {
      const remaining = Array.from(this.activePointers.values())[0];
      this.lastMoveY = remaining.y;
      this.lastMoveTime = performance.now();
      this.velocityY = 0;
      this.isDraggingCanvas = true;
      return;
    }

    if (this.activePointers.size === 0) {
      this.isGrabbing.set(false);
      if (this.isDraggingCanvas) {
        if (performance.now() - this.lastMoveTime < 80 && Math.abs(this.velocityY) > 0.08) {
          this.startInertia(this.velocityY);
        }
        this.isDraggingCanvas = false;
        this.clearClickSuppressionSoon();
      }
    }
  }

  onNodeClick(evDto: EventDto, domEvent: Event): void {
    domEvent.stopPropagation();
    if (this.suppressNextClick) return;
    this.activeEventId.set(evDto.id);
    this.eventSelected.emit(evDto);
  }

  measurePillWidth(text: string, padding: number): number {
    return Math.round(text.length * 6.4 + padding);
  }

  private frameInitialEvents(list: PreparedEvent[]): void {
    const newest = Math.max(list[0].endTimeMs, list[0].timeMs);
    const oldest = list[list.length - 1].timeMs;
    const spanHours = (newest - oldest) / HOUR_MS;

    // Sparse historical or milestone set -> auto-fit all so user sees the arc immediately
    if (list.length >= 2 && list.length <= 16 && spanHours > 40) {
      this.fitAll(false);
      return;
    }

    const defaultPx = 32;
    this.pxPerHour.set(defaultPx);
    const anchor = Math.max(newest, Date.now() - newest < 14 * HOUR_MS ? Date.now() : newest);
    const topBiasMs = ((this.viewportHeight() * 0.22) / defaultPx) * HOUR_MS;
    this.centerTimeMs.set(anchor - topBiasMs);
  }

  private scrubMinimapAt(localY: number): void {
    const H = this.viewportHeight();
    const railTop = 10;
    const railH = Math.max(24, H - 20);
    const ratio = Math.max(0, Math.min(1, (localY - railTop) / railH));
    const { maxMs, spanMs } = this.minimapRange();
    const targetMs = maxMs - ratio * spanMs;
    this.centerTimeMs.set(this.clampCenterTime(targetMs, this.pxPerHour()));
  }

  private yToTime(y: number): number {
    return (
      this.centerTimeMs() -
      ((y - this.viewportHeight() / 2) / this.pxPerHour()) * HOUR_MS
    );
  }

  private clampZoom(px: number): number {
    return Math.max(MIN_PX_PER_HOUR, Math.min(MAX_PX_PER_HOUR, px));
  }

  private clampCenterTime(centerMs: number, px: number): number {
    const { newestMs, oldestMs } = this.timeBounds();
    const spanMs = (this.viewportHeight() / px) * HOUR_MS;
    const margin = Math.max(6 * HOUR_MS, spanMs * 0.55);
    const maxCenter = Math.max(this.nowMs(), newestMs) + margin * 0.65;
    const minCenter = oldestMs - margin;
    return Math.max(minCenter, Math.min(maxCenter, centerMs));
  }

  private startInertia(initialVelPxPerMs: number): void {
    this.stopAnimations();
    let vel = Math.max(-3.5, Math.min(3.5, initialVelPxPerMs));
    let prevTs = performance.now();

    const step = (ts: number) => {
      const dt = Math.min(34, Math.max(1, ts - prevTs));
      prevTs = ts;

      const dy = vel * dt;
      const next = this.clampCenterTime(
        this.centerTimeMs() + (dy / this.pxPerHour()) * HOUR_MS,
        this.pxPerHour(),
      );
      this.centerTimeMs.set(next);

      vel *= Math.pow(0.92, dt / 16);
      if (Math.abs(vel) > 0.015) {
        this.inertiaRaf = requestAnimationFrame(step);
      } else {
        this.inertiaRaf = null;
      }
    };
    this.inertiaRaf = requestAnimationFrame(step);
  }

  private animateCameraTo(targetCenterMs: number, targetPx: number, durationMs: number): void {
    this.stopAnimations();
    const startCenter = this.centerTimeMs();
    const startLogPx = Math.log(this.pxPerHour());
    const endLogPx = Math.log(this.clampZoom(targetPx));
    const clampedTargetCenter = this.clampCenterTime(targetCenterMs, this.clampZoom(targetPx));
    const startTs = performance.now();

    const tick = (now: number) => {
      const t = Math.min(1, (now - startTs) / durationMs);
      const ease = 1 - Math.pow(1 - t, 3);
      const curPx = Math.exp(startLogPx + (endLogPx - startLogPx) * ease);
      const curCenter = startCenter + (clampedTargetCenter - startCenter) * ease;
      this.pxPerHour.set(curPx);
      this.centerTimeMs.set(curCenter);

      if (t < 1) {
        this.tweenRaf = requestAnimationFrame(tick);
      } else {
        this.tweenRaf = null;
      }
    };
    this.tweenRaf = requestAnimationFrame(tick);
  }

  private stopAnimations(): void {
    if (this.inertiaRaf !== null) {
      cancelAnimationFrame(this.inertiaRaf);
      this.inertiaRaf = null;
    }
    if (this.tweenRaf !== null) {
      cancelAnimationFrame(this.tweenRaf);
      this.tweenRaf = null;
    }
  }

  private clearClickSuppressionSoon(): void {
    setTimeout(() => {
      this.suppressNextClick = false;
    }, 45);
  }

  private safeCapturePointer(el: Element, id: number): void {
    try {
      el.setPointerCapture(id);
    } catch {
      // Ignore if pointer already released
    }
  }

  private safeReleasePointer(el: Element, id: number): void {
    try {
      if (el.hasPointerCapture(id)) {
        el.releasePointerCapture(id);
      }
    } catch {
      // Ignore
    }
  }

  /**
   * 1D Pool-Adjacent-Violators (Isotonic Regression) solver:
   * Finds minimum-displacement non-overlapping Y centers with C0 zoom continuity.
   */
  private solveNonOverlappingY(targets: number[], minStep: number): number[] {
    if (targets.length === 0) return [];
    interface Block {
      sumY: number;
      count: number;
      startY: number;
      height: number;
    }
    const blocks: Block[] = [];

    for (const ty of targets) {
      blocks.push({
        sumY: ty,
        count: 1,
        startY: ty - minStep / 2,
        height: minStep,
      });

      while (blocks.length >= 2) {
        const top = blocks[blocks.length - 1];
        const prev = blocks[blocks.length - 2];
        if (prev.startY + prev.height <= top.startY + 0.01) break;
        blocks.pop();
        prev.count += top.count;
        prev.sumY += top.sumY;
        prev.height += top.height;
        prev.startY = prev.sumY / prev.count - prev.height / 2;
      }
    }

    const result: number[] = [];
    for (const b of blocks) {
      for (let k = 0; k < b.count; k++) {
        result.push(b.startY + minStep / 2 + k * minStep);
      }
    }
    return result;
  }

  private buildCurvePath(x1: number, y1: number, x2: number, y2: number): string {
    const dx = Math.max(12, (x2 - x1) * 0.48);
    return `M ${x1} ${y1.toFixed(1)} C ${(x1 + dx).toFixed(1)} ${y1.toFixed(1)}, ${(
      x2 - dx
    ).toFixed(1)} ${y2.toFixed(1)}, ${x2} ${y2.toFixed(1)}`;
  }

  private truncate(str: string, maxChars: number): string {
    if (!str) return '';
    if (str.length <= maxChars) return str;
    return str.slice(0, Math.max(1, maxChars - 1)).trimEnd() + '…';
  }

  private formatDayTitle(d: Date, locale: string): string {
    const now = new Date(this.nowMs());
    const sameDay = (a: Date, b: Date) =>
      a.getFullYear() === b.getFullYear() &&
      a.getMonth() === b.getMonth() &&
      a.getDate() === b.getDate();

    if (sameDay(d, now)) {
      return this.transloco.translate('common.today');
    }
    const yest = new Date(now);
    yest.setDate(yest.getDate() - 1);
    if (sameDay(d, yest)) {
      return this.transloco.translate('timeline.yesterday');
    }
    return new Intl.DateTimeFormat(locale, {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: d.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
    }).format(d);
  }
}
