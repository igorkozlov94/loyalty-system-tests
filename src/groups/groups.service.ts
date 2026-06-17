import { Injectable, NotFoundException } from '@nestjs/common';
import { LoyaltyGroup, Prisma } from '@prisma/client';
import { ActionLogService } from '../action-log/action-log.service';
import { PrismaService } from '../prisma/prisma.service';
import { LoyaltyGroupInputDto } from './dto/loyalty-group-input.dto';
import { LoyaltyGroupResponseDto } from './dto/loyalty-group-response.dto';
import { UpdateLoyaltyGroupDto } from './dto/update-loyalty-group.dto';

const TARGET_TYPE = 'loyalty_group';

type GroupWithCount = LoyaltyGroup & { _count: { clients: number } };

const includeCount = { _count: { select: { clients: true } } } as const;

@Injectable()
export class GroupsService {
  constructor(
    private prisma: PrismaService,
    private actionLog: ActionLogService,
  ) {}

  async list(): Promise<LoyaltyGroupResponseDto[]> {
    const groups = await this.prisma.loyaltyGroup.findMany({
      include: includeCount,
      orderBy: { sortOrder: 'asc' },
    });
    return groups.map((g) => this.toDto(g));
  }

  async create(
    actorId: string,
    dto: LoyaltyGroupInputDto,
  ): Promise<LoyaltyGroupResponseDto> {
    const group = await this.prisma.loyaltyGroup.create({
      data: {
        name: dto.name,
        cashbackPct: dto.cashback_pct,
        bonusLifetimeDays: dto.bonus_lifetime_days,
        redemptionLimit: dto.redemption_limit,
        redemptionValue: dto.redemption_value ?? null,
        descriptionForClient: dto.description_for_client,
      },
      include: includeCount,
    });
    const result = this.toDto(group);
    await this.actionLog.record({
      actorId,
      action: 'group.create',
      targetType: TARGET_TYPE,
      targetId: group.id,
      valueBefore: null,
      valueAfter: result,
    });
    return result;
  }

  async update(
    actorId: string,
    id: string,
    dto: UpdateLoyaltyGroupDto,
  ): Promise<LoyaltyGroupResponseDto> {
    const existing = await this.prisma.loyaltyGroup.findUnique({
      where: { id },
      include: includeCount,
    });
    if (!existing) throw new NotFoundException('Группа не найдена');

    const data: Prisma.LoyaltyGroupUpdateInput = {};
    if (dto.name !== undefined) data.name = dto.name;
    if (dto.cashback_pct !== undefined) data.cashbackPct = dto.cashback_pct;
    if (dto.bonus_lifetime_days !== undefined)
      data.bonusLifetimeDays = dto.bonus_lifetime_days;
    if (dto.redemption_limit !== undefined)
      data.redemptionLimit = dto.redemption_limit;
    if (dto.redemption_value !== undefined)
      data.redemptionValue = dto.redemption_value ?? null;
    if (dto.description_for_client !== undefined)
      data.descriptionForClient = dto.description_for_client;

    const updated = await this.prisma.loyaltyGroup.update({
      where: { id },
      data,
      include: includeCount,
    });
    const result = this.toDto(updated);
    await this.actionLog.record({
      actorId,
      action: 'group.update',
      targetType: TARGET_TYPE,
      targetId: id,
      valueBefore: this.toDto(existing),
      valueAfter: result,
    });
    return result;
  }

  async remove(actorId: string, id: string): Promise<void> {
    const existing = await this.prisma.loyaltyGroup.findUnique({
      where: { id },
      include: includeCount,
    });
    if (!existing) throw new NotFoundException('Группа не найдена');

    // Nullify clients in this group before deletion
    await this.prisma.clientLoyalty.updateMany({
      where: { groupId: id },
      data: { groupId: null },
    });
    await this.prisma.loyaltyGroup.delete({ where: { id } });
    await this.actionLog.record({
      actorId,
      action: 'group.delete',
      targetType: TARGET_TYPE,
      targetId: id,
      valueBefore: this.toDto(existing),
      valueAfter: null,
    });
  }

  private toDto(group: GroupWithCount): LoyaltyGroupResponseDto {
    return {
      id: group.id,
      name: group.name,
      cashback_pct: group.cashbackPct.toNumber(),
      bonus_lifetime_days: group.bonusLifetimeDays,
      redemption_limit: group.redemptionLimit,
      redemption_value: group.redemptionValue?.toNumber() ?? null,
      description_for_client: group.descriptionForClient,
      sort_order: group.sortOrder,
      clients_count: group._count.clients,
    };
  }
}
