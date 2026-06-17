import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import type { JwtPayload } from '../auth/strategies/jwt.strategy';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { MeQrResponseDto } from './dto/me-qr-response.dto';
import { MeResponseDto } from './dto/me-response.dto';
import { MeTransactionsQueryDto } from './dto/me-transactions-query.dto';
import { UpdateMeDto } from './dto/update-me.dto';
import { ProfileService } from './profile.service';

@Controller('me')
@UseGuards(JwtAuthGuard)
export class ProfileController {
  constructor(private profileService: ProfileService) {}

  @Get()
  getMe(@CurrentUser() user: JwtPayload): Promise<MeResponseDto> {
    return this.profileService.getMe(user.sub);
  }

  @Patch()
  updateMe(
    @CurrentUser() user: JwtPayload,
    @Body() dto: UpdateMeDto,
  ): Promise<MeResponseDto> {
    return this.profileService.updateMe(user.sub, dto);
  }

  @Get('qr')
  getQr(@CurrentUser() user: JwtPayload): Promise<MeQrResponseDto> {
    return this.profileService.getQr(user.sub);
  }

  @Get('transactions')
  getMyTransactions(
    @CurrentUser() user: JwtPayload,
    @Query() query: MeTransactionsQueryDto,
  ) {
    return this.profileService.getMyTransactions(user.sub, query);
  }

  @Get('transactions/:id')
  getMyTransaction(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.profileService.getMyTransaction(user.sub, id);
  }
}
