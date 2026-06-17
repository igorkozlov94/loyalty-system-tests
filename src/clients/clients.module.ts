import { Module } from '@nestjs/common';
import { ActionLogModule } from '../action-log/action-log.module';
import { CashierModule } from '../cashier/cashier.module';
import { ClientsController } from './clients.controller';
import { ClientsService } from './clients.service';

@Module({
  imports: [ActionLogModule, CashierModule],
  controllers: [ClientsController],
  providers: [ClientsService],
})
export class ClientsModule {}
