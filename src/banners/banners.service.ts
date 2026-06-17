import { Injectable, NotFoundException } from '@nestjs/common';
import { Banner, Prisma } from '@prisma/client';
import { ActionLogService } from '../action-log/action-log.service';
import { PrismaService } from '../prisma/prisma.service';
import { BannerResponseDto } from './dto/banner-response.dto';
import { CreateBannerDto } from './dto/create-banner.dto';
import { UpdateBannerDto } from './dto/update-banner.dto';

const TARGET_TYPE = 'banner';

@Injectable()
export class BannersService {
  constructor(
    private prisma: PrismaService,
    private actionLog: ActionLogService,
  ) {}

  async list(includeUnpublished: boolean): Promise<BannerResponseDto[]> {
    const where: Prisma.BannerWhereInput = {};
    if (!includeUnpublished) {
      where.isPublished = true;
    }

    const banners = await this.prisma.banner.findMany({
      where,
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    });

    return banners.map((banner) => this.toDto(banner));
  }

  async create(
    actorId: string,
    dto: CreateBannerDto,
    imageUrl: string | null,
  ): Promise<BannerResponseDto> {
    const aggregate = await this.prisma.banner.aggregate({
      _max: { sortOrder: true },
    });
    const sortOrder = (aggregate._max.sortOrder ?? -1) + 1;

    const banner = await this.prisma.banner.create({
      data: {
        title: dto.title,
        imageUrl,
        linkUrl: dto.link_url,
        isPublished: dto.is_published ?? false,
        sortOrder,
      },
    });

    const result = this.toDto(banner);
    await this.actionLog.record({
      actorId,
      action: 'banner.create',
      targetType: TARGET_TYPE,
      targetId: banner.id,
      valueAfter: result,
    });
    return result;
  }

  async update(
    actorId: string,
    id: string,
    dto: UpdateBannerDto,
    imageUrl?: string | null,
  ): Promise<BannerResponseDto> {
    const existing = await this.prisma.banner.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Баннер не найден');
    }

    const data: Prisma.BannerUpdateInput = {};
    if (dto.title !== undefined) data.title = dto.title;
    if (dto.link_url !== undefined) data.linkUrl = dto.link_url;
    if (dto.is_published !== undefined) data.isPublished = dto.is_published;
    if (dto.sort_order !== undefined) data.sortOrder = dto.sort_order;
    if (imageUrl) data.imageUrl = imageUrl;

    const updated = await this.prisma.banner.update({ where: { id }, data });

    const result = this.toDto(updated);
    await this.actionLog.record({
      actorId,
      action: 'banner.update',
      targetType: TARGET_TYPE,
      targetId: id,
      valueBefore: this.toDto(existing),
      valueAfter: result,
    });
    return result;
  }

  async remove(actorId: string, id: string): Promise<void> {
    const existing = await this.prisma.banner.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Баннер не найден');
    }
    await this.prisma.banner.delete({ where: { id } });

    await this.actionLog.record({
      actorId,
      action: 'banner.delete',
      targetType: TARGET_TYPE,
      targetId: id,
      valueBefore: this.toDto(existing),
    });
  }

  private toDto(banner: Banner): BannerResponseDto {
    return {
      id: banner.id,
      title: banner.title,
      image_url: banner.imageUrl,
      link_url: banner.linkUrl,
      is_published: banner.isPublished,
      sort_order: banner.sortOrder,
      created_at: banner.createdAt,
    };
  }
}
