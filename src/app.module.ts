import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { ActionLogModule } from './action-log/action-log.module';
import { AnalyticsModule } from './analytics/analytics.module';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './auth/auth.module';
import { BannersModule } from './banners/banners.module';
import { CashierModule } from './cashier/cashier.module';
import { CatalogModule } from './catalog/catalog.module';
import { ClientsModule } from './clients/clients.module';
import { ExportsModule } from './exports/exports.module';
import { FaqModule } from './faq/faq.module';
import { LocationsModule } from './locations/locations.module';
import { SchedulerModule } from './scheduler/scheduler.module';
import { GroupsModule } from './groups/groups.module';
import { MessagesModule } from './messages/messages.module';
import { PrismaModule } from './prisma/prisma.module';
import { ProfileModule } from './profile/profile.module';
import { PushModule } from './push/push.module';
import { RulesModule } from './rules/rules.module';
import { SiteContentModule } from './site-content/site-content.module';
import { SiteOrdersModule } from './site-orders/site-orders.module';
import { StaffModule } from './staff/staff.module';
import { UsersModule } from './users/users.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        throttlers: [
          {
            // Global default: 60 requests per 60 seconds per IP
            ttl: Number(config.get('THROTTLE_TTL_SECONDS', 60)) * 1000,
            limit: Number(config.get('THROTTLE_LIMIT', 60)),
          },
        ],
      }),
    }),
    PrismaModule,
    UsersModule,
    AuthModule,
    ProfileModule,
    CatalogModule,
    BannersModule,
    ActionLogModule,
    SiteContentModule,
    FaqModule,
    SiteOrdersModule,
    GroupsModule,
    RulesModule,
    StaffModule,
    CashierModule,
    ClientsModule,
    AnalyticsModule,
    PushModule,
    MessagesModule,
    ExportsModule,
    LocationsModule,
    SchedulerModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    // Apply rate limiting globally; override with @SkipThrottle or @Throttle() per endpoint
    { provide: APP_GUARD, useClass: ThrottlerGuard },
  ],
})
export class AppModule {}
