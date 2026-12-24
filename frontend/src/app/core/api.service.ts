import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import {
  ChildDto,
  DashboardChildSummaryDto,
  EventDto,
  EventFieldDefinition,
  EventFieldValues,
  EventKind,
  EventPhotoDto,
  EventTypeDto,
  HaTriggerDirection,
  HomeAssistantTriggerDto,
  InviteDto,
  MqttSettingsDto,
  PaginatedEventsDto,
  UserDto,
  UserRole,
} from '@sproutscout/shared';
import { AuthService } from './auth.service';

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);

  // Children
  getChildren() {
    return this.http.get<ChildDto[]>('/api/children');
  }
  createChild(payload: { name: string; birthDate: string; color: string }) {
    return this.http.post<ChildDto>('/api/children', payload);
  }
  updateChild(id: string, payload: Partial<{ name: string; birthDate: string; color: string }>) {
    return this.http.patch<ChildDto>(`/api/children/${id}`, payload);
  }
  deleteChild(id: string) {
    return this.http.delete<void>(`/api/children/${id}`);
  }

  // Event Types
  getEventTypes(kind?: EventKind) {
    let params = new HttpParams();
    if (kind) params = params.set('kind', kind);
    return this.http.get<EventTypeDto[]>('/api/event-types', { params });
  }
  createEventType(payload: {
    name: string;
    icon: string;
    color: string;
    kind: EventKind;
    isMilestoneTemplate: boolean;
    hasDuration: boolean;
    fieldDefinitions: EventFieldDefinition[];
  }) {
    return this.http.post<EventTypeDto>('/api/event-types', payload);
  }
  updateEventType(
    id: string,
    payload: Partial<{
      name: string;
      icon: string;
      color: string;
      kind: EventKind;
      isMilestoneTemplate: boolean;
      hasDuration: boolean;
      fieldDefinitions: EventFieldDefinition[];
    }>,
  ) {
    return this.http.patch<EventTypeDto>(`/api/event-types/${id}`, payload);
  }
  deleteEventType(id: string) {
    return this.http.delete<void>(`/api/event-types/${id}`);
  }

  // Events & Dashboard
  getDashboard() {
    return this.http.get<DashboardChildSummaryDto[]>('/api/events/dashboard');
  }
  getCompletedMilestones(childId: string) {
    return this.http.get<string[]>(`/api/events/completed-milestones/${childId}`);
  }
  getEvents(filters: {
    childId?: string;
    eventTypeId?: string;
    kind?: EventKind | '';
    from?: string;
    to?: string;
    search?: string;
    page?: number;
    pageSize?: number;
  }) {
    let params = new HttpParams();
    Object.entries(filters).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') {
        params = params.set(k, String(v));
      }
    });
    return this.http.get<PaginatedEventsDto>('/api/events', { params });
  }
  createEvents(payload: {
    childIds: string[];
    eventTypeId?: string | null;
    kind: EventKind;
    title: string;
    occurredAt?: string;
    durationMinutes?: number | null;
    notes?: string | null;
    fieldValues?: EventFieldValues;
  }) {
    return this.http.post<EventDto[]>('/api/events', payload);
  }
  updateEvent(
    id: string,
    payload: Partial<{
      eventTypeId: string | null;
      kind: EventKind;
      title: string;
      occurredAt: string;
      durationMinutes: number | null;
      notes: string | null;
      fieldValues: EventFieldValues;
    }>,
  ) {
    return this.http.patch<EventDto>(`/api/events/${id}`, payload);
  }
  deleteEvent(id: string) {
    return this.http.delete<void>(`/api/events/${id}`);
  }

  // Photos
  uploadEventPhoto(eventId: string, file: File) {
    const form = new FormData();
    form.append('file', file);
    return this.http.post<EventPhotoDto>(`/api/media/events/${eventId}/photos`, form);
  }
  deletePhoto(photoId: string) {
    return this.http.delete<void>(`/api/media/photos/${photoId}`);
  }
  photoUrl(photoId: string, thumb = false): string {
    const token = encodeURIComponent(this.auth.getAccessToken() || '');
    return `/api/media/photos/${photoId}${thumb ? '/thumb' : ''}?access_token=${token}`;
  }

  // Export
  exportUrl(
    format: 'csv' | 'json',
    filters: {
      childId?: string;
      eventTypeId?: string;
      kind?: EventKind | '';
      from?: string;
      to?: string;
      search?: string;
    } = {},
  ): string {
    const q = new URLSearchParams();
    Object.entries(filters).forEach(([k, v]) => {
      if (v) q.set(k, String(v));
    });
    const token = this.auth.getAccessToken();
    if (token) q.set('access_token', token);
    return `/api/export/${format}?${q.toString()}`;
  }

  // Home Assistant & MQTT
  getMqttSettings() {
    return this.http.get<MqttSettingsDto>('/api/home-assistant/settings');
  }
  updateMqttSettings(payload: {
    enabled: boolean;
    host: string;
    port: number;
    useTls: boolean;
    username: string;
    password?: string;
    discoveryPrefix: string;
    baseTopic: string;
    clientId: string;
  }) {
    return this.http.patch<MqttSettingsDto>('/api/home-assistant/settings', payload);
  }
  testMqttSettings(payload: {
    enabled: boolean;
    host: string;
    port: number;
    useTls: boolean;
    username: string;
    password?: string;
    discoveryPrefix: string;
    baseTopic: string;
    clientId: string;
  }) {
    return this.http.post<{ ok: boolean; error?: string }>('/api/home-assistant/settings/test', payload);
  }
  republishHaDiscovery() {
    return this.http.post<{ published: number }>('/api/home-assistant/discovery/republish', {});
  }
  getHaTriggers() {
    return this.http.get<HomeAssistantTriggerDto[]>('/api/home-assistant/triggers');
  }
  createHaTrigger(payload: {
    name: string;
    childId: string;
    eventTypeId: string;
    direction: HaTriggerDirection;
    defaultTitle?: string | null;
    defaultFieldValues?: EventFieldValues;
    defaultDurationMinutes?: number | null;
    debounceSeconds: number;
    enabled: boolean;
  }) {
    return this.http.post<HomeAssistantTriggerDto>('/api/home-assistant/triggers', payload);
  }
  updateHaTrigger(
    id: string,
    payload: Partial<{
      name: string;
      direction: HaTriggerDirection;
      defaultTitle: string | null;
      defaultFieldValues: EventFieldValues;
      defaultDurationMinutes: number | null;
      debounceSeconds: number;
      enabled: boolean;
    }>,
  ) {
    return this.http.patch<HomeAssistantTriggerDto>(`/api/home-assistant/triggers/${id}`, payload);
  }
  deleteHaTrigger(id: string) {
    return this.http.delete<void>(`/api/home-assistant/triggers/${id}`);
  }

  // Users & Invites
  getUsers() {
    return this.http.get<UserDto[]>('/api/users');
  }
  createUser(payload: { email: string; displayName: string; role: UserRole; password?: string }) {
    return this.http.post<UserDto>('/api/users', payload);
  }
  updateUser(id: string, payload: Partial<{ displayName: string; role: UserRole; active: boolean; password?: string }>) {
    return this.http.patch<UserDto>(`/api/users/${id}`, payload);
  }
  deleteUser(id: string) {
    return this.http.delete<void>(`/api/users/${id}`);
  }
  getInvites() {
    return this.http.get<InviteDto[]>('/api/users/invites');
  }
  createInvite(payload: { email: string; displayName: string; role: UserRole }) {
    return this.http.post<InviteDto>('/api/users/invites', payload);
  }
  deleteInvite(id: string) {
    return this.http.delete<void>(`/api/users/invites/${id}`);
  }
}
