import { Module } from '@nestjs/common';
import { ActionLogModule } from '../action-log/action-log.module';
import { CashierController } from './cashier.controller';
import { CashierService } from './cashier.service';

@Module({
  imports: [ActionLogModule],
  controllers: [CashierController],
  providers: [CashierService],
  exports: [CashierService],
})
export class CashierModule {}
