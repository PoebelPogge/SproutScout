import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { EventSource, UserRole } from '@prisma/client';
import { AuthUserPayload, CurrentUser, Roles } from '../common/decorators';
import { CreateEventDto, QueryEventsDto, UpdateEventDto } from './events.dto';
import { EventsService } from './events.service';

@ApiTags('Events')
@ApiBearerAuth()
@Controller('events')
export class EventsController {
  constructor(private readonly eventsService: EventsService) {}

  @Get('dashboard')
  getDashboard() {
    return this.eventsService.getDashboardSummary();
  }

  @Get('completed-milestones/:childId')
  getCompletedMilestones(@Param('childId') childId: string) {
    return this.eventsService.getCompletedMilestoneTypeIds(childId);
  }

  @Get()
  findAll(@Query() query: QueryEventsDto) {
    return this.eventsService.findAll(query);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.eventsService.findOne(id);
  }

  @Roles(UserRole.ADMIN, UserRole.PARENT)
  @Post()
  create(@Body() dto: CreateEventDto, @CurrentUser() user: AuthUserPayload) {
    return this.eventsService.createMany(dto, user.sub, EventSource.MANUAL);
  }

  @Roles(UserRole.ADMIN, UserRole.PARENT)
  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateEventDto) {
    return this.eventsService.update(id, dto);
  }

  @Roles(UserRole.ADMIN, UserRole.PARENT)
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id') id: string) {
    return this.eventsService.remove(id);
  }
}
