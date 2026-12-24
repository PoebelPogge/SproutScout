import { forwardRef, Module } from '@nestjs/common';
import { HomeAssistantModule } from '../home-assistant/home-assistant.module';
import { ChildrenController } from './children.controller';
import { ChildrenService } from './children.service';

@Module({
  imports: [forwardRef(() => HomeAssistantModule)],
  controllers: [ChildrenController],
  providers: [ChildrenService],
  exports: [ChildrenService],
})
export class ChildrenModule {}
