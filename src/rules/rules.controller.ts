import { Body, Controller, Get, Put, UseGuards } from '@nestjs/common';
import { Role } from '@prisma/client';
import type { JwtPayload } from '../auth/strategies/jwt.strategy';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { LoyaltyRulesResponseDto } from './dto/loyalty-rules-response.dto';
import { UpdateLoyaltyRulesDto } from './dto/update-loyalty-rules.dto';
import { RulesService } from './rules.service';

@Controller('rules')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.admin)
export class RulesController {
  constructor(private rulesService: RulesService) {}

  @Get()
  get(): Promise<LoyaltyRulesResponseDto> {
    return this.rulesService.get();
  }

  @Put()
  update(
    @CurrentUser() user: JwtPayload,
    @Body() dto: UpdateLoyaltyRulesDto,
  ): Promise<LoyaltyRulesResponseDto> {
    return this.rulesService.update(user.sub, dto);
  }
}
