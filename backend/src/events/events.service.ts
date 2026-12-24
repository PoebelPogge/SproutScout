import {
  BadRequestException,
  ConflictException,
  forwardRef,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EventKind, EventSource, Prisma } from '@prisma/client';
import {
  DashboardChildSummaryDto,
  EventDto,
  EventFieldValues,
  PaginatedEventsDto,
} from '@sproutscout/shared';
import { toChildDto } from '../children/children.service';
import { toEventTypeDto } from '../event-types/event-types.service';
import { HomeAssistantService } from '../home-assistant/home-assistant.service';
import { MediaService, toEventPhotoDto } from '../media/media.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateEventDto, QueryEventsDto, UpdateEventDto } from './events.dto';

const EVENT_INCLUDE = {
  child: true,
  eventType: true,
  createdBy: { select: { id: true, displayName: true } },
  photos: { orderBy: { createdAt: 'asc' as const } },
} satisfies Prisma.EventInclude;

type EventWithRelations = Prisma.EventGetPayload<{ include: typeof EVENT_INCLUDE }>;

export function toEventDto(e: EventWithRelations): EventDto {
  return {
    id: e.id,
    childId: e.childId,
    child: e.child ? toChildDto(e.child) : undefined,
    eventTypeId: e.eventTypeId,
    eventType: e.eventType ? toEventTypeDto(e.eventType) : null,
    kind: e.kind,
    title: e.title,
    occurredAt: e.occurredAt.toISOString(),
    durationMinutes: e.durationMinutes,
    notes: e.notes,
    fieldValues: (e.fieldValues ?? {}) as EventFieldValues,
    source: e.source,
    createdById: e.createdById,
    createdBy: e.createdBy,
    photos: (e.photos ?? []).map(toEventPhotoDto),
    createdAt: e.createdAt.toISOString(),
    updatedAt: e.updatedAt.toISOString(),
  };
}

