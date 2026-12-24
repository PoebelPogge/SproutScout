import { Module } from '@nestjs/common';
import { EventsModule } from '../events/events.module';
import { ExportController } from './export.controller';
import { ExportService } from './export.service';

@Module({
  imports: [EventsModule],
  controllers: [ExportController],
  providers: [ExportService],
})
export class ExportModule {}
