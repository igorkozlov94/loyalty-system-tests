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
import { CurrentUserOptional } from '../common/decorators/current-user-optional.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../common/guards/optional-jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { CreateFaqItemDto } from './dto/create-faq-item.dto';
import { FaqItemResponseDto } from './dto/faq-item-response.dto';
import { UpdateFaqItemDto } from './dto/update-faq-item.dto';
import { FaqService } from './faq.service';

@Controller('site/faq')
export class FaqController {
  constructor(private faqService: FaqService) {}

  @Get()
  @UseGuards(OptionalJwtAuthGuard)
  async list(
    @CurrentUserOptional() user: JwtPayload | null,
  ): Promise<{ data: FaqItemResponseDto[] }> {
    const data = await this.faqService.list(user?.role === Role.admin);
    return { data };
  }

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.admin)
  create(
    @CurrentUser() user: JwtPayload,
    @Body() dto: CreateFaqItemDto,
  ): Promise<FaqItemResponseDto> {
    return this.faqService.create(user.sub, dto);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.admin)
  update(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateFaqItemDto,
  ): Promise<FaqItemResponseDto> {
    return this.faqService.update(user.sub, id, dto);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.admin)
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    await this.faqService.remove(user.sub, id);
  }
}
