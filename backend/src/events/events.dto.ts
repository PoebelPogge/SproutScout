import { ApiProperty } from '@nestjs/swagger';
import { EventKind } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsEnum,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Min,
  MinLength,
} from 'class-validator';

export class CreateEventDto {
  @ApiProperty({ type: [String], description: 'One or more child IDs (creates an independent event per child)' })
  @IsArray()
  @ArrayMinSize(1)
  @IsString({ each: true })
  childIds: string[];

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  eventTypeId?: string | null;

  @ApiProperty({ enum: EventKind })
  @IsEnum(EventKind)
  kind: EventKind;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  title: string;

  @ApiProperty({ required: false, description: 'ISO timestamp; defaults to now' })
  @IsOptional()
  @IsDateString()
  occurredAt?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  durationMinutes?: number | null;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  notes?: string | null;

  @ApiProperty({ required: false, type: Object })
  @IsOptional()
  @IsObject()
  fieldValues?: Record<string, string | number | boolean | null>;
}

export class UpdateEventDto {
  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  eventTypeId?: string | null;

  @ApiProperty({ enum: EventKind, required: false })
  @IsOptional()
  @IsEnum(EventKind)
  kind?: EventKind;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MinLength(1)
  title?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsDateString()
  occurredAt?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  durationMinutes?: number | null;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  notes?: string | null;

  @ApiProperty({ required: false, type: Object })
  @IsOptional()
  @IsObject()
  fieldValues?: Record<string, string | number | boolean | null>;
}

export class QueryEventsDto {
  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  childId?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  eventTypeId?: string;

  @ApiProperty({ enum: EventKind, required: false })
  @IsOptional()
  @IsEnum(EventKind)
  kind?: EventKind;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsDateString()
  to?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiProperty({ required: false, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiProperty({ required: false, default: 30 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  pageSize?: number;
}
