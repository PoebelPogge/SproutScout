import { ApiProperty } from '@nestjs/swagger';
import { EventKind } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class EventFieldDefinitionDto {
  @ApiProperty()
  @IsString()
  @Matches(/^[a-z0-9_]+$/)
  key: string;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  label: string;

  @ApiProperty({ enum: ['number', 'text', 'rating', 'boolean', 'select'] })
  @IsIn(['number', 'text', 'rating', 'boolean', 'select'])
  type: 'number' | 'text' | 'rating' | 'boolean' | 'select';

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  unit?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsBoolean()
  required?: boolean;

  @ApiProperty({ required: false, type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  options?: string[];
}

export class CreateEventTypeDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  name: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  icon?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @Matches(/^#[0-9a-fA-F]{6}$/)
  color?: string;

  @ApiProperty({ enum: EventKind })
  @IsEnum(EventKind)
  kind: EventKind;

  @ApiProperty({ required: false, default: false })
  @IsOptional()
  @IsBoolean()
  isMilestoneTemplate?: boolean;

  @ApiProperty({ required: false, default: false })
  @IsOptional()
  @IsBoolean()
  hasDuration?: boolean;

  @ApiProperty({ type: [EventFieldDefinitionDto], required: false })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => EventFieldDefinitionDto)
  fieldDefinitions?: EventFieldDefinitionDto[];
}

export class UpdateEventTypeDto {
  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MinLength(1)
  name?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  icon?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @Matches(/^#[0-9a-fA-F]{6}$/)
  color?: string;

  @ApiProperty({ enum: EventKind, required: false })
  @IsOptional()
  @IsEnum(EventKind)
  kind?: EventKind;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsBoolean()
  isMilestoneTemplate?: boolean;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsBoolean()
  hasDuration?: boolean;

  @ApiProperty({ type: [EventFieldDefinitionDto], required: false })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => EventFieldDefinitionDto)
  fieldDefinitions?: EventFieldDefinitionDto[];
}
