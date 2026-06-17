import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  BonusTransaction,
  ClientLoyalty,
  Location,
  LoyaltyGroup,
  LoyaltyRules,
  RedemptionLimit,
  User,
} from '@prisma/client';
import { ActionLogService } from '../action-log/action-log.service';
import { PrismaService } from '../prisma/prisma.service';
import { ClientProfileDto } from './dto/client-profile.dto';
import { EarnResultDto } from './dto/earn-result.dto';
import { EarnDto } from './dto/earn.dto';
import { SpendResultDto } from './dto/spend-result.dto';
import { SpendDto } from './dto/spend.dto';
import { TransactionDto } from './dto/transaction.dto';
import { ClientLookupDto } from './dto/client-lookup.dto';

type TxWithRelations = BonusTransaction & {
  location: Location | null;
  performedBy: User | null;
};

type ClientWithLoyalty = User & {
  clientLoyalty:
    | (ClientLoyalty & {
        group:
          | (LoyaltyGroup & { redemptionValue: { toNumber(): number } | null })
          | null;
      })
    | null;
};

const addDays = (date: Date, days: number): Date => {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
};

@Injectable()
export class CashierService {
  constructor(
    private prisma: PrismaService,
    private actionLog: ActionLogService,
  ) {}

  async lookup(dto: ClientLookupDto): Promise<ClientProfileDto> {
    if (!dto.qr_token && !dto.phone) {
      throw new BadRequestException('Укажите qr_token или phone');
    }

    const user = await this.prisma.user.findFirst({
      where: {
        role: 'client',
        isActive: true,
        ...(dto.qr_token ? { qrToken: dto.qr_token } : { phone: dto.phone }),
      },
      include: { clientLoyalty: { include: { group: true } } },
    });
    if (!user) throw new NotFoundException('Клиент не найден');

    const rules = await this.getOrCreateLoyaltyRecord(user);
    return this.toClientProfile(user, rules.globalRules, rules.burnNotifyDays);
  }

  async earn(actorId: string, dto: EarnDto): Promise<EarnResultDto> {
    const {
      user,
      loyalty,
      effectiveCashbackPct,
      effectiveBonusLifetimeDays,
      actor,
    } = await this.resolveClientContext(actorId, dto.client_id);

    const bonusEarned = Math.floor(
      (dto.purchase_amount * effectiveCashbackPct) / 100,
    );
    const newBalance = loyalty.balance + bonusEarned;
    const expiresAt = addDays(new Date(), effectiveBonusLifetimeDays);

    const [tx] = await this.prisma.$transaction([
      this.prisma.bonusTransaction.create({
        data: {
          clientId: user.id,
          type: 'earn',
          direction: 'credit',
          amount: bonusEarned,
          balanceAfter: newBalance,
          purchaseAmount: dto.purchase_amount,
          locationId: actor.locationId ?? undefined,
          performedById: actorId,
          expiresAt,
        },
        include: { location: true, performedBy: true },
      }),
      this.prisma.clientLoyalty.update({
        where: { userId: dto.client_id },
        data: {
          balance: newBalance,
          lifetimeEarned: { increment: bonusEarned },
        },
      }),
    ]);

    await this.actionLog.record({
      actorId,
      action: 'bonus.earn',
      targetType: 'client',
      targetId: dto.client_id,
      valueAfter: { amount: bonusEarned, purchase_amount: dto.purchase_amount },
    });

    return {
      transaction: this.toTxDto(tx),
      bonuses_earned: bonusEarned,
      new_balance: newBalance,
    };
  }

