import { Module } from '@nestjs/common';
import { ActionLogModule } from '../action-log/action-log.module';
import { FaqController } from './faq.controller';
import { FaqService } from './faq.service';

@Module({
  imports: [ActionLogModule],
  controllers: [FaqController],
  providers: [FaqService],
})
export class FaqModule {}
