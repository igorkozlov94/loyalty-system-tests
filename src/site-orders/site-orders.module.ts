import { Module } from '@nestjs/common';
import { ActionLogModule } from '../action-log/action-log.module';
import { SiteOrdersController } from './site-orders.controller';
import { SiteOrdersService } from './site-orders.service';

@Module({
  imports: [ActionLogModule],
  controllers: [SiteOrdersController],
  providers: [SiteOrdersService],
})
export class SiteOrdersModule {}
