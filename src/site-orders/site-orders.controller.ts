import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Role, SiteOrderStatus } from '@prisma/client';
import type { JwtPayload } from '../auth/strategies/jwt.strategy';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { CreateSiteOrderResponseDto } from './dto/create-site-order-response.dto';
import { CreateSiteOrderDto } from './dto/create-site-order.dto';
import { SiteOrderQueryDto } from './dto/site-order-query.dto';
import { SiteOrderResponseDto } from './dto/site-order-response.dto';
import { UpdateSiteOrderStatusDto } from './dto/update-site-order-status.dto';
import { SiteOrdersService } from './site-orders.service';

@Controller('orders')
export class SiteOrdersController {
  constructor(private siteOrdersService: SiteOrdersService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(@Body() dto: CreateSiteOrderDto): Promise<CreateSiteOrderResponseDto> {
    return this.siteOrdersService.create(dto);
  }

  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.admin)
  list(@Query() query: SiteOrderQueryDto): Promise<{
    data: SiteOrderResponseDto[];
    counts: Record<SiteOrderStatus, number>;
  }> {
    return this.siteOrdersService.list(query);
  }

  @Patch(':id/status')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.admin)
  updateStatus(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSiteOrderStatusDto,
  ): Promise<SiteOrderResponseDto> {
    return this.siteOrdersService.updateStatus(user.sub, id, dto);
  }
}
