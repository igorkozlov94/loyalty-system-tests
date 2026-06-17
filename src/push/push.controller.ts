import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import type { JwtPayload } from '../auth/strategies/jwt.strategy';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { CreatePushCampaignDto } from './dto/create-push-campaign.dto';
import { MarkNotificationsReadDto } from './dto/mark-notifications-read.dto';
import { PushService } from './push.service';

@Controller('push')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.admin)
export class PushController {
  constructor(private pushService: PushService) {}

  @Get()
  listCampaigns(@Query('page') page?: number) {
    return this.pushService.listCampaigns(page ? Number(page) : 1);
  }

  @Post()
  @HttpCode(HttpStatus.ACCEPTED)
  createCampaign(
    @CurrentUser() user: JwtPayload,
    @Body() dto: CreatePushCampaignDto,
  ) {
    return this.pushService.createCampaign(user.sub, dto);
  }
}

@Controller('me/notifications')
@UseGuards(JwtAuthGuard)
export class NotificationsController {
  constructor(private pushService: PushService) {}

  @Get()
  getMyNotifications(@CurrentUser() user: JwtPayload) {
    return this.pushService.getMyNotifications(user.sub);
  }

  @Patch()
  @HttpCode(HttpStatus.OK)
  markRead(
    @CurrentUser() user: JwtPayload,
    @Body() dto: MarkNotificationsReadDto,
  ) {
    return this.pushService.markNotificationsRead(user.sub, dto);
  }
}