  async spend(actorId: string, dto: SpendDto): Promise<SpendResultDto> {
    const { user, loyalty, actor } = await this.resolveClientContext(
      actorId,
      dto.client_id,
    );

    if (loyalty.balance < dto.amount_to_spend) {
      throw new BadRequestException('Недостаточно бонусов на счёте');
    }

    const group = loyalty.group;
    if (group) {
      const limit = group.redemptionLimit;
      if (limit === RedemptionLimit.percent && group.redemptionValue != null) {
        const maxSpend = Math.floor(
          (dto.purchase_amount * group.redemptionValue.toNumber()) / 100,
        );
        if (dto.amount_to_spend > maxSpend) {
          throw new BadRequestException(
            `Нельзя списать более ${maxSpend} бонусов (${group.redemptionValue.toNumber()}% от суммы покупки)`,
          );
        }
      } else if (
        limit === RedemptionLimit.fixed &&
        group.redemptionValue != null
      ) {
        if (dto.amount_to_spend > group.redemptionValue.toNumber()) {
          throw new BadRequestException(
            `Нельзя списать более ${group.redemptionValue.toNumber()} бонусов за одну покупку`,
          );
        }
      }
    }

    const newBalance = loyalty.balance - dto.amount_to_spend;

    const [tx] = await this.prisma.$transaction([
      this.prisma.bonusTransaction.create({
        data: {
          clientId: user.id,
          type: 'spend',
          direction: 'debit',
          amount: dto.amount_to_spend,
          balanceAfter: newBalance,
          purchaseAmount: dto.purchase_amount,
          locationId: actor.locationId ?? undefined,
          performedById: actorId,
        },
        include: { location: true, performedBy: true },
      }),
      this.prisma.clientLoyalty.update({
        where: { userId: dto.client_id },
        data: {
          balance: newBalance,
          lifetimeSpent: { increment: dto.amount_to_spend },
        },
      }),
    ]);

    await this.actionLog.record({
      actorId,
      action: 'bonus.spend',
      targetType: 'client',
      targetId: dto.client_id,
      valueAfter: {
        amount: dto.amount_to_spend,
        purchase_amount: dto.purchase_amount,
      },
    });

    return {
      transaction: this.toTxDto(tx),
      bonuses_spent: dto.amount_to_spend,
      new_balance: newBalance,
      discount_to_apply: dto.amount_to_spend,
    };
  }

  /** Ensure ClientLoyalty exists, return effective rules. */
  private async getOrCreateLoyaltyRecord(
    user: User & {
      clientLoyalty: (ClientLoyalty & { group: LoyaltyGroup | null }) | null;
    },
  ) {
    if (!user.clientLoyalty) {
      await this.prisma.clientLoyalty.create({ data: { userId: user.id } });
      user = await this.prisma.user.findUniqueOrThrow({
        where: { id: user.id },
        include: { clientLoyalty: { include: { group: true } } },
      });
    }
    const globalRules =
      (await this.prisma.loyaltyRules.findFirst()) ??
      (await this.prisma.loyaltyRules.create({ data: {} }));
    return { globalRules, burnNotifyDays: globalRules.burnNotifyDays };
  }

  private async resolveClientContext(actorId: string, clientId: string) {
    const actor = await this.prisma.user.findUnique({ where: { id: actorId } });
    if (!actor) throw new NotFoundException('Исполнитель не найден');

    const user = await this.prisma.user.findUnique({
      where: { id: clientId, role: 'client' },
      include: { clientLoyalty: { include: { group: true } } },
    });
    if (!user) throw new NotFoundException('Клиент не найден');

    let loyalty = user.clientLoyalty;
    if (!loyalty) {
      loyalty = await this.prisma.clientLoyalty.create({
        data: { userId: clientId },
        include: { group: true },
      });
    }

    const group = loyalty.group;
    const globalRules =
      (await this.prisma.loyaltyRules.findFirst()) ??
      (await this.prisma.loyaltyRules.create({ data: {} }));

    const effectiveCashbackPct = group
      ? group.cashbackPct.toNumber()
      : globalRules.cashbackPct.toNumber();
    const effectiveBonusLifetimeDays = group
      ? group.bonusLifetimeDays
      : globalRules.bonusLifetimeDays;

    return {
      user,
      loyalty,
      effectiveCashbackPct,
      effectiveBonusLifetimeDays,
      actor,
    };
  }

