import { Injectable, NotFoundException } from '@nestjs/common';
import { FaqItem, Prisma } from '@prisma/client';
import { ActionLogService } from '../action-log/action-log.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateFaqItemDto } from './dto/create-faq-item.dto';
import { FaqItemResponseDto } from './dto/faq-item-response.dto';
import { UpdateFaqItemDto } from './dto/update-faq-item.dto';

const TARGET_TYPE = 'faq_item';

@Injectable()
export class FaqService {
  constructor(
    private prisma: PrismaService,
    private actionLog: ActionLogService,
  ) {}

  async list(includeUnpublished: boolean): Promise<FaqItemResponseDto[]> {
    const where: Prisma.FaqItemWhereInput = {};
    if (!includeUnpublished) {
      where.isPublished = true;
    }

    const items = await this.prisma.faqItem.findMany({
      where,
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    });

    return items.map((item) => this.toDto(item));
  }

  async create(
    actorId: string,
    dto: CreateFaqItemDto,
  ): Promise<FaqItemResponseDto> {
    const aggregate = await this.prisma.faqItem.aggregate({
      _max: { sortOrder: true },
    });
    const sortOrder = (aggregate._max.sortOrder ?? -1) + 1;

    const item = await this.prisma.faqItem.create({
      data: {
        question: dto.question,
        answer: dto.answer,
        isPublished: dto.is_published ?? true,
        sortOrder,
      },
    });

    const result = this.toDto(item);
    await this.actionLog.record({
      actorId,
      action: 'faq.create',
      targetType: TARGET_TYPE,
      targetId: item.id,
      valueAfter: result,
    });
    return result;
  }

  async update(
    actorId: string,
    id: string,
    dto: UpdateFaqItemDto,
  ): Promise<FaqItemResponseDto> {
    const existing = await this.prisma.faqItem.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Вопрос не найден');
    }

    const data: Prisma.FaqItemUpdateInput = {};
    if (dto.question !== undefined) data.question = dto.question;
    if (dto.answer !== undefined) data.answer = dto.answer;
    if (dto.sort_order !== undefined) data.sortOrder = dto.sort_order;
    if (dto.is_published !== undefined) data.isPublished = dto.is_published;

    const updated = await this.prisma.faqItem.update({ where: { id }, data });

    const result = this.toDto(updated);
    await this.actionLog.record({
      actorId,
      action: 'faq.update',
      targetType: TARGET_TYPE,
      targetId: id,
      valueBefore: this.toDto(existing),
      valueAfter: result,
    });
    return result;
  }

  async remove(actorId: string, id: string): Promise<void> {
    const existing = await this.prisma.faqItem.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Вопрос не найден');
    }
    await this.prisma.faqItem.delete({ where: { id } });

    await this.actionLog.record({
      actorId,
      action: 'faq.delete',
      targetType: TARGET_TYPE,
      targetId: id,
      valueBefore: this.toDto(existing),
    });
  }

  private toDto(item: FaqItem): FaqItemResponseDto {
    return {
      id: item.id,
      question: item.question,
      answer: item.answer,
      sort_order: item.sortOrder,
      is_published: item.isPublished,
    };
  }
}
