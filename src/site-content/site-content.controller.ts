import { Body, Controller, Get, Put, UseGuards } from '@nestjs/common';
import { Role } from '@prisma/client';
import type { JwtPayload } from '../auth/strategies/jwt.strategy';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { SiteContentResponseDto } from './dto/site-content-response.dto';
import { UpdateSiteContentDto } from './dto/update-site-content.dto';
import { SiteContentService } from './site-content.service';

@Controller('site/content')
export class SiteContentController {
  constructor(private siteContentService: SiteContentService) {}

  @Get()
  get(): Promise<SiteContentResponseDto> {
    return this.siteContentService.get();
  }

  @Put()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.admin)
  update(
    @CurrentUser() user: JwtPayload,
    @Body() dto: UpdateSiteContentDto,
  ): Promise<SiteContentResponseDto> {
    return this.siteContentService.update(user.sub, dto);
  }
}