  async buildBurningSoon(clientId: string, burnNotifyDays: number) {
    const now = new Date();
    const cutoff = addDays(now, burnNotifyDays);

    // All earn txs ordered by expiresAt ASC for FIFO walk (ТЗ §10.2)
    const earns = await this.prisma.bonusTransaction.findMany({
      where: { clientId, type: 'earn', direction: 'credit', expiresAt: { not: null } },
      orderBy: { expiresAt: 'asc' },
      select: { amount: true, expiresAt: true },
    });

    const debitsAgg = await this.prisma.bonusTransaction.aggregate({
      where: { clientId, direction: 'debit' },
      _sum: { amount: true },
    });
    let debits = debitsAgg._sum.amount ?? 0;

    const soon: { amount: number; expiresAt: Date }[] = [];
    for (const earn of earns) {
      const remaining = Math.max(0, earn.amount - debits);
      debits = Math.max(0, debits - earn.amount);
      if (remaining > 0 && earn.expiresAt! >= now && earn.expiresAt! <= cutoff) {
        soon.push({ amount: remaining, expiresAt: earn.expiresAt! });
      }
    }

    if (!soon.length) return null;

    const amount = soon.reduce((s, e) => s + e.amount, 0);
    const expires_at = soon
      .sort((a, b) => a.expiresAt.getTime() - b.expiresAt.getTime())[0]
      .expiresAt.toISOString()
      .split('T')[0];

    return { amount, expires_at };
  }

  async getLastOperationAt(clientId: string): Promise<Date | null> {
    const tx = await this.prisma.bonusTransaction.findFirst({
      where: { clientId },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true },
    });
    return tx?.createdAt ?? null;
  }

  private async toClientProfile(
    user: ClientWithLoyalty,
    globalRules: LoyaltyRules,
    burnNotifyDays: number,
  ): Promise<ClientProfileDto> {
    const loyalty = user.clientLoyalty;
    const group = loyalty?.group ?? null;
    const balance = loyalty?.balance ?? 0;

    const cashbackPct = group
      ? group.cashbackPct.toNumber()
      : globalRules.cashbackPct.toNumber();
    const bonusLifetimeDays = group
      ? group.bonusLifetimeDays
      : globalRules.bonusLifetimeDays;

    const burning_soon = loyalty
      ? await this.buildBurningSoon(user.id, burnNotifyDays)
      : null;
    const last_operation_at = loyalty
      ? await this.getLastOperationAt(user.id)
      : null;

    return {
      id: user.id,
      name: user.name,
      phone: user.phone,
      email: user.email,
      group_name: group?.name ?? null,
      balance,
      burning_soon,
      last_operation_at,
      created_at: user.createdAt,
      cashback_pct: cashbackPct,
      bonus_lifetime_days: bonusLifetimeDays,
      redemption_limit_label: this.buildRedemptionLabel(
        group?.redemptionLimit ?? globalRules.redemptionLimit,
        group?.redemptionValue?.toNumber() ??
          globalRules.redemptionValue?.toNumber() ??
          null,
      ),
    };
  }

  private buildRedemptionLabel(
    limit: RedemptionLimit,
    value: number | null,
  ): string {
    if (limit === RedemptionLimit.none) return 'Без ограничений';
    if (limit === RedemptionLimit.percent && value != null)
      return `До ${value}% от покупки`;
    if (limit === RedemptionLimit.fixed && value != null)
      return `До ${value} бонусов за покупку`;
    return 'Без ограничений';
  }

  toTxDto(tx: TxWithRelations): TransactionDto {
    return {
      id: tx.id,
      type: tx.type,
      direction: tx.direction,
      amount: tx.amount,
      balance_after: tx.balanceAfter,
      purchase_amount: tx.purchaseAmount ? Number(tx.purchaseAmount) : null,
      location_name: tx.location?.name ?? null,
      performed_by_name: tx.performedBy?.name ?? null,
      comment: tx.comment,
      created_at: tx.createdAt,
    };
  }
}
