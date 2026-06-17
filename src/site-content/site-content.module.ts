import { Module } from '@nestjs/common';
import { ActionLogModule } from '../action-log/action-log.module';
import { SiteContentController } from './site-content.controller';
import { SiteContentService } from './site-content.service';

@Module({
  imports: [ActionLogModule],
  controllers: [SiteContentController],
  providers: [SiteContentService],
})
export class SiteContentModule {}
