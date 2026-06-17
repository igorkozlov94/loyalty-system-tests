import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { Role } from '@prisma/client';
import { Roles } from '../common/decorators/roles.decorator';
import { PaginationDto } from '../common/dto/pagination.dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ActionLogService } from './action-log.service';
import { ActionLogEntryResponseDto } from './dto/action-log-entry-response.dto';
import { ActionLogQueryDto } from './dto/action-log-query.dto';

@Controller('action-log')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.admin)
export class ActionLogController {
  constructor(private actionLogService: ActionLogService) {}

  @Get()
  list(
    @Query() query: ActionLogQueryDto,
  ): Promise<{ data: ActionLogEntryResponseDto[]; pagination: PaginationDto }> {
    return this.actionLogService.list(query);
  }
}
