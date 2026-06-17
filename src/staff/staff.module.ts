import { Module } from '@nestjs/common';
import { AdminsController, SellersController } from './staff.controller';
import { StaffService } from './staff.service';

@Module({
  controllers: [SellersController, AdminsController],
  providers: [StaffService],
})
export class StaffModule {}
