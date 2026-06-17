import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common';
import type { JwtPayload } from '../auth/strategies/jwt.strategy';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { Role } from '@prisma/client';
import { CashierService } from './cashier.service';
import { ClientLookupDto } from './dto/client-lookup.dto';
import { EarnDto } from './dto/earn.dto';
import { SpendDto } from './dto/spend.dto';

@Controller('cashier')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.seller, Role.admin)
export class CashierController {
  constructor(private cashierService: CashierService) {}

  @Post('lookup')
  @HttpCode(HttpStatus.OK)
  lookup(@Body() dto: ClientLookupDto) {
    return this.cashierService.lookup(dto);
  }

  @Post('earn')
  @HttpCode(HttpStatus.OK)
  earn(@CurrentUser() user: JwtPayload, @Body() dto: EarnDto) {
    return this.cashierService.earn(user.sub, dto);
  }

  @Post('spend')
  @HttpCode(HttpStatus.OK)
  spend(@CurrentUser() user: JwtPayload, @Body() dto: SpendDto) {
    return this.cashierService.spend(user.sub, dto);
  }
}
