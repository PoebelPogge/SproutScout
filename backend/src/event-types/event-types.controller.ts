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
import { ApiBearerAuth, ApiQuery, ApiTags } from '@nestjs/swagger';
import { EventKind, UserRole } from '@prisma/client';
import { Roles } from '../common/decorators';
import { CreateEventTypeDto, UpdateEventTypeDto } from './event-types.dto';
import { EventTypesService } from './event-types.service';

@ApiTags('Event Types')
@ApiBearerAuth()
@Controller('event-types')
export class EventTypesController {
  constructor(private readonly eventTypesService: EventTypesService) {}

  @Get()
  @ApiQuery({ name: 'kind', enum: EventKind, required: false })
  findAll(@Query('kind') kind?: EventKind) {
    return this.eventTypesService.findAll(kind);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.eventTypesService.findOne(id);
  }

  @Roles(UserRole.ADMIN, UserRole.PARENT)
  @Post()
  create(@Body() dto: CreateEventTypeDto) {
    return this.eventTypesService.create(dto);
  }

  @Roles(UserRole.ADMIN, UserRole.PARENT)
  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateEventTypeDto) {
    return this.eventTypesService.update(id, dto);
  }

  @Roles(UserRole.ADMIN, UserRole.PARENT)
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id') id: string) {
    return this.eventTypesService.remove(id);
  }
}
