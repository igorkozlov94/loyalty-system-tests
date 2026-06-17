import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { PrismaModule } from '../prisma/prisma.module';
import { BurnSchedulerService } from './burn-scheduler.service';

@Module({
  imports: [ScheduleModule.forRoot(), PrismaModule],
  providers: [BurnSchedulerService],
})
export class SchedulerModule {}
