import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import type { JwtPayload } from '../auth/strategies/jwt.strategy';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { LoyaltyGroupInputDto } from './dto/loyalty-group-input.dto';
import { LoyaltyGroupResponseDto } from './dto/loyalty-group-response.dto';
import { UpdateLoyaltyGroupDto } from './dto/update-loyalty-group.dto';
import { GroupsService } from './groups.service';

@Controller('groups')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.admin)
export class GroupsController {
  constructor(private groupsService: GroupsService) {}

  @Get()
  async list(): Promise<{ data: LoyaltyGroupResponseDto[] }> {
    const data = await this.groupsService.list();
    return { data };
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(
    @CurrentUser() user: JwtPayload,
    @Body() dto: LoyaltyGroupInputDto,
  ): Promise<LoyaltyGroupResponseDto> {
    return this.groupsService.create(user.sub, dto);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateLoyaltyGroupDto,
  ): Promise<LoyaltyGroupResponseDto> {
    return this.groupsService.update(user.sub, id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    await this.groupsService.remove(user.sub, id);
  }
}
