import { Injectable } from '@nestjs/common';
import { Prisma, SiteContent } from '@prisma/client';
import { ActionLogService } from '../action-log/action-log.service';
import { PrismaService } from '../prisma/prisma.service';
import { SiteContentResponseDto } from './dto/site-content-response.dto';
import { UpdateSiteContentDto } from './dto/update-site-content.dto';

const TARGET_TYPE = 'site_content';

@Injectable()
export class SiteContentService {
  constructor(
    private prisma: PrismaService,
    private actionLog: ActionLogService,
  ) {}

  async get(): Promise<SiteContentResponseDto> {
    const content = await this.getOrCreate();
    return this.toDto(content);
  }

  async update(
    actorId: string,
    dto: UpdateSiteContentDto,
  ): Promise<SiteContentResponseDto> {
    const existing = await this.getOrCreate();

    const data: Prisma.SiteContentUncheckedUpdateInput = {
      updatedBy: actorId,
    };
    if (dto.hero_title !== undefined) data.heroTitle = dto.hero_title;
    if (dto.hero_subtitle !== undefined) data.heroSubtitle = dto.hero_subtitle;
    if (dto.about_text !== undefined) data.aboutText = dto.about_text;
    if (dto.phone !== undefined) data.phone = dto.phone;
    if (dto.whatsapp_phone !== undefined)
      data.whatsappPhone = dto.whatsapp_phone;

    const updated = await this.prisma.siteContent.update({
      where: { id: existing.id },
      data,
    });

    const result = this.toDto(updated);
    await this.actionLog.record({
      actorId,
      action: 'site_content.update',
      targetType: TARGET_TYPE,
      targetId: updated.id,
      valueBefore: this.toDto(existing),
      valueAfter: result,
    });
    return result;
  }

  private async getOrCreate(): Promise<SiteContent> {
    const existing = await this.prisma.siteContent.findFirst();
    if (existing) {
      return existing;
    }
    return this.prisma.siteContent.create({ data: {} });
  }

  private toDto(content: SiteContent): SiteContentResponseDto {
    return {
      hero_title: content.heroTitle,
      hero_subtitle: content.heroSubtitle,
      about_text: content.aboutText,
      phone: content.phone,
      whatsapp_phone: content.whatsappPhone,
    };
  }
}
