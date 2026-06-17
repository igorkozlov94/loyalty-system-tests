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
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Role } from '@prisma/client';
import type { JwtPayload } from '../auth/strategies/jwt.strategy';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { bannerImageUploadOptions } from './banners.multer';
import { BannersService } from './banners.service';
import { BannerResponseDto } from './dto/banner-response.dto';
import { CreateBannerDto } from './dto/create-banner.dto';
import { UpdateBannerDto } from './dto/update-banner.dto';

@Controller('banners')
@UseGuards(JwtAuthGuard)
export class BannersController {
  constructor(private bannersService: BannersService) {}

  @Get()
  async list(
    @CurrentUser() user: JwtPayload,
  ): Promise<{ data: BannerResponseDto[] }> {
    const data = await this.bannersService.list(user.role === Role.admin);
    return { data };
  }

  @Post()
  @UseGuards(RolesGuard)
  @Roles(Role.admin)
  @UseInterceptors(FileInterceptor('image', bannerImageUploadOptions))
  create(
    @CurrentUser() user: JwtPayload,
    @Body() dto: CreateBannerDto,
    @UploadedFile() image?: Express.Multer.File,
  ): Promise<BannerResponseDto> {
    const imageUrl = image ? `/uploads/banners/${image.filename}` : null;
    return this.bannersService.create(user.sub, dto, imageUrl);
  }

  @Patch(':id')
  @UseGuards(RolesGuard)
  @Roles(Role.admin)
  @UseInterceptors(FileInterceptor('image', bannerImageUploadOptions))
  update(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateBannerDto,
    @UploadedFile() image?: Express.Multer.File,
  ): Promise<BannerResponseDto> {
    const imageUrl = image ? `/uploads/banners/${image.filename}` : undefined;
    return this.bannersService.update(user.sub, id, dto, imageUrl);
  }

  @Delete(':id')
  @UseGuards(RolesGuard)
  @Roles(Role.admin)
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    await this.bannersService.remove(user.sub, id);
  }
}