@Injectable()
export class EventsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mediaService: MediaService,
    @Inject(forwardRef(() => HomeAssistantService))
    private readonly homeAssistantService: HomeAssistantService,
  ) {}

  async createMany(
    dto: CreateEventDto,
    createdById: string | null,
    source: EventSource = EventSource.MANUAL,
  ): Promise<EventDto[]> {
    const uniqueChildIds = Array.from(new Set(dto.childIds));
    const children = await this.prisma.child.findMany({
      where: { id: { in: uniqueChildIds } },
    });
    if (children.length !== uniqueChildIds.length) {
      throw new BadRequestException('One or more selected children do not exist');
    }

    let eventType = null;
    if (dto.eventTypeId) {
      eventType = await this.prisma.eventType.findUnique({ where: { id: dto.eventTypeId } });
      if (!eventType) {
        throw new BadRequestException('Selected event type does not exist');
      }
    }

    const kind = eventType ? eventType.kind : dto.kind;
    const occurredAt = dto.occurredAt ? new Date(dto.occurredAt) : new Date();

    const createdEvents = await this.prisma.$transaction(async (tx) => {
      const results: EventWithRelations[] = [];

      for (const childId of uniqueChildIds) {
        const milestoneUniqueKey =
          eventType && eventType.isMilestoneTemplate ? `${childId}:${eventType.id}` : null;

        if (milestoneUniqueKey) {
          const duplicate = await tx.event.findUnique({ where: { milestoneUniqueKey } });
          if (duplicate) {
            const childName = children.find((c) => c.id === childId)?.name || childId;
            throw new ConflictException(
              `Milestone "${eventType!.name}" has already been recorded for ${childName}`,
            );
          }
        }

        const created = await tx.event.create({
          data: {
            childId,
            eventTypeId: eventType?.id ?? null,
            kind,
            title: dto.title.trim(),
            occurredAt,
            durationMinutes: dto.durationMinutes ?? null,
            notes: dto.notes?.trim() || null,
            fieldValues: (dto.fieldValues ?? {}) as Prisma.InputJsonValue,
            source,
            milestoneUniqueKey,
            createdById,
          },
          include: EVENT_INCLUDE,
        });
        results.push(created);
      }

      return results;
    });

    const dtos = createdEvents.map(toEventDto);
    for (const created of dtos) {
      this.homeAssistantService.publishEventOccurred(created).catch(() => undefined);
    }
    return dtos;
  }

  async findAll(query: QueryEventsDto): Promise<PaginatedEventsDto> {
    const page = query.page ?? 1;
    const pageSize = Math.min(query.pageSize ?? 30, 500);
    const where = this.buildWhere(query);

    const [items, total] = await Promise.all([
      this.prisma.event.findMany({
        where,
        include: EVENT_INCLUDE,
        orderBy: [{ occurredAt: 'desc' }, { createdAt: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.event.count({ where }),
    ]);

    return {
      items: items.map(toEventDto),
      total,
      page,
      pageSize,
    };
  }

  async findForExport(query: QueryEventsDto): Promise<EventDto[]> {
    const where = this.buildWhere(query);
    const items = await this.prisma.event.findMany({
      where,
      include: EVENT_INCLUDE,
      orderBy: [{ occurredAt: 'desc' }, { createdAt: 'desc' }],
    });
    return items.map(toEventDto);
  }

  async findOne(id: string): Promise<EventDto> {
    const event = await this.prisma.event.findUnique({
      where: { id },
      include: EVENT_INCLUDE,
    });
    if (!event) {
      throw new NotFoundException('Event not found');
    }
    return toEventDto(event);
  }

  async update(id: string, dto: UpdateEventDto): Promise<EventDto> {
    const existing = await this.prisma.event.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Event not found');
    }

    const nextEventTypeId =
      dto.eventTypeId !== undefined ? dto.eventTypeId : existing.eventTypeId;
    let eventType = null;
    if (nextEventTypeId) {
      eventType = await this.prisma.eventType.findUnique({ where: { id: nextEventTypeId } });
      if (!eventType) {
        throw new BadRequestException('Selected event type does not exist');
      }
    }

    const nextKind = eventType ? eventType.kind : dto.kind ?? existing.kind;
    const nextMilestoneKey =
      eventType && eventType.isMilestoneTemplate ? `${existing.childId}:${eventType.id}` : null;

    if (nextMilestoneKey && nextMilestoneKey !== existing.milestoneUniqueKey) {
      const duplicate = await this.prisma.event.findUnique({
        where: { milestoneUniqueKey: nextMilestoneKey },
      });
      if (duplicate) {
        throw new ConflictException(`Milestone "${eventType!.name}" is already recorded for this child`);
      }
    }

    const updated = await this.prisma.event.update({
      where: { id },
      data: {
        eventTypeId: nextEventTypeId,
        kind: nextKind,
        title: dto.title?.trim(),
        occurredAt: dto.occurredAt ? new Date(dto.occurredAt) : undefined,
        durationMinutes: dto.durationMinutes !== undefined ? dto.durationMinutes : undefined,
        notes: dto.notes !== undefined ? dto.notes?.trim() || null : undefined,
        fieldValues:
          dto.fieldValues !== undefined
            ? (dto.fieldValues as Prisma.InputJsonValue)
            : undefined,
        milestoneUniqueKey: nextMilestoneKey,
      },
      include: EVENT_INCLUDE,
    });

    return toEventDto(updated);
  }

  async remove(id: string): Promise<void> {
    const existing = await this.prisma.event.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Event not found');
    }
    await this.mediaService.deleteFilesForEvent(id);
    await this.prisma.event.delete({ where: { id } });
  }

  async getDashboardSummary(): Promise<DashboardChildSummaryDto[]> {
    const [children, recurringTypes] = await Promise.all([
      this.prisma.child.findMany({ orderBy: { birthDate: 'asc' } }),
      this.prisma.eventType.findMany({
        where: { kind: EventKind.RECURRING },
        orderBy: { name: 'asc' },
      }),
    ]);

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const summaries: DashboardChildSummaryDto[] = [];

    for (const child of children) {
      const recurringItems = await Promise.all(
        recurringTypes.map(async (et) => {
          const [lastEvent, todayCount] = await Promise.all([
            this.prisma.event.findFirst({
              where: { childId: child.id, eventTypeId: et.id },
              include: EVENT_INCLUDE,
              orderBy: { occurredAt: 'desc' },
            }),
            this.prisma.event.count({
              where: {
                childId: child.id,
                eventTypeId: et.id,
                occurredAt: { gte: startOfToday },
              },
            }),
          ]);
          return {
            eventType: toEventTypeDto(et),
            lastEvent: lastEvent ? toEventDto(lastEvent) : null,
            todayCount,
          };
        }),
      );

      const recentOneTime = await this.prisma.event.findMany({
        where: { childId: child.id, kind: EventKind.ONE_TIME },
        include: EVENT_INCLUDE,
        orderBy: { occurredAt: 'desc' },
        take: 5,
      });

      summaries.push({
        child: toChildDto(child),
        recurringItems,
        recentOneTimeEvents: recentOneTime.map(toEventDto),
      });
    }

    return summaries;
  }

  async getCompletedMilestoneTypeIds(childId: string): Promise<string[]> {
    const rows = await this.prisma.event.findMany({
      where: {
        childId,
        milestoneUniqueKey: { not: null },
        eventTypeId: { not: null },
      },
      select: { eventTypeId: true },
    });
    return rows.map((r) => r.eventTypeId!).filter(Boolean);
  }

  private buildWhere(query: QueryEventsDto): Prisma.EventWhereInput {
    const where: Prisma.EventWhereInput = {};
    if (query.childId) where.childId = query.childId;
    if (query.eventTypeId) where.eventTypeId = query.eventTypeId;
    if (query.kind) where.kind = query.kind;

    if (query.from || query.to) {
      where.occurredAt = {
        ...(query.from ? { gte: new Date(query.from) } : {}),
        ...(query.to ? { lte: new Date(query.to) } : {}),
      };
    }

    if (query.search && query.search.trim()) {
      const q = query.search.trim();
      where.OR = [
        { title: { contains: q, mode: 'insensitive' } },
        { notes: { contains: q, mode: 'insensitive' } },
        { eventType: { name: { contains: q, mode: 'insensitive' } } },
      ];
    }

    return where;
  }
}
