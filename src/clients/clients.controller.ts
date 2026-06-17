import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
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
import { ClientsService } from './clients.service';
import { AdjustmentDto } from './dto/adjustment.dto';
import { ClientsQueryDto } from './dto/clients-query.dto';
import { CreateClientDto } from './dto/create-client.dto';
import { UpdateClientDto } from './dto/update-client.dto';
import { UpdateClientGroupDto } from './dto/update-client-group.dto';

@Controller('clients')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.admin)
export class ClientsController {
  constructor(private clientsService: ClientsService) {}

  @Get()
  list(@Query() query: ClientsQueryDto) {
    return this.clientsService.list(query);
  }

  @Post()
  @Roles(Role.admin, Role.seller)
  create(@CurrentUser() user: JwtPayload, @Body() dto: CreateClientDto) {
    return this.clientsService.create(user.sub, dto);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.clientsService.findOne(id);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Body() dto: UpdateClientDto,
  ) {
    return this.clientsService.update(user.sub, id, dto);
  }

  @Patch(':id/group')
  updateGroup(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Body() dto: UpdateClientGroupDto,
  ) {
    return this.clientsService.updateGroup(user.sub, id, dto);
  }

  @Post(':id/adjustment')
  @HttpCode(HttpStatus.OK)
  adjustment(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Body() dto: AdjustmentDto,
  ) {
    return this.clientsService.adjustment(user.sub, id, dto);
  }

  @Get(':id/transactions')
  listTransactions(@Param('id') id: string, @Query('type') type?: string) {
    return this.clientsService.listTransactions(id, type);
  }

  @Get(':id/pushes')
  listPushes(@Param('id') id: string) {
    return this.clientsService.listClientNotifications(id);
  }

  @Get(':id/messages')
  listMessages(@Param('id') id: string) {
    return this.clientsService.listClientMessages(id);
  }
}
