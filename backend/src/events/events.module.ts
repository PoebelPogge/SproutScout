import { forwardRef, Module } from '@nestjs/common';
import { HomeAssistantModule } from '../home-assistant/home-assistant.module';
import { MediaModule } from '../media/media.module';
import { EventsController } from './events.controller';
import { EventsService } from './events.service';

@Module({
  imports: [MediaModule, forwardRef(() => HomeAssistantModule)],
  controllers: [EventsController],
  providers: [EventsService],
  exports: [EventsService],
})
export class EventsModule {}
