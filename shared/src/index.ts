export type UserRole = 'ADMIN' | 'PARENT' | 'VIEWER';

export type EventKind = 'ONE_TIME' | 'RECURRING';

export type EventSource = 'MANUAL' | 'HOME_ASSISTANT';

export type HaTriggerDirection = 'INBOUND' | 'OUTBOUND' | 'BOTH';

export type CustomFieldType = 'number' | 'text' | 'rating' | 'boolean' | 'select';

export interface EventFieldDefinition {
  key: string;
  label: string;
  type: CustomFieldType;
  unit?: string;
  required?: boolean;
  options?: string[];
}

export type EventFieldValues = Record<string, string | number | boolean | null>;

export interface UserDto {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  active: boolean;
  hasPassword: boolean;
  oidcLinked: boolean;
  createdAt: string;
}

export interface InviteDto {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  token: string;
  expiresAt: string;
  acceptedAt: string | null;
  createdAt: string;
}

export interface AuthConfigDto {
  setupRequired: boolean;
  oidcEnabled: boolean;
  oidcDisplayName: string;
}

export interface AuthResponseDto {
  accessToken: string;
  user: UserDto;
}

export interface ChildDto {
  id: string;
  name: string;
  birthDate: string;
  color: string;
  createdAt: string;
}

export interface EventTypeDto {
  id: string;
  name: string;
  slug: string;
  icon: string;
  color: string;
  kind: EventKind;
  isSystem: boolean;
  isMilestoneTemplate: boolean;
  hasDuration: boolean;
  fieldDefinitions: EventFieldDefinition[];
  eventCount?: number;
}

export interface EventPhotoDto {
  id: string;
  eventId: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  width: number | null;
  height: number | null;
  createdAt: string;
}

export interface EventDto {
  id: string;
  childId: string;
  child?: ChildDto;
  eventTypeId: string | null;
  eventType?: EventTypeDto | null;
  kind: EventKind;
  title: string;
  occurredAt: string;
  durationMinutes: number | null;
  notes: string | null;
  fieldValues: EventFieldValues;
  source: EventSource;
  createdById: string | null;
  createdBy?: { id: string; displayName: string } | null;
  photos: EventPhotoDto[];
  createdAt: string;
  updatedAt: string;
}

export interface DashboardLastOccurredItemDto {
  eventType: EventTypeDto;
  lastEvent: EventDto | null;
  todayCount: number;
}

export interface DashboardChildSummaryDto {
  child: ChildDto;
  recurringItems: DashboardLastOccurredItemDto[];
  recentOneTimeEvents: EventDto[];
}

export interface MqttSettingsDto {
  enabled: boolean;
  host: string;
  port: number;
  useTls: boolean;
  username: string;
  hasPassword: boolean;
  discoveryPrefix: string;
  baseTopic: string;
  clientId: string;
  connected: boolean;
  lastError: string | null;
  updatedAt: string | null;
}

export interface HomeAssistantTriggerDto {
  id: string;
  name: string;
  slug: string;
  childId: string;
  child?: ChildDto;
  eventTypeId: string;
  eventType?: EventTypeDto;
  direction: HaTriggerDirection;
  defaultTitle: string | null;
  defaultFieldValues: EventFieldValues;
  defaultDurationMinutes: number | null;
  debounceSeconds: number;
  enabled: boolean;
  lastTriggeredAt: string | null;
  createdAt: string;
}

export interface PaginatedEventsDto {
  items: EventDto[];
  total: number;
  page: number;
  pageSize: number;
}

export * from './version';

