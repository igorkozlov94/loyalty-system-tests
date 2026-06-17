import { Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { BonusTransactionType, Prisma, Role, User } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { CashierService } from '../cashier/cashier.service';
import {
  TransactionDetailDto,
  TransactionDto,
} from '../cashier/dto/transaction.dto';
import { PrismaService } from '../prisma/prisma.service';
import { UsersService } from '../users/users.service';
import { MeQrResponseDto } from './dto/me-qr-response.dto';
import { MeResponseDto } from './dto/me-response.dto';
import { MeTransactionsQueryDto } from './dto/me-transactions-query.dto';
import { UpdateMeDto } from './dto/update-me.dto';

const DEFAULT_PER_PAGE = 20;

type UserWithRelations = User & {
  clientLoyalty?: {
    group: { name: string; cashbackPct: unknown } | null;
    balance: number;
  } | null;
  location?: { name: string } | null;
};

@Injectable()
export class ProfileService {
  private readonly qrTokenTtlSeconds: number;

  constructor(
    private prisma: PrismaService,
    private users: UsersService,
    private config: ConfigService,
    private cashierService: CashierService,
  ) {
    this.qrTokenTtlSeconds = Number(
      this.config.get('QR_TOKEN_TTL_SECONDS', 300),
    );
  }

  async getMe(userId: string): Promise<MeResponseDto> {
    const user = await this.users.findById(userId);
    if (!user) throw new NotFoundException('Пользователь не найден');
    return this.toMeResponse(user);
  }

  async updateMe(userId: string, dto: UpdateMeDto): Promise<MeResponseDto> {
    const user = await this.users.findById(userId);
    if (!user) throw new NotFoundException('Пользователь не найден');

    const data: Record<string, unknown> = {};
    if (user.role === Role.client) {
      if (dto.email !== undefined) data.email = dto.email;
      if (dto.push_enabled !== undefined) data.pushEnabled = dto.push_enabled;
    } else {
      if (dto.push_token !== undefined) data.pushToken = dto.push_token;
    }

    const updated = await this.prisma.user.update({
      where: { id: userId },
      include: { clientLoyalty: { include: { group: true } }, location: true },
      data,
    });

    return this.toMeResponse(updated);
  }

  async getQr(userId: string): Promise<MeQrResponseDto> {
    let user = await this.users.findById(userId);
    if (!user) throw new NotFoundException('Пользователь не найден');

    const ttlMs = this.qrTokenTtlSeconds * 1000;
    const isExpired =
      !user.qrToken ||
      !user.qrUpdatedAt ||
      Date.now() - user.qrUpdatedAt.getTime() >= ttlMs;

    if (isExpired) {
      const qrUpdatedAt = new Date();
      await this.prisma.user.update({
        where: { id: userId },
        data: { qrToken: randomUUID(), qrUpdatedAt },
      });
      user = await this.users.findById(userId);
      if (!user) throw new NotFoundException('Пользователь не найден');
    }

    return {
      qr_token: user.qrToken!,
      expires_at: new Date(user.qrUpdatedAt!.getTime() + ttlMs).toISOString(),
      display_name: user.name,
      group_name: user.clientLoyalty?.group?.name ?? null,
    };
  }

  async getMyTransactions(
    userId: string,
    query: MeTransactionsQueryDto,
  ): Promise<{
    data: TransactionDto[];
    summary: { total_earned: number; total_spent: number };
    pagination: object;
  }> {
    const page = query.page ?? 1;
    const perPage = query.per_page ?? DEFAULT_PER_PAGE;

    const where: Prisma.BonusTransactionWhereInput = { clientId: userId };
    if (query.type) where.type = query.type as BonusTransactionType;

    const [total, transactions, loyalty] = await Promise.all([
      this.prisma.bonusTransaction.count({ where }),
      this.prisma.bonusTransaction.findMany({
        where,
        include: { location: true, performedBy: true },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * perPage,
        take: perPage,
      }),
      this.prisma.clientLoyalty.findUnique({ where: { userId } }),
    ]);

    return {
      data: transactions.map((tx) => this.cashierService.toTxDto(tx)),
      summary: {
        total_earned: loyalty?.lifetimeEarned ?? 0,
        total_spent: loyalty?.lifetimeSpent ?? 0,
      },
      pagination: {
        page,
        per_page: perPage,
        total,
        total_pages: Math.max(1, Math.ceil(total / perPage)),
      },
    };
  }

  async getMyTransaction(
    userId: string,
    txId: string,
  ): Promise<TransactionDetailDto> {
    const tx = await this.prisma.bonusTransaction.findFirst({
      where: { id: txId, clientId: userId },
      include: { location: true, performedBy: true },
    });
    if (!tx) throw new NotFoundException('Транзакция не найдена');
    return {
      ...this.cashierService.toTxDto(tx),
      expires_at: tx.expiresAt,
    };
  }

  private async toMeResponse(user: UserWithRelations): Promise<MeResponseDto> {
    const loyalty = user.clientLoyalty;
    let burning_soon: { amount: number; expires_at: string } | null = null;

    if (loyalty && user.role === Role.client) {
      const rules = await this.prisma.loyaltyRules.findFirst();
      const burnNotifyDays = rules?.burnNotifyDays ?? 7;
      burning_soon = await this.cashierService.buildBurningSoon(
        user.id,
        burnNotifyDays,
      );
    }

    return {
      id: user.id,
      role: user.role,
      name: user.name,
      phone: user.phone,
      email: user.email,
      balance: loyalty?.balance ?? null,
      group_name: loyalty?.group?.name ?? null,
      cashback_pct:
        loyalty?.group?.cashbackPct != null
          ? Number(loyalty.group.cashbackPct)
          : null,
      burning_soon,
      location_name: user.location?.name ?? null,
    };
  }
}
