import { Module } from '@nestjs/common';
import { CashierModule } from '../cashier/cashier.module';
import { UsersModule } from '../users/users.module';
import { ProfileController } from './profile.controller';
import { ProfileService } from './profile.service';

@Module({
  imports: [UsersModule, CashierModule],
  controllers: [ProfileController],
  providers: [ProfileService],
})
export class ProfileModule {}
