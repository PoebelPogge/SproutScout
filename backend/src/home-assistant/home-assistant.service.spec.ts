import { ConfigService } from '@nestjs/config';
import { EventKind, EventSource, HaTriggerDirection } from '@prisma/client';
import { HomeAssistantService } from './home-assistant.service';

describe('HomeAssistantService (MQTT Discovery & Debounce)', () => {
  const publishMock = jest.fn();
  const mockTrigger = {
    id: 'trg_1',
    name: 'Windel (Nass)',
    slug: 'emma-windel-nass',
    childId: 'child_1',
    eventTypeId: 'et_1',
    direction: HaTriggerDirection.BOTH,
    defaultTitle: 'Windel gewechselt (Nass)',
    defaultFieldValues: { type: 'Nass' },
    defaultDurationMinutes: null,
    debounceSeconds: 10,
    enabled: true,
    lastTriggeredAt: null as Date | null,
    createdAt: new Date(),
    updatedAt: new Date(),
    child: { id: 'child_1', name: 'Emma', birthDate: new Date('2025-01-01'), color: '#2e7d32', createdAt: new Date(), updatedAt: new Date() },
    eventType: {
      id: 'et_1',
      name: 'Windel gewechselt',
      slug: 'diaper-change',
      icon: 'baby_changing_station',
      color: '#00897b',
      kind: EventKind.RECURRING,
      isSystem: true,
      isMilestoneTemplate: false,
      hasDuration: false,
      fieldDefinitions: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  };

  let prisma: any;
  let eventsService: any;
  let service: HomeAssistantService;

  beforeEach(() => {
    publishMock.mockReset();
    prisma = {
      homeAssistantTrigger: {
        findUnique: jest.fn(),
        findMany: jest.fn(),
        update: jest.fn().mockResolvedValue(mockTrigger),
      },
      event: {
        findFirst: jest.fn().mockResolvedValue(null),
      },
    };
    eventsService = {
      createMany: jest.fn().mockResolvedValue([]),
    };
    const configService = new ConfigService({
      APP_ENCRYPTION_KEY: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
    });
    service = new HomeAssistantService(prisma, configService, eventsService);

    // Inject connected mock MQTT client & active settings
    (service as any).client = { publish: publishMock, connected: true };
    (service as any).connected = true;
    (service as any).activeSettings = {
      discoveryPrefix: 'homeassistant',
      baseTopic: 'sproutscout',
    };
  });

  it('publishes button, event, device_automation, and timestamp sensor discovery configs for BOTH direction', async () => {
    await (service as any).publishTriggerDiscovery(mockTrigger);

    const topics = publishMock.mock.calls.map((c) => c[0]);
    expect(topics).toEqual([
      'homeassistant/button/sproutscout/emma-windel-nass/config',
      'homeassistant/event/sproutscout/emma-windel-nass/config',
      'homeassistant/device_automation/sproutscout/emma-windel-nass/config',
      'homeassistant/sensor/sproutscout/emma-windel-nass_last/config',
    ]);

    const buttonPayload = JSON.parse(publishMock.mock.calls[0][1]);
    expect(buttonPayload.command_topic).toBe('sproutscout/triggers/emma-windel-nass/press');
    expect(buttonPayload.device.identifiers).toEqual(['sproutscout_child_child_1']);
    expect(buttonPayload.device.name).toBe('SproutScout – Emma');
  });

  it('clears all 4 retained discovery topics when unpublishing a trigger', async () => {
    await service.unpublishTrigger('trg_1', 'emma-windel-nass');
    expect(publishMock).toHaveBeenCalledTimes(4);
    for (const call of publishMock.mock.calls) {
      expect(call[1]).toBe('');
      expect(call[2]).toMatchObject({ retain: true });
    }
  });

  it('creates an event on inbound button press and enforces debounce cooldown', async () => {
    prisma.homeAssistantTrigger.findUnique.mockResolvedValueOnce({
      ...mockTrigger,
      lastTriggeredAt: null,
    });
    await (service as any).handleInboundButtonPress('emma-windel-nass');
    expect(eventsService.createMany).toHaveBeenCalledTimes(1);
    expect(eventsService.createMany).toHaveBeenCalledWith(
      expect.objectContaining({
        childIds: ['child_1'],
        eventTypeId: 'et_1',
        title: 'Windel gewechselt (Nass)',
        fieldValues: { type: 'Nass' },
      }),
      null,
      EventSource.HOME_ASSISTANT,
    );

    // Second press 2 seconds later should be debounced (< 10s)
    prisma.homeAssistantTrigger.findUnique.mockResolvedValueOnce({
      ...mockTrigger,
      lastTriggeredAt: new Date(Date.now() - 2000),
    });
    await (service as any).handleInboundButtonPress('emma-windel-nass');
    expect(eventsService.createMany).toHaveBeenCalledTimes(1);
  });

  it('throws BadRequestException when republishing discovery while MQTT is disconnected', async () => {
    (service as any).connected = false;
    await expect(service.republishAllDiscovery()).rejects.toThrow('MQTT-Broker');
  });

  it('successfully republishes all discovery when connected', async () => {
    (service as any).connected = true;
    prisma.homeAssistantTrigger.findMany.mockResolvedValueOnce([mockTrigger]);
    const res = await service.republishAllDiscovery();
    expect(res).toEqual({ published: 1 });
    expect(publishMock).toHaveBeenCalled();
  });
});
