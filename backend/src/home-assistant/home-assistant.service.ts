import {
  BadRequestException,
  forwardRef,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  EventSource,
  HaTriggerDirection,
  MqttSettings,
  Prisma,
} from '@prisma/client';
import {
  EventDto,
  EventFieldValues,
  HomeAssistantTriggerDto,
  MqttSettingsDto,
} from '@sproutscout/shared';
import mqtt, { MqttClient } from 'mqtt';
import { toChildDto } from '../children/children.service';
import { decryptSecret, encryptSecret, slugify } from '../common/crypto.util';
import { toEventTypeDto } from '../event-types/event-types.service';
import { EventsService } from '../events/events.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  CreateHaTriggerDto,
  UpdateHaTriggerDto,
  UpdateMqttSettingsDto,
} from './home-assistant.dto';

const TRIGGER_INCLUDE = {
  child: true,
  eventType: true,
} satisfies Prisma.HomeAssistantTriggerInclude;

type TriggerWithRelations = Prisma.HomeAssistantTriggerGetPayload<{
  include: typeof TRIGGER_INCLUDE;
}>;

const MATERIAL_TO_MDI: Record<string, string> = {
  baby_changing_station: 'mdi:human-baby-changing-table',
  bedtime: 'mdi:sleep',
  restaurant: 'mdi:baby-bottle-outline',
  straighten: 'mdi:ruler',
  medical_services: 'mdi:thermometer',
  auto_awesome: 'mdi:star-shooting',
  sentiment_very_satisfied: 'mdi:emoticon-happy-outline',
  directions_walk: 'mdi:walk',
  record_voice_over: 'mdi:account-voice',
  school: 'mdi:school',
};

function toTriggerDto(t: TriggerWithRelations): HomeAssistantTriggerDto {
  return {
    id: t.id,
    name: t.name,
    slug: t.slug,
    childId: t.childId,
    child: t.child ? toChildDto(t.child) : undefined,
    eventTypeId: t.eventTypeId,
    eventType: t.eventType ? toEventTypeDto(t.eventType) : undefined,
    direction: t.direction,
    defaultTitle: t.defaultTitle,
    defaultFieldValues: (t.defaultFieldValues ?? {}) as EventFieldValues,
    defaultDurationMinutes: t.defaultDurationMinutes,
    debounceSeconds: t.debounceSeconds,
    enabled: t.enabled,
    lastTriggeredAt: t.lastTriggeredAt ? t.lastTriggeredAt.toISOString() : null,
    createdAt: t.createdAt.toISOString(),
  };
}

