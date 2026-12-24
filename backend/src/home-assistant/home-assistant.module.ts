import { forwardRef, Module } from '@nestjs/common';
import { EventsModule } from '../events/events.module';
import { HomeAssistantController } from './home-assistant.controller';
import { HomeAssistantService } from './home-assistant.service';

@Module({
  imports: [forwardRef(() => EventsModule)],
  controllers: [HomeAssistantController],
  providers: [HomeAssistantService],
  exports: [HomeAssistantService],
})
export class HomeAssistantModule {}
