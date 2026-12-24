import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { AuthModule } from './auth/auth.module';
import { ChildrenModule } from './children/children.module';
import { JwtAuthGuard, RolesGuard } from './common/guards';
import { EventTypesModule } from './event-types/event-types.module';
import { EventsModule } from './events/events.module';
import { ExportModule } from './export/export.module';
import { HealthController } from './health.controller';
import { HomeAssistantModule } from './home-assistant/home-assistant.module';
import { MediaModule } from './media/media.module';
import { PrismaModule } from './prisma/prisma.module';
import { UsersModule } from './users/users.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: ['../.env', '.env'] }),
    PrismaModule,
    AuthModule,
    UsersModule,
    ChildrenModule,
    EventTypesModule,
    EventsModule,
    MediaModule,
    ExportModule,
    HomeAssistantModule,
  ],
  controllers: [HealthController],
  providers: [
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AppModule {}
