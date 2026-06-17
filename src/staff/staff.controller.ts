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
  UseGuards,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import type { JwtPayload } from '../auth/strategies/jwt.strategy';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { AdminListItemDto } from './dto/admin-list-item.dto';
import { NewEmployeeInputDto } from './dto/new-employee-input.dto';
import { SellerListItemDto } from './dto/seller-list-item.dto';
import { UpdateSellerDto } from './dto/update-seller.dto';
import { StaffService } from './staff.service';

@Controller('sellers')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.admin)
export class SellersController {
  constructor(private staffService: StaffService) {}

  @Get()
  list(): Promise<{ data: SellerListItemDto[] }> {
    return this.staffService.listSellers();
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(@Body() dto: NewEmployeeInputDto): Promise<SellerListItemDto> {
    return this.staffService.createSeller(dto);
  }

  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSellerDto,
  ): Promise<SellerListItemDto> {
    return this.staffService.updateSeller(id, dto);
  }
}

@Controller('admins')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.admin)
export class AdminsController {
  constructor(private staffService: StaffService) {}

  @Get()
  list(@CurrentUser() user: JwtPayload): Promise<{ data: AdminListItemDto[] }> {
    return this.staffService.listAdmins(user.sub);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(
    @CurrentUser() user: JwtPayload,
    @Body() dto: NewEmployeeInputDto,
  ): Promise<AdminListItemDto> {
    return this.staffService.createAdmin(user.sub, dto);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSellerDto,
  ): Promise<AdminListItemDto> {
    return this.staffService.updateAdmin(user.sub, id, dto);
  }
}
