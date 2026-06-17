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
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Role } from '@prisma/client';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { CurrentUserOptional } from '../common/decorators/current-user-optional.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../common/guards/optional-jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import type { JwtPayload } from '../auth/strategies/jwt.strategy';
import { catalogImageUploadOptions } from './catalog.multer';
import { CatalogService } from './catalog.service';
import { CatalogItemResponseDto } from './dto/catalog-item-response.dto';
import { CatalogQueryDto } from './dto/catalog-query.dto';
import { CreateCatalogItemDto } from './dto/create-catalog-item.dto';
import { UpdateCatalogItemDto } from './dto/update-catalog-item.dto';

@Controller('catalog')
export class CatalogController {
  constructor(private catalogService: CatalogService) {}

  @Get()
  @UseGuards(OptionalJwtAuthGuard)
  async list(
    @Query() query: CatalogQueryDto,
    @CurrentUserOptional() user: JwtPayload | null,
  ): Promise<{ data: CatalogItemResponseDto[] }> {
    const data = await this.catalogService.list({
      hitsOnly: query.hits_only,
      includeUnpublished: user?.role === Role.admin,
    });
    return { data };
  }

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.admin)
  @UseInterceptors(FileInterceptor('image', catalogImageUploadOptions))
  create(
    @CurrentUser() user: JwtPayload,
    @Body() dto: CreateCatalogItemDto,
    @UploadedFile() image?: Express.Multer.File,
  ): Promise<CatalogItemResponseDto> {
    const imageUrl = image ? `/uploads/catalog/${image.filename}` : null;
    return this.catalogService.create(user.sub, dto, imageUrl);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.admin)
  @UseInterceptors(FileInterceptor('image', catalogImageUploadOptions))
  update(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCatalogItemDto,
    @UploadedFile() image?: Express.Multer.File,
  ): Promise<CatalogItemResponseDto> {
    const imageUrl = image ? `/uploads/catalog/${image.filename}` : undefined;
    return this.catalogService.update(user.sub, id, dto, imageUrl);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.admin)
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    await this.catalogService.remove(user.sub, id);
  }
}
