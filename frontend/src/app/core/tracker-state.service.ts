import { computed, Injectable, OnDestroy, signal } from '@angular/core';
import { ChildDto, EventKind, EventTypeDto } from '@sproutscout/shared';

export interface ActiveLiveTimer {
  id: string;
  childId: string;
  childName: string;
  childColor: string;
  eventTypeId: string;
  eventTypeName: string;
  icon: string;
  color: string;
  kind: EventKind;
  startedAt: string; // ISO string
}

const CHILD_STORAGE_KEY = 'sproutscout_active_child';
const TIMERS_STORAGE_KEY = 'sproutscout_live_timers';

@Injectable({ providedIn: 'root' })
export class TrackerStateService implements OnDestroy {
  readonly selectedChildId = signal<string>(localStorage.getItem(CHILD_STORAGE_KEY) ?? '');
  readonly activeTimers = signal<ActiveLiveTimer[]>(this.readStoredTimers());
  readonly now = signal<number>(Date.now());
  readonly eventsVersion = signal<number>(0);

  readonly hasRunningTimers = computed(() => this.activeTimers().length > 0);

  private intervalId: ReturnType<typeof setInterval> | null = null;

  constructor() {
    this.intervalId = setInterval(() => {
      this.now.set(Date.now());
    }, 1000);
  }

  ngOnDestroy(): void {
    if (this.intervalId) {
      clearInterval(this.intervalId);
    }
  }

  setSelectedChild(childId: string): void {
    this.selectedChildId.set(childId);
    if (childId) {
      localStorage.setItem(CHILD_STORAGE_KEY, childId);
    } else {
      localStorage.removeItem(CHILD_STORAGE_KEY);
    }
  }

  notifyEventsChanged(): void {
    this.eventsVersion.update((v) => v + 1);
  }

  isTimerRunning(childId: string, eventTypeId: string): ActiveLiveTimer | undefined {
    return this.activeTimers().find(
      (t) => t.childId === childId && t.eventTypeId === eventTypeId,
    );
  }

  startTimer(child: ChildDto, eventType: EventTypeDto): ActiveLiveTimer {
    const existing = this.isTimerRunning(child.id, eventType.id);
    if (existing) {
      return existing;
    }
    const timer: ActiveLiveTimer = {
      id: `${child.id}_${eventType.id}`,
      childId: child.id,
      childName: child.name,
      childColor: child.color,
      eventTypeId: eventType.id,
      eventTypeName: eventType.name,
      icon: eventType.icon,
      color: eventType.color,
      kind: eventType.kind,
      startedAt: new Date().toISOString(),
    };
    const next = [timer, ...this.activeTimers()];
    this.activeTimers.set(next);
    this.persistTimers(next);
    return timer;
  }

  stopTimer(timerId: string): { timer: ActiveLiveTimer; durationMinutes: number } | null {
    const found = this.activeTimers().find((t) => t.id === timerId);
    if (!found) return null;
    const elapsedMs = Math.max(0, Date.now() - new Date(found.startedAt).getTime());
    const durationMinutes = Math.max(1, Math.round(elapsedMs / 60000));
    this.discardTimer(timerId);
    return { timer: found, durationMinutes };
  }

  discardTimer(timerId: string): void {
    const next = this.activeTimers().filter((t) => t.id !== timerId);
    this.activeTimers.set(next);
    this.persistTimers(next);
  }

  formatElapsed(startedAtIso: string): string {
    const diffSec = Math.max(0, Math.floor((this.now() - new Date(startedAtIso).getTime()) / 1000));
    const hrs = Math.floor(diffSec / 3600);
    const mins = Math.floor((diffSec % 3600) / 60);
    const secs = diffSec % 60;
    const pad = (n: number) => String(n).padStart(2, '0');
    if (hrs > 0) {
      return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
    }
    return `${pad(mins)}:${pad(secs)}`;
  }

  private readStoredTimers(): ActiveLiveTimer[] {
    try {
      const raw = localStorage.getItem(TIMERS_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  private persistTimers(timers: ActiveLiveTimer[]): void {
    try {
      localStorage.setItem(TIMERS_STORAGE_KEY, JSON.stringify(timers));
    } catch {
      // ignore storage quota errors
    }
  }
}
