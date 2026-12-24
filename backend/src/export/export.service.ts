import { Injectable } from '@nestjs/common';
import { EventDto } from '@sproutscout/shared';
import { QueryEventsDto } from '../events/events.dto';
import { EventsService } from '../events/events.service';

function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  const str = typeof value === 'string' ? value : JSON.stringify(value);
  if (/[",\n\r;]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

@Injectable()
export class ExportService {
  constructor(private readonly eventsService: EventsService) {}

  async exportJson(query: QueryEventsDto): Promise<{ exportedAt: string; count: number; events: EventDto[] }> {
    const events = await this.eventsService.findForExport(query);
    return {
      exportedAt: new Date().toISOString(),
      count: events.length,
      events,
    };
  }

  async exportCsv(query: QueryEventsDto): Promise<string> {
    const events = await this.eventsService.findForExport(query);
    const headers = [
      'id',
      'occurredAt',
      'childName',
      'kind',
      'eventType',
      'title',
      'durationMinutes',
      'notes',
      'fieldValues',
      'source',
      'createdBy',
      'photoCount',
    ];

    const rows = events.map((e) =>
      [
        e.id,
        e.occurredAt,
        e.child?.name ?? e.childId,
        e.kind,
        e.eventType?.name ?? '',
        e.title,
        e.durationMinutes ?? '',
        e.notes ?? '',
        Object.keys(e.fieldValues || {}).length > 0 ? JSON.stringify(e.fieldValues) : '',
        e.source,
        e.createdBy?.displayName ?? (e.source === 'HOME_ASSISTANT' ? 'Home Assistant' : ''),
        e.photos.length,
      ]
        .map(escapeCsvCell)
        .join(','),
    );

    // UTF-8 BOM for clean German umlaut handling in Excel
    return '\uFEFF' + [headers.join(','), ...rows].join('\r\n');
  }
}
