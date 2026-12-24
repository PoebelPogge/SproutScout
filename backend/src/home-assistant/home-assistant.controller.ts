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
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { Roles } from '../common/decorators';
import {
  CreateHaTriggerDto,
  UpdateHaTriggerDto,
  UpdateMqttSettingsDto,
} from './home-assistant.dto';
import { HomeAssistantService } from './home-assistant.service';

@ApiTags('Home Assistant / MQTT')
@ApiBearerAuth()
@Controller('home-assistant')
export class HomeAssistantController {
  constructor(private readonly homeAssistantService: HomeAssistantService) {}

  @Roles(UserRole.ADMIN)
  @Get('settings')
  getSettings() {
    return this.homeAssistantService.getSettings();
  }

  @Roles(UserRole.ADMIN)
  @Patch('settings')
  updateSettings(@Body() dto: UpdateMqttSettingsDto) {
    return this.homeAssistantService.updateSettings(dto);
  }

  @Roles(UserRole.ADMIN)
  @Post('settings/test')
  testConnection(@Body() dto?: UpdateMqttSettingsDto) {
    return this.homeAssistantService.testConnection(dto);
  }

  @Roles(UserRole.ADMIN)
  @Post('discovery/republish')
  republishDiscovery() {
    return this.homeAssistantService.republishAllDiscovery();
  }

  @Get('triggers')
  listTriggers() {
    return this.homeAssistantService.listTriggers();
  }

  @Roles(UserRole.ADMIN, UserRole.PARENT)
  @Post('triggers')
  createTrigger(@Body() dto: CreateHaTriggerDto) {
    return this.homeAssistantService.createTrigger(dto);
  }

  @Roles(UserRole.ADMIN, UserRole.PARENT)
  @Patch('triggers/:id')
  updateTrigger(@Param('id') id: string, @Body() dto: UpdateHaTriggerDto) {
    return this.homeAssistantService.updateTrigger(id, dto);
  }

  @Roles(UserRole.ADMIN, UserRole.PARENT)
  @Delete('triggers/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  deleteTrigger(@Param('id') id: string) {
    return this.homeAssistantService.deleteTrigger(id);
  }
}
