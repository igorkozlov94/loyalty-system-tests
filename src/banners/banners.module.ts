import { Module } from '@nestjs/common';
import { ActionLogModule } from '../action-log/action-log.module';
import { BannersController } from './banners.controller';
import { BannersService } from './banners.service';

@Module({
  imports: [ActionLogModule],
  controllers: [BannersController],
  providers: [BannersService],
})
export class BannersModule {}
