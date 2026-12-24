import {
  BadRequestException,
  forwardRef,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EventKind, EventType, Prisma } from '@prisma/client';
import { EventFieldDefinition, EventTypeDto } from '@sproutscout/shared';
import { slugify } from '../common/crypto.util';
import { HomeAssistantService } from '../home-assistant/home-assistant.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateEventTypeDto, UpdateEventTypeDto } from './event-types.dto';

export function toEventTypeDto(
  et: EventType & { _count?: { events: number } },
): EventTypeDto {
  return {
    id: et.id,
    name: et.name,
    slug: et.slug,
    icon: et.icon,
    color: et.color,
    kind: et.kind,
    isSystem: et.isSystem,
    isMilestoneTemplate: et.isMilestoneTemplate,
    hasDuration: et.hasDuration,
    fieldDefinitions: (Array.isArray(et.fieldDefinitions)
      ? et.fieldDefinitions
      : []) as unknown as EventFieldDefinition[],
    eventCount: et._count?.events,
  };
}

@Injectable()
export class EventTypesService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(forwardRef(() => HomeAssistantService))
    private readonly homeAssistantService: HomeAssistantService,
  ) {}

  async findAll(kind?: EventKind): Promise<EventTypeDto[]> {
    const types = await this.prisma.eventType.findMany({
      where: kind ? { kind } : undefined,
      include: { _count: { select: { events: true } } },
      orderBy: [{ kind: 'desc' }, { name: 'asc' }],
    });
    return types.map(toEventTypeDto);
  }

  async findOne(id: string): Promise<EventTypeDto> {
    const et = await this.prisma.eventType.findUnique({
      where: { id },
      include: { _count: { select: { events: true } } },
    });
    if (!et) {
      throw new NotFoundException('Event type not found');
    }
    return toEventTypeDto(et);
  }

  async create(dto: CreateEventTypeDto): Promise<EventTypeDto> {
    if (dto.isMilestoneTemplate && dto.kind !== EventKind.ONE_TIME) {
      throw new BadRequestException('Milestone templates must have kind ONE_TIME');
    }

    const baseSlug = slugify(dto.name) || 'event-type';
    let slug = baseSlug;
    let suffix = 2;
    while (await this.prisma.eventType.findUnique({ where: { slug } })) {
      slug = `${baseSlug}-${suffix++}`;
    }

    const created = await this.prisma.eventType.create({
      data: {
        name: dto.name.trim(),
        slug,
        icon: dto.icon || (dto.kind === EventKind.ONE_TIME ? 'auto_awesome' : 'event_repeat'),
        color: dto.color || (dto.kind === EventKind.ONE_TIME ? '#f9a825' : '#00897b'),
        kind: dto.kind,
        isSystem: false,
        isMilestoneTemplate: Boolean(dto.isMilestoneTemplate),
        hasDuration: Boolean(dto.hasDuration),
        fieldDefinitions: (dto.fieldDefinitions ?? []) as unknown as Prisma.InputJsonValue,
      },
      include: { _count: { select: { events: true } } },
    });

    return toEventTypeDto(created);
  }

  async update(id: string, dto: UpdateEventTypeDto): Promise<EventTypeDto> {
    const existing = await this.prisma.eventType.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Event type not found');
    }

    const nextKind = dto.kind ?? existing.kind;
    const nextMilestone = dto.isMilestoneTemplate ?? existing.isMilestoneTemplate;
    if (nextMilestone && nextKind !== EventKind.ONE_TIME) {
      throw new BadRequestException('Milestone templates must have kind ONE_TIME');
    }

    const updated = await this.prisma.eventType.update({
      where: { id },
      data: {
        name: dto.name?.trim(),
        icon: dto.icon,
        color: dto.color,
        kind: dto.kind,
        isMilestoneTemplate: dto.isMilestoneTemplate,
        hasDuration: dto.hasDuration,
        ...(dto.fieldDefinitions !== undefined
          ? { fieldDefinitions: dto.fieldDefinitions as unknown as Prisma.InputJsonValue }
          : {}),
      },
      include: { _count: { select: { events: true } } },
    });

    return toEventTypeDto(updated);
  }

  async remove(id: string): Promise<void> {
    const existing = await this.prisma.eventType.findUnique({
      where: { id },
      include: { haTriggers: true },
    });
    if (!existing) {
      throw new NotFoundException('Event type not found');
    }

    for (const trigger of existing.haTriggers) {
      await this.homeAssistantService.unpublishTrigger(trigger.id, trigger.slug).catch(() => undefined);
    }

    await this.prisma.eventType.delete({ where: { id } });
  }
}