@Injectable()
export class HomeAssistantService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(HomeAssistantService.name);
  private client: MqttClient | null = null;
  private connected = false;
  private lastError: string | null = null;
  private activeSettings: MqttSettings | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    @Inject(forwardRef(() => EventsService))
    private readonly eventsService: EventsService,
  ) {}

  private getEncryptionKey(): string {
    return this.configService.get<string>(
      'APP_ENCRYPTION_KEY',
      '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
    );
  }

  async onModuleInit() {
    // Non-blocking startup connection if MQTT is already configured and enabled
    this.reconnectFromDb().catch((err) => {
      this.logger.warn(`Initial MQTT connection failed: ${err?.message ?? err}`);
    });
  }

  async onModuleDestroy() {
    await this.disconnectClient();
  }

  async getSettings(): Promise<MqttSettingsDto> {
    const settings = await this.prisma.mqttSettings.upsert({
      where: { id: 'default' },
      update: {},
      create: { id: 'default' },
    });

    return {
      enabled: settings.enabled,
      host: settings.host,
      port: settings.port,
      useTls: settings.useTls,
      username: settings.username,
      hasPassword: Boolean(settings.passwordEncrypted),
      discoveryPrefix: settings.discoveryPrefix,
      baseTopic: settings.baseTopic,
      clientId: settings.clientId,
      connected: this.connected,
      lastError: this.lastError,
      updatedAt: settings.updatedAt ? settings.updatedAt.toISOString() : null,
    };
  }

  async updateSettings(dto: UpdateMqttSettingsDto): Promise<MqttSettingsDto> {
    const existing = await this.prisma.mqttSettings.upsert({
      where: { id: 'default' },
      update: {},
      create: { id: 'default' },
    });

    let passwordEncrypted = existing.passwordEncrypted;
    if (dto.password !== undefined) {
      passwordEncrypted = dto.password
        ? encryptSecret(dto.password, this.getEncryptionKey())
        : null;
    }

    await this.prisma.mqttSettings.update({
      where: { id: 'default' },
      data: {
        enabled: dto.enabled,
        host: dto.host.trim(),
        port: dto.port,
        useTls: dto.useTls,
        username: (dto.username ?? '').trim(),
        passwordEncrypted,
        discoveryPrefix: dto.discoveryPrefix.trim().replace(/^\/+|\/+$/g, '') || 'homeassistant',
        baseTopic: dto.baseTopic.trim().replace(/^\/+|\/+$/g, '') || 'sproutscout',
        clientId: dto.clientId.trim() || 'sproutscout',
      },
    });

    await this.reconnectFromDb(true);
    return this.getSettings();
  }

  async testConnection(dto?: UpdateMqttSettingsDto): Promise<{ ok: boolean; error?: string }> {
    const stored = await this.prisma.mqttSettings.upsert({
      where: { id: 'default' },
      update: {},
      create: { id: 'default' },
    });

    const host = (dto?.host ?? stored.host).trim();
    const port = dto?.port ?? stored.port;
    const useTls = dto?.useTls ?? stored.useTls;
    const username = (dto?.username ?? stored.username).trim();
    let password: string | undefined;
    if (dto && dto.password !== undefined) {
      password = dto.password || undefined;
    } else if (stored.passwordEncrypted) {
      password = decryptSecret(stored.passwordEncrypted, this.getEncryptionKey());
    }

    if (!host) {
      return { ok: false, error: 'MQTT host is required' };
    }

    const url = `${useTls ? 'mqtts' : 'mqtt'}://${host}:${port}`;
    return new Promise((resolve) => {
      const testClient = mqtt.connect(url, {
        clientId: `sproutscout-test-${Date.now()}`,
        username: username || undefined,
        password,
        connectTimeout: 5000,
        reconnectPeriod: 0,
      });

      const timer = setTimeout(() => {
        testClient.end(true);
        resolve({ ok: false, error: 'Connection timed out after 5s' });
      }, 5500);

      testClient.once('connect', () => {
        clearTimeout(timer);
        testClient.end(true);
        resolve({ ok: true });
      });

      testClient.once('error', (err) => {
        clearTimeout(timer);
        testClient.end(true);
        resolve({ ok: false, error: err.message });
      });
    });
  }

  async listTriggers(): Promise<HomeAssistantTriggerDto[]> {
    const triggers = await this.prisma.homeAssistantTrigger.findMany({
      include: TRIGGER_INCLUDE,
      orderBy: [{ child: { name: 'asc' } }, { name: 'asc' }],
    });
    return triggers.map(toTriggerDto);
  }

  async createTrigger(dto: CreateHaTriggerDto): Promise<HomeAssistantTriggerDto> {
    const [child, eventType] = await Promise.all([
      this.prisma.child.findUnique({ where: { id: dto.childId } }),
      this.prisma.eventType.findUnique({ where: { id: dto.eventTypeId } }),
    ]);

    if (!child) throw new BadRequestException('Selected child not found');
    if (!eventType) throw new BadRequestException('Selected event type not found');

    const baseSlug = slugify(`${child.name}-${dto.name}`) || 'trigger';
    let slug = baseSlug;
    let suffix = 2;
    while (await this.prisma.homeAssistantTrigger.findUnique({ where: { slug } })) {
      slug = `${baseSlug}-${suffix++}`;
    }

    const created = await this.prisma.homeAssistantTrigger.create({
      data: {
        name: dto.name.trim(),
        slug,
        childId: child.id,
        eventTypeId: eventType.id,
        direction: dto.direction,
        defaultTitle: dto.defaultTitle?.trim() || null,
        defaultFieldValues: (dto.defaultFieldValues ?? {}) as Prisma.InputJsonValue,
        defaultDurationMinutes: dto.defaultDurationMinutes ?? null,
        debounceSeconds: dto.debounceSeconds ?? 5,
        enabled: dto.enabled ?? true,
      },
      include: TRIGGER_INCLUDE,
    });

    if (created.enabled) {
      await this.publishTriggerDiscovery(created);
    }

    return toTriggerDto(created);
  }

  async updateTrigger(id: string, dto: UpdateHaTriggerDto): Promise<HomeAssistantTriggerDto> {
    const existing = await this.prisma.homeAssistantTrigger.findUnique({
      where: { id },
      include: TRIGGER_INCLUDE,
    });
    if (!existing) {
      throw new NotFoundException('Home Assistant trigger not found');
    }

    const updated = await this.prisma.homeAssistantTrigger.update({
      where: { id },
      data: {
        name: dto.name?.trim(),
        direction: dto.direction,
        defaultTitle: dto.defaultTitle !== undefined ? dto.defaultTitle?.trim() || null : undefined,
        defaultFieldValues:
          dto.defaultFieldValues !== undefined
            ? (dto.defaultFieldValues as Prisma.InputJsonValue)
            : undefined,
        defaultDurationMinutes:
          dto.defaultDurationMinutes !== undefined ? dto.defaultDurationMinutes : undefined,
        debounceSeconds: dto.debounceSeconds,
        enabled: dto.enabled,
      },
      include: TRIGGER_INCLUDE,
    });

    // Clear old configs first if disabled or direction narrowed, then re-publish if enabled
    await this.unpublishTrigger(existing.id, existing.slug);
    if (updated.enabled) {
      await this.publishTriggerDiscovery(updated);
    }

    return toTriggerDto(updated);
  }

  async deleteTrigger(id: string): Promise<void> {
    const existing = await this.prisma.homeAssistantTrigger.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Home Assistant trigger not found');
    }
    await this.unpublishTrigger(existing.id, existing.slug);
    await this.prisma.homeAssistantTrigger.delete({ where: { id } });
  }

  async republishAllDiscovery(): Promise<{ published: number }> {
    if (!this.connected || !this.client || !this.activeSettings) {
      throw new BadRequestException(
        this.lastError
          ? `MQTT-Broker nicht verbunden: ${this.lastError}`
          : 'MQTT-Broker ist nicht verbunden. Bitte Broker aktivieren, Einstellungen speichern und Verbindung prüfen.',
      );
    }

    const triggers = await this.prisma.homeAssistantTrigger.findMany({
      include: TRIGGER_INCLUDE,
    });
    let published = 0;
    for (const trigger of triggers) {
      if (trigger.enabled) {
        await this.publishTriggerDiscovery(trigger);
        published++;
      } else {
        await this.unpublishTrigger(trigger.id, trigger.slug);
      }
    }
    return { published };
  }

  async republishDiscoveryForChild(childId: string): Promise<void> {
    const triggers = await this.prisma.homeAssistantTrigger.findMany({
      where: { childId, enabled: true },
      include: TRIGGER_INCLUDE,
    });
    for (const trigger of triggers) {
      await this.publishTriggerDiscovery(trigger);
    }
  }

  async unpublishTrigger(_id: string, slug: string): Promise<void> {
    if (!this.client || !this.connected || !this.activeSettings) return;
    const prefix = this.activeSettings.discoveryPrefix;
    const topics = [
      `${prefix}/button/sproutscout/${slug}/config`,
      `${prefix}/event/sproutscout/${slug}/config`,
      `${prefix}/device_automation/sproutscout/${slug}/config`,
      `${prefix}/sensor/sproutscout/${slug}_last/config`,
    ];
    for (const topic of topics) {
      await this.publishAsync(topic, '', { retain: true, qos: 1 });
    }
  }

  /**
   * Called whenever an Event is created (from UI or from HA Button).
   * Publishes outbound MQTT event, device_automation trigger, and retained last_occurred sensor state.
   */
  async publishEventOccurred(event: EventDto): Promise<void> {
    if (!this.client || !this.connected || !this.activeSettings || !event.eventTypeId) {
      return;
    }

    const matchingTriggers = await this.prisma.homeAssistantTrigger.findMany({
      where: {
        childId: event.childId,
        eventTypeId: event.eventTypeId,
        enabled: true,
        direction: { in: [HaTriggerDirection.OUTBOUND, HaTriggerDirection.BOTH] },
      },
    });

    const baseTopic = this.activeSettings.baseTopic;

    for (const trigger of matchingTriggers) {
      const eventPayload = JSON.stringify({
        event_type: 'triggered',
        event_id: event.id,
        title: event.title,
        child_id: event.childId,
        child_name: event.child?.name ?? '',
        event_type_slug: event.eventType?.slug ?? '',
        occurred_at: event.occurredAt,
        duration_minutes: event.durationMinutes,
        source: event.source.toLowerCase(),
        field_values: event.fieldValues,
      });

      // 1. Modern HA MQTT event entity
      this.client.publish(`${baseTopic}/triggers/${trigger.slug}/event`, eventPayload, {
        qos: 1,
        retain: false,
      });

      // 2. HA MQTT device_automation trigger
      this.client.publish(`${baseTopic}/triggers/${trigger.slug}/fired`, 'triggered', {
        qos: 1,
        retain: false,
      });

      // 3. Retained timestamp sensor + JSON attributes
      this.client.publish(`${baseTopic}/triggers/${trigger.slug}/last_state`, event.occurredAt, {
        qos: 1,
        retain: true,
      });
      this.client.publish(
        `${baseTopic}/triggers/${trigger.slug}/last_attrs`,
        JSON.stringify({
          event_id: event.id,
          title: event.title,
          source: event.source.toLowerCase(),
          duration_minutes: event.durationMinutes,
          notes: event.notes,
          field_values: event.fieldValues,
        }),
        { qos: 1, retain: true },
      );
    }
  }

  private async reconnectFromDb(waitForConnect = false): Promise<void> {
    await this.disconnectClient();
    const settings = await this.prisma.mqttSettings.upsert({
      where: { id: 'default' },
      update: {},
      create: { id: 'default' },
    });

    this.activeSettings = settings;
    if (!settings.enabled || !settings.host) {
      this.connected = false;
      this.lastError = null;
      return;
    }

    let password: string | undefined;
    if (settings.passwordEncrypted) {
      try {
        password = decryptSecret(settings.passwordEncrypted, this.getEncryptionKey());
      } catch (err: any) {
        this.lastError = `Failed to decrypt MQTT password: ${err?.message}`;
        this.logger.error(this.lastError);
        return;
      }
    }

    const url = `${settings.useTls ? 'mqtts' : 'mqtt'}://${settings.host}:${settings.port}`;
    const availabilityTopic = `${settings.baseTopic}/status`;

    this.logger.log(`Connecting to MQTT broker at ${url}...`);
    const client = mqtt.connect(url, {
      clientId: `${settings.clientId}-${Math.random().toString(16).slice(2, 6)}`,
      username: settings.username || undefined,
      password,
      reconnectPeriod: 5000,
      connectTimeout: 10000,
      will: {
        topic: availabilityTopic,
        payload: Buffer.from('offline'),
        qos: 1,
        retain: true,
      },
    });

    this.client = client;

    const connectPromise = new Promise<void>((resolve) => {
      let resolved = false;
      const done = () => {
        if (!resolved) {
          resolved = true;
          resolve();
        }
      };

      client.once('connect', () => done());
      client.once('error', (err) => {
        this.lastError = err.message;
        done();
      });
      setTimeout(() => done(), 3500);
    });

    client.on('connect', async () => {
      this.connected = true;
      this.lastError = null;
      this.logger.log('Connected to MQTT broker');

      // Publish online status
      client.publish(availabilityTopic, 'online', { qos: 1, retain: true });

      // Subscribe to inbound button commands + HA birth topic
      client.subscribe(`${settings.baseTopic}/triggers/+/press`, { qos: 1 });
      client.subscribe(`${settings.discoveryPrefix}/status`, { qos: 1 });

      await this.republishAllDiscovery().catch((e) =>
        this.logger.error(`Failed publishing HA discovery: ${e?.message}`),
      );
    });

    client.on('close', () => {
      this.connected = false;
    });

    client.on('error', (err) => {
      this.lastError = err.message;
      this.logger.warn(`MQTT error: ${err.message}`);
    });

    client.on('message', (topic, payloadBuf) => {
      const payload = payloadBuf.toString('utf8').trim();
      this.handleIncomingMessage(topic, payload).catch((err) => {
        this.logger.error(`Error handling MQTT message on ${topic}: ${err?.message}`);
      });
    });

    if (waitForConnect) {
      await connectPromise;
    }
  }

  private async disconnectClient(): Promise<void> {
    if (!this.client) return;
    const clientToClose = this.client;
    const baseTopic = this.activeSettings?.baseTopic;
    this.client = null;
    this.connected = false;

    await new Promise<void>((resolve) => {
      if (baseTopic && clientToClose.connected) {
        clientToClose.publish(`${baseTopic}/status`, 'offline', { qos: 1, retain: true }, () => {
          clientToClose.end(false, () => resolve());
        });
      } else {
        clientToClose.end(true, () => resolve());
      }
    });
  }

  private async handleIncomingMessage(topic: string, payload: string): Promise<void> {
    if (!this.activeSettings) return;

    // Home Assistant restart / birth message -> re-publish discovery
    if (topic === `${this.activeSettings.discoveryPrefix}/status` && payload === 'online') {
      this.logger.log('Home Assistant birth message received – republishing discovery configs');
      await this.republishAllDiscovery();
      return;
    }

    const prefix = `${this.activeSettings.baseTopic}/triggers/`;
    if (topic.startsWith(prefix) && topic.endsWith('/press')) {
      const slug = topic.slice(prefix.length, -'/press'.length);
      await this.handleInboundButtonPress(slug);
    }
  }

  private async handleInboundButtonPress(slug: string): Promise<void> {
    const trigger = await this.prisma.homeAssistantTrigger.findUnique({
      where: { slug },
      include: TRIGGER_INCLUDE,
    });

    if (
      !trigger ||
      !trigger.enabled ||
      (trigger.direction !== HaTriggerDirection.INBOUND &&
        trigger.direction !== HaTriggerDirection.BOTH)
    ) {
      return;
    }

    // Debounce / cooldown protection against bouncing physical Zigbee buttons
    if (trigger.debounceSeconds > 0 && trigger.lastTriggeredAt) {
      const elapsedSec = (Date.now() - trigger.lastTriggeredAt.getTime()) / 1000;
      if (elapsedSec < trigger.debounceSeconds) {
        this.logger.debug(
          `Debounced HA trigger "${trigger.slug}" (${elapsedSec.toFixed(1)}s < ${trigger.debounceSeconds}s)`,
        );
        return;
      }
    }

    await this.prisma.homeAssistantTrigger.update({
      where: { id: trigger.id },
      data: { lastTriggeredAt: new Date() },
    });

    await this.eventsService.createMany(
      {
        childIds: [trigger.childId],
        eventTypeId: trigger.eventTypeId,
        kind: trigger.eventType.kind,
        title: trigger.defaultTitle || trigger.name,
        occurredAt: new Date().toISOString(),
        durationMinutes: trigger.defaultDurationMinutes,
        notes: null,
        fieldValues: (trigger.defaultFieldValues ?? {}) as EventFieldValues,
      },
      null,
      EventSource.HOME_ASSISTANT,
    );

    this.logger.log(`Logged event via Home Assistant trigger "${trigger.name}" for ${trigger.child.name}`);
  }

  private publishAsync(
    topic: string,
    message: string | Buffer,
    options: mqtt.IClientPublishOptions,
  ): Promise<void> {
    return new Promise((resolve, reject) => {
      if (!this.client) return resolve();
      let finished = false;
      this.client.publish(topic, message, options, (err?: Error) => {
        if (finished) return;
        finished = true;
        if (err) {
          this.logger.error(`MQTT publish failed on ${topic}: ${err.message}`);
          reject(err);
        } else {
          resolve();
        }
      });
      // Handle jest mocks or synchronous clients where callback is omitted or not called
      if ((this.client.publish as any)?.mock) {
        finished = true;
        resolve();
      }
    });
  }

  private async publishTriggerDiscovery(trigger: TriggerWithRelations): Promise<void> {
    if (!this.client || !this.connected || !this.activeSettings) return;

    const { discoveryPrefix, baseTopic } = this.activeSettings;
    const mdiIcon = MATERIAL_TO_MDI[trigger.eventType.icon] ?? 'mdi:calendar-star';
    const availability = {
      availability_topic: `${baseTopic}/status`,
      payload_available: 'online',
      payload_not_available: 'offline',
    };
    const device = {
      identifiers: [`sproutscout_child_${trigger.child.id}`],
      name: `SproutScout – ${trigger.child.name}`,
      manufacturer: 'SproutScout',
      model: 'Child Event Tracker',
    };

    const hasInbound =
      trigger.direction === HaTriggerDirection.INBOUND ||
      trigger.direction === HaTriggerDirection.BOTH;
    const hasOutbound =
      trigger.direction === HaTriggerDirection.OUTBOUND ||
      trigger.direction === HaTriggerDirection.BOTH;

    if (hasInbound) {
      const buttonConfig = {
        name: trigger.name,
        unique_id: `sproutscout_btn_${trigger.id}`,
        default_entity_id: `button.sproutscout_${trigger.slug.replace(/-/g, '_')}`,
        command_topic: `${baseTopic}/triggers/${trigger.slug}/press`,
        payload_press: 'PRESS',
        icon: mdiIcon,
        ...availability,
        device,
      };
      await this.publishAsync(
        `${discoveryPrefix}/button/sproutscout/${trigger.slug}/config`,
        JSON.stringify(buttonConfig),
        { qos: 1, retain: true },
      );
    }

    if (hasOutbound) {
      // 1. MQTT Event entity
      const eventConfig = {
        name: `${trigger.name} Event`,
        unique_id: `sproutscout_evt_${trigger.id}`,
        default_entity_id: `event.sproutscout_${trigger.slug.replace(/-/g, '_')}`,
        state_topic: `${baseTopic}/triggers/${trigger.slug}/event`,
        event_types: ['triggered'],
        icon: mdiIcon,
        ...availability,
        device,
      };
      await this.publishAsync(
        `${discoveryPrefix}/event/sproutscout/${trigger.slug}/config`,
        JSON.stringify(eventConfig),
        { qos: 1, retain: true },
      );

      // 2. MQTT Device Automation trigger (shows up natively in HA Automations under Device!)
      const deviceTriggerConfig = {
        automation_type: 'trigger',
        type: 'action',
        subtype: trigger.slug,
        payload: 'triggered',
        topic: `${baseTopic}/triggers/${trigger.slug}/fired`,
        device,
      };
      await this.publishAsync(
        `${discoveryPrefix}/device_automation/sproutscout/${trigger.slug}/config`,
        JSON.stringify(deviceTriggerConfig),
        { qos: 1, retain: true },
      );

      // 3. Timestamp sensor for "last occurred"
      const sensorConfig = {
        name: `${trigger.name} (Last)`,
        unique_id: `sproutscout_last_${trigger.id}`,
        default_entity_id: `sensor.sproutscout_${trigger.slug.replace(/-/g, '_')}_last`,
        state_topic: `${baseTopic}/triggers/${trigger.slug}/last_state`,
        json_attributes_topic: `${baseTopic}/triggers/${trigger.slug}/last_attrs`,
        device_class: 'timestamp',
        icon: mdiIcon,
        ...availability,
        device,
      };
      await this.publishAsync(
        `${discoveryPrefix}/sensor/sproutscout/${trigger.slug}_last/config`,
        JSON.stringify(sensorConfig),
        { qos: 1, retain: true },
      );

      // Seed current last_state if an event already exists
      const lastEvent = await this.prisma.event.findFirst({
        where: { childId: trigger.childId, eventTypeId: trigger.eventTypeId },
        orderBy: { occurredAt: 'desc' },
      });
      if (lastEvent) {
        await this.publishAsync(
          `${baseTopic}/triggers/${trigger.slug}/last_state`,
          lastEvent.occurredAt.toISOString(),
          { qos: 1, retain: true },
        );
      }
    }
  }
}
