import { Injectable } from '@nestjs/common';
import { ActionLog, Prisma, User } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ActionLogEntryResponseDto } from './dto/action-log-entry-response.dto';
import { ActionLogQueryDto } from './dto/action-log-query.dto';
import { PaginationDto } from '../common/dto/pagination.dto';

const PER_PAGE = 20;

/** Преобразует значение в JSON-совместимый снимок для хранения в JSONB-колонке. */
function toJsonValue(value: unknown): Prisma.InputJsonValue | undefined {
  if (value === null || value === undefined) {
    return undefined;
  }
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

@Injectable()
export class ActionLogService {
  constructor(private prisma: PrismaService) {}

  /** Записывает действие в неизменяемый аудит-лог. */
  async record(params: {
    actorId: string;
    action: string;
    targetType: string;
    targetId?: string | null;
    valueBefore?: unknown;
    valueAfter?: unknown;
    comment?: string | null;
  }): Promise<void> {
    await this.prisma.actionLog.create({
      data: {
        actorId: params.actorId,
        action: params.action,
        targetType: params.targetType,
        targetId: params.targetId ?? undefined,
        valueBefore: toJsonValue(params.valueBefore) ?? Prisma.JsonNull,
        valueAfter: toJsonValue(params.valueAfter) ?? Prisma.JsonNull,
        comment: params.comment,
      },
    });
  }

  async list(
    query: ActionLogQueryDto,
  ): Promise<{ data: ActionLogEntryResponseDto[]; pagination: PaginationDto }> {
    const page = query.page ?? 1;

    const where: Prisma.ActionLogWhereInput = {};
    if (query.actor_id) {
      where.actorId = query.actor_id;
    }
    if (query.role) {
      where.actor = { role: query.role };
    }
    if (query.q) {
      where.OR = [
        { actor: { name: { contains: query.q, mode: 'insensitive' } } },
        { action: { contains: query.q, mode: 'insensitive' } },
      ];
    }

    const [total, entries] = await Promise.all([
      this.prisma.actionLog.count({ where }),
      this.prisma.actionLog.findMany({
        where,
        include: { actor: true },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * PER_PAGE,
        take: PER_PAGE,
      }),
    ]);

    const data = await this.toDtoList(entries);

    return {
      data,
      pagination: {
        page,
        per_page: PER_PAGE,
        total,
        total_pages: Math.max(1, Math.ceil(total / PER_PAGE)),
      },
    };
  }

  private async toDtoList(
    entries: (ActionLog & { actor: User })[],
  ): Promise<ActionLogEntryResponseDto[]> {
    const targetNameById = await this.resolveTargetNames(entries);

    return entries.map((entry) => ({
      id: entry.id,
      actor_name: entry.actor.name,
      actor_role: entry.actor.role,
      action: entry.action,
      target_type: entry.targetType,
      target_name: entry.targetId
        ? (targetNameById.get(entry.targetId) ?? null)
        : null,
      value_before: entry.valueBefore,
      value_after: entry.valueAfter,
      comment: entry.comment,
      created_at: entry.createdAt,
    }));
  }

  /** Подгружает человекочитаемые названия целей действий по их типу. */
  private async resolveTargetNames(
    entries: ActionLog[],
  ): Promise<Map<string, string>> {
    const ids = (type: string) =>
      entries
        .filter((e) => e.targetType === type && e.targetId)
        .map((e) => e.targetId!);

    const catalogItemIds = ids('catalog_item');
    const bannerIds = ids('banner');
    const faqItemIds = ids('faq_item');
    const siteOrderIds = ids('site_order');
    const groupIds = ids('loyalty_group');
    const staffIds = [...new Set([...ids('seller'), ...ids('admin')])];
    const clientIds = ids('client');

    const [
      catalogItems,
      banners,
      faqItems,
      siteOrders,
      groups,
      staffUsers,
      clients,
    ] = await Promise.all([
      catalogItemIds.length
        ? this.prisma.catalogItem.findMany({
            where: { id: { in: catalogItemIds } },
            select: { id: true, name: true },
          })
        : Promise.resolve([]),
      bannerIds.length
        ? this.prisma.banner.findMany({
            where: { id: { in: bannerIds } },
            select: { id: true, title: true },
          })
        : Promise.resolve([]),
      faqItemIds.length
        ? this.prisma.faqItem.findMany({
            where: { id: { in: faqItemIds } },
            select: { id: true, question: true },
          })
        : Promise.resolve([]),
      siteOrderIds.length
        ? this.prisma.siteOrder.findMany({
            where: { id: { in: siteOrderIds } },
            select: { id: true, clientName: true },
          })
        : Promise.resolve([]),
      groupIds.length
        ? this.prisma.loyaltyGroup.findMany({
            where: { id: { in: groupIds } },
            select: { id: true, name: true },
          })
        : Promise.resolve([]),
      staffIds.length
        ? this.prisma.user.findMany({
            where: { id: { in: staffIds } },
            select: { id: true, name: true },
          })
        : Promise.resolve([]),
      clientIds.length
        ? this.prisma.user.findMany({
            where: { id: { in: clientIds } },
            select: { id: true, name: true },
          })
        : Promise.resolve([]),
    ]);

    const map = new Map<string, string>();
    for (const item of catalogItems) map.set(item.id, item.name);
    for (const banner of banners) map.set(banner.id, banner.title);
    for (const faqItem of faqItems) map.set(faqItem.id, faqItem.question);
    for (const siteOrder of siteOrders)
      map.set(siteOrder.id, siteOrder.clientName);
    for (const group of groups) map.set(group.id, group.name);
    for (const user of staffUsers) map.set(user.id, user.name);
    for (const client of clients) map.set(client.id, client.name);
    return map;
  }
}
