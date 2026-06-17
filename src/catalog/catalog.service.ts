import {
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { CatalogItem, Prisma } from '@prisma/client';
import { ActionLogService } from '../action-log/action-log.service';
import { PrismaService } from '../prisma/prisma.service';
import { CatalogItemResponseDto } from './dto/catalog-item-response.dto';
import { CreateCatalogItemDto } from './dto/create-catalog-item.dto';
import { UpdateCatalogItemDto } from './dto/update-catalog-item.dto';

const MAX_HITS = 4;
const TARGET_TYPE = 'catalog_item';

@Injectable()
export class CatalogService {
  constructor(
    private prisma: PrismaService,
    private actionLog: ActionLogService,
  ) {}

  async list(options: {
    hitsOnly?: boolean;
    includeUnpublished: boolean;
  }): Promise<CatalogItemResponseDto[]> {
    const where: Prisma.CatalogItemWhereInput = {};
    if (!options.includeUnpublished) {
      where.isPublished = true;
    }
    if (options.hitsOnly) {
      where.isHit = true;
    }

    const items = await this.prisma.catalogItem.findMany({
      where,
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    });

    return items.map((item) => this.toDto(item));
  }

  async create(
    actorId: string,
    dto: CreateCatalogItemDto,
    imageUrl: string | null,
  ): Promise<CatalogItemResponseDto> {
    const isHit = dto.is_hit ?? false;
    if (isHit) {
      await this.assertHitLimitNotExceeded();
    }

    const aggregate = await this.prisma.catalogItem.aggregate({
      _max: { sortOrder: true },
    });
    const sortOrder = (aggregate._max.sortOrder ?? -1) + 1;

    const item = await this.prisma.catalogItem.create({
      data: {
        name: dto.name,
        priceLabel: dto.price_label,
        description: dto.description,
        imageUrl,
        isHit,
        isPublished: dto.is_published ?? true,
        sortOrder,
      },
    });

    const result = this.toDto(item);
    await this.actionLog.record({
      actorId,
      action: 'catalog_item.create',
      targetType: TARGET_TYPE,
      targetId: item.id,
      valueAfter: result,
    });
    return result;
  }

  async update(
    actorId: string,
    id: string,
    dto: UpdateCatalogItemDto,
    imageUrl?: string | null,
  ): Promise<CatalogItemResponseDto> {
    const existing = await this.prisma.catalogItem.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException('Позиция каталога не найдена');
    }

    if (dto.is_hit === true && !existing.isHit) {
      await this.assertHitLimitNotExceeded();
    }

    const data: Prisma.CatalogItemUpdateInput = {};
    if (dto.name !== undefined) data.name = dto.name;
    if (dto.price_label !== undefined) data.priceLabel = dto.price_label;
    if (dto.description !== undefined) data.description = dto.description;
    if (dto.is_hit !== undefined) data.isHit = dto.is_hit;
    if (dto.is_published !== undefined) data.isPublished = dto.is_published;
    if (imageUrl) data.imageUrl = imageUrl;

    const updated = await this.prisma.catalogItem.update({
      where: { id },
      data,
    });

    const result = this.toDto(updated);
    await this.actionLog.record({
      actorId,
      action: 'catalog_item.update',
      targetType: TARGET_TYPE,
      targetId: id,
      valueBefore: this.toDto(existing),
      valueAfter: result,
    });
    return result;
  }

  async remove(actorId: string, id: string): Promise<void> {
    const existing = await this.prisma.catalogItem.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException('Позиция каталога не найдена');
    }
    await this.prisma.catalogItem.delete({ where: { id } });

    await this.actionLog.record({
      actorId,
      action: 'catalog_item.delete',
      targetType: TARGET_TYPE,
      targetId: id,
      valueBefore: this.toDto(existing),
    });
  }

  private async assertHitLimitNotExceeded(): Promise<void> {
    const hitsCount = await this.prisma.catalogItem.count({
      where: { isHit: true },
    });
    if (hitsCount >= MAX_HITS) {
      throw new UnprocessableEntityException(
        'Превышен лимит хитов (максимум 4)',
      );
    }
  }

  private toDto(item: CatalogItem): CatalogItemResponseDto {
    return {
      id: item.id,
      name: item.name,
      price_label: item.priceLabel,
      description: item.description,
      image_url: item.imageUrl,
      is_hit: item.isHit,
      is_published: item.isPublished,
      sort_order: item.sortOrder,
    };
  }
}
