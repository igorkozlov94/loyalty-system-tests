import { Module } from '@nestjs/common';
import { NotificationsController, PushController } from './push.controller';
import { PushService } from './push.service';

@Module({
  controllers: [PushController, NotificationsController],
  providers: [PushService],
  exports: [PushService],
})
export class PushModule {}
