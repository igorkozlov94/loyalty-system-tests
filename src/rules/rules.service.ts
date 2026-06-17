import { Injectable } from '@nestjs/common';
import { LoyaltyRules, Prisma, User } from '@prisma/client';
import { ActionLogService } from '../action-log/action-log.service';
import { PrismaService } from '../prisma/prisma.service';
import { LoyaltyRulesResponseDto } from './dto/loyalty-rules-response.dto';
import { UpdateLoyaltyRulesDto } from './dto/update-loyalty-rules.dto';

const TARGET_TYPE = 'loyalty_rules';

type RulesWithUser = LoyaltyRules & { updatedByUser: User | null };

@Injectable()
export class RulesService {
  constructor(
    private prisma: PrismaService,
    private actionLog: ActionLogService,
  ) {}

  async get(): Promise<LoyaltyRulesResponseDto> {
    const rules = await this.getOrCreate();
    return this.toDto(rules);
  }

  async update(
    actorId: string,
    dto: UpdateLoyaltyRulesDto,
  ): Promise<LoyaltyRulesResponseDto> {
    const existing = await this.getOrCreate();

    const data: Prisma.LoyaltyRulesUncheckedUpdateInput = {
      cashbackPct: dto.cashback_pct,
      bonusLifetimeDays: dto.bonus_lifetime_days,
      redemptionLimit: dto.redemption_limit,
      redemptionValue: dto.redemption_value ?? null,
      burnNotifyDays: dto.burn_notify_days,
      descriptionForClient: dto.description_for_client,
      updatedBy: actorId,
    };

    const updated = await this.prisma.loyaltyRules.update({
      where: { id: existing.id },
      data,
      include: { updatedByUser: true },
    });

    const result = this.toDto(updated);
    await this.actionLog.record({
      actorId,
      action: 'rules.update',
      targetType: TARGET_TYPE,
      targetId: updated.id,
      valueBefore: this.toDto(existing),
      valueAfter: result,
    });
    return result;
  }

  private async getOrCreate(): Promise<RulesWithUser> {
    const existing = await this.prisma.loyaltyRules.findFirst({
      include: { updatedByUser: true },
    });
    if (existing) return existing;
    return this.prisma.loyaltyRules.create({
      data: {},
      include: { updatedByUser: true },
    });
  }

  private toDto(rules: RulesWithUser): LoyaltyRulesResponseDto {
    return {
      cashback_pct: rules.cashbackPct.toNumber(),
      bonus_lifetime_days: rules.bonusLifetimeDays,
      redemption_limit: rules.redemptionLimit,
      redemption_value: rules.redemptionValue?.toNumber() ?? null,
      burn_notify_days: rules.burnNotifyDays,
      description_for_client: rules.descriptionForClient,
      updated_at: rules.updatedAt,
      updated_by_name: rules.updatedByUser?.name ?? null,
    };
  }
}
