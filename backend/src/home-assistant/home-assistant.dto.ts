import { ApiProperty } from '@nestjs/swagger';
import { HaTriggerDirection } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Max,
  Min,
  MinLength,
} from 'class-validator';

export class UpdateMqttSettingsDto {
  @ApiProperty()
  @IsBoolean()
  enabled: boolean;

  @ApiProperty()
  @IsString()
  host: string;

  @ApiProperty({ default: 1883 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(65535)
  port: number;

  @ApiProperty({ default: false })
  @IsBoolean()
  useTls: boolean;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  username?: string;

  @ApiProperty({ required: false, description: 'Leave undefined to keep existing password; empty string clears it' })
  @IsOptional()
  @IsString()
  password?: string;

  @ApiProperty({ default: 'homeassistant' })
  @IsString()
  @MinLength(1)
  discoveryPrefix: string;

  @ApiProperty({ default: 'sproutscout' })
  @IsString()
  @MinLength(1)
  baseTopic: string;

  @ApiProperty({ default: 'sproutscout' })
  @IsString()
  @MinLength(1)
  clientId: string;
}

export class CreateHaTriggerDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  name: string;

  @ApiProperty()
  @IsString()
  childId: string;

  @ApiProperty()
  @IsString()
  eventTypeId: string;

  @ApiProperty({ enum: HaTriggerDirection, default: HaTriggerDirection.BOTH })
  @IsEnum(HaTriggerDirection)
  direction: HaTriggerDirection;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  defaultTitle?: string | null;

  @ApiProperty({ required: false, type: Object })
  @IsOptional()
  @IsObject()
  defaultFieldValues?: Record<string, string | number | boolean | null>;

  @ApiProperty({ required: false })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  defaultDurationMinutes?: number | null;

  @ApiProperty({ required: false, default: 5 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(3600)
  debounceSeconds?: number;

  @ApiProperty({ required: false, default: true })
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;
}

export class UpdateHaTriggerDto {
  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MinLength(1)
  name?: string;

  @ApiProperty({ enum: HaTriggerDirection, required: false })
  @IsOptional()
  @IsEnum(HaTriggerDirection)
  direction?: HaTriggerDirection;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  defaultTitle?: string | null;

  @ApiProperty({ required: false, type: Object })
  @IsOptional()
  @IsObject()
  defaultFieldValues?: Record<string, string | number | boolean | null>;

  @ApiProperty({ required: false })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  defaultDurationMinutes?: number | null;

  @ApiProperty({ required: false })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(3600)
  debounceSeconds?: number;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;
}
