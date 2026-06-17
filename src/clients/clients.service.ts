import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  BonusTransactionDirection,
  BonusTransactionType,
  ClientLoyalty,
  LoyaltyGroup,
  LoyaltyRules,
  Prisma,
  User,
} from '@prisma/client';
import { PrismaClientKnownRequestError } from '@prisma/client/runtime/library';
import { ActionLogService } from '../action-log/action-log.service';
import { CashierService } from '../cashier/cashier.service';
import { TransactionDto } from '../cashier/dto/transaction.dto';
import { ClientProfileDto } from '../cashier/dto/client-profile.dto';
import { PrismaService } from '../prisma/prisma.service';
import { AdjustmentDto } from './dto/adjustment.dto';
import { ClientsQueryDto } from './dto/clients-query.dto';
import { CreateClientDto } from './dto/create-client.dto';
import { UpdateClientDto } from './dto/update-client.dto';
import { UpdateClientGroupDto } from './dto/update-client-group.dto';

const DEFAULT_PER_PAGE = 20;

type ClientWithLoyalty = User & {
  clientLoyalty:
    | (ClientLoyalty & {
        group:
          | (LoyaltyGroup & { redemptionValue: { toNumber(): number } | null })
          | null;
      })
    | null;
};

@Injectable()
export class ClientsService {
  constructor(
    private prisma: PrismaService,
    private actionLog: ActionLogService,
    private cashierService: CashierService,
  ) {}

  async list(query: ClientsQueryDto) {
    const page = query.page ?? 1;
    const perPage = query.per_page ?? DEFAULT_PER_PAGE;

    const where: Prisma.UserWhereInput = {
      role: 'client',
    };
    if (query.q) {
      where.OR = [
        { name: { contains: query.q, mode: 'insensitive' } },
        { phone: { contains: query.q } },
        { email: { contains: query.q, mode: 'insensitive' } },
      ];
    }
    if (query.group_id) {
      where.clientLoyalty = { groupId: query.group_id };
    }

    const [total, users] = await Promise.all([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        include: { clientLoyalty: { include: { group: true } } },
        orderBy: { name: 'asc' },
        skip: (page - 1) * perPage,
        take: perPage,
      }),
    ]);

    const globalRules = await this.getGlobalRules();

    const data = await Promise.all(
      users.map((u) => this.toClientProfile(u, globalRules)),
    );

    return {
      data,
      pagination: {
        page,
        per_page: perPage,
        total,
        total_pages: Math.max(1, Math.ceil(total / perPage)),
      },
    };
  }

  async create(
    actorId: string,
    dto: CreateClientDto,
  ): Promise<ClientProfileDto> {
    if (!dto.phone && !dto.email) {
      throw new BadRequestException('Укажите phone или email');
    }

    try {
      const user = await this.prisma.user.create({
        data: {
          role: 'client',
          name: dto.name,
          phone: dto.phone,
          email: dto.email,
          clientLoyalty: {
            create: { groupId: dto.group_id ?? undefined },
          },
        },
        include: { clientLoyalty: { include: { group: true } } },
      });

      await this.actionLog.record({
        actorId,
        action: 'client.create',
        targetType: 'client',
        targetId: user.id,
        valueAfter: { name: dto.name },
      });

      const globalRules = await this.getGlobalRules();
      return this.toClientProfile(user, globalRules);
    } catch (err) {
      if (
        err instanceof PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw new ConflictException(
          'Клиент с таким телефоном или email уже существует',
        );
      }
      throw err;
    }
  }

  async findOne(id: string): Promise<ClientProfileDto> {
    const user = await this.prisma.user.findUnique({
      where: { id, role: 'client' },
      include: { clientLoyalty: { include: { group: true } } },
    });
    if (!user) throw new NotFoundException('Клиент не найден');
    const globalRules = await this.getGlobalRules();
    return this.toClientProfile(user, globalRules);
  }

  async update(
    actorId: string,
    id: string,
    dto: UpdateClientDto,
  ): Promise<ClientProfileDto> {
    const existing = await this.prisma.user.findUnique({
      where: { id, role: 'client' },
    });
    if (!existing) throw new NotFoundException('Клиент не найден');

    try {
      const user = await this.prisma.user.update({
        where: { id },
        data: {
          ...(dto.name !== undefined && { name: dto.name }),
          ...(dto.phone !== undefined && { phone: dto.phone }),
          ...(dto.email !== undefined && { email: dto.email }),
        },
        include: { clientLoyalty: { include: { group: true } } },
      });

      await this.actionLog.record({
        actorId,
        action: 'client.update',
        targetType: 'client',
        targetId: id,
        valueBefore: {
          name: existing.name,
          phone: existing.phone,
          email: existing.email,
        },
        valueAfter: { name: user.name, phone: user.phone, email: user.email },
      });

      const globalRules = await this.getGlobalRules();
      return this.toClientProfile(user, globalRules);
    } catch (err) {
      if (
        err instanceof PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw new ConflictException('Такой телефон или email уже занят');
      }
      throw err;
    }
  }

  async updateGroup(
    actorId: string,
    id: string,
    dto: UpdateClientGroupDto,
  ): Promise<ClientProfileDto> {
    const existing = await this.prisma.user.findUnique({
      where: { id, role: 'client' },
      include: { clientLoyalty: { include: { group: true } } },
    });
    if (!existing) throw new NotFoundException('Клиент не найден');

    if (dto.group_id) {
      const groupExists = await this.prisma.loyaltyGroup.findUnique({
        where: { id: dto.group_id },
      });
      if (!groupExists) throw new NotFoundException('Группа не найдена');
    }

    const loyalty = existing.clientLoyalty;
    if (loyalty) {
      await this.prisma.clientLoyalty.update({
        where: { userId: id },
        data: {
          groupId: dto.group_id ?? null,
          groupChangedAt: new Date(),
          groupChangedBy: actorId,
        },
      });
    } else {
      await this.prisma.clientLoyalty.create({
        data: {
          userId: id,
          groupId: dto.group_id ?? undefined,
          groupChangedAt: new Date(),
          groupChangedBy: actorId,
        },
      });
    }

    await this.actionLog.record({
      actorId,
      action: 'client.group_change',
      targetType: 'client',
      targetId: id,
      valueBefore: { group_id: existing.clientLoyalty?.groupId ?? null },
      valueAfter: { group_id: dto.group_id ?? null },
    });

    return this.findOne(id);
  }

  async adjustment(
    actorId: string,
    clientId: string,
    dto: AdjustmentDto,
  ): Promise<TransactionDto> {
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

    const delta =
      dto.direction === BonusTransactionDirection.credit
        ? dto.amount
        : -dto.amount;

    const newBalance = loyalty.balance + delta;
    if (newBalance < 0) {
      throw new BadRequestException('Недостаточно бонусов для списания');
    }

    const [tx] = await this.prisma.$transaction([
      this.prisma.bonusTransaction.create({
        data: {
          clientId,
          type: 'adjustment',
          direction: dto.direction,
          amount: dto.amount,
          balanceAfter: newBalance,
          performedById: actorId,
          comment: dto.comment,
        },
        include: { location: true, performedBy: true },
      }),
      this.prisma.clientLoyalty.update({
        where: { userId: clientId },
        data: { balance: newBalance },
      }),
    ]);

    await this.actionLog.record({
      actorId,
      action: 'bonus.adjustment',
      targetType: 'client',
      targetId: clientId,
      valueAfter: {
        direction: dto.direction,
        amount: dto.amount,
        comment: dto.comment,
      },
    });

    return this.cashierService.toTxDto(tx);
  }

  async listTransactions(
    clientId: string,
    type?: string,
  ): Promise<{ data: TransactionDto[] }> {
    const user = await this.prisma.user.findUnique({
      where: { id: clientId, role: 'client' },
    });
    if (!user) throw new NotFoundException('Клиент не найден');

    const where: Prisma.BonusTransactionWhereInput = { clientId };
    if (type) where.type = type as BonusTransactionType;

    const transactions = await this.prisma.bonusTransaction.findMany({
      where,
      include: { location: true, performedBy: true },
      orderBy: { createdAt: 'desc' },
    });

    return {
      data: transactions.map((tx) => this.cashierService.toTxDto(tx)),
    };
  }

  async listClientNotifications(clientId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: clientId, role: 'client' },
    });
    if (!user) throw new NotFoundException('Клиент не найден');

    const notifications = await this.prisma.notification.findMany({
      where: { userId: clientId },
      orderBy: { createdAt: 'desc' },
    });

    return {
      data: notifications.map((n) => ({
        id: n.id,
        body: n.body,
        is_auto: n.isAuto,
        is_read: n.isRead,
        created_at: n.createdAt,
      })),
    };
  }

  async listClientMessages(clientId: string) {
    const client = await this.prisma.user.findUnique({
      where: { id: clientId, role: 'client' },
      select: { phone: true, email: true },
    });
    if (!client) throw new NotFoundException('Клиент не найден');

    const addresses = [client.phone, client.email].filter(
      (v): v is string => !!v,
    );
    if (!addresses.length) return { data: [] };

    const messages = await this.prisma.serviceMessage.findMany({
      where: { recipientAddress: { in: addresses } },
      orderBy: { createdAt: 'desc' },
    });

    return {
      data: messages.map((m) => ({
        id: m.id,
        channel: m.channel,
        type: m.type,
        status: m.status,
        created_at: m.createdAt,
        delivered_at: m.deliveredAt,
      })),
    };
  }

  private async getGlobalRules(): Promise<LoyaltyRules> {
    return (
      (await this.prisma.loyaltyRules.findFirst()) ??
      (await this.prisma.loyaltyRules.create({ data: {} }))
    );
  }

  private async toClientProfile(
    user: ClientWithLoyalty,
    globalRules: LoyaltyRules,
  ): Promise<ClientProfileDto> {
    const loyalty = user.clientLoyalty;
    const group = loyalty?.group ?? null;
    const balance = loyalty?.balance ?? 0;
    const burnNotifyDays = globalRules.burnNotifyDays;

    const cashbackPct = group
      ? group.cashbackPct.toNumber()
      : globalRules.cashbackPct.toNumber();
    const bonusLifetimeDays = group
      ? group.bonusLifetimeDays
      : globalRules.bonusLifetimeDays;

    const burning_soon = loyalty
      ? await this.cashierService.buildBurningSoon(user.id, burnNotifyDays)
      : null;
    const last_operation_at = loyalty
      ? await this.cashierService.getLastOperationAt(user.id)
      : null;

    const redemptionLimit =
      group?.redemptionLimit ?? globalRules.redemptionLimit;
    const redemptionValue =
      group?.redemptionValue?.toNumber() ??
      globalRules.redemptionValue?.toNumber() ??
      null;

    const redemptionLabelMap: Record<string, string> = {
      none: 'Без ограничений',
    };
    let redemption_limit_label =
      redemptionLabelMap[redemptionLimit] ?? 'Без ограничений';
    if (redemptionLimit === 'percent' && redemptionValue != null) {
      redemption_limit_label = `До ${redemptionValue}% от покупки`;
    } else if (redemptionLimit === 'fixed' && redemptionValue != null) {
      redemption_limit_label = `До ${redemptionValue} бонусов за покупку`;
    }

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
      redemption_limit_label,
    };
  }
}
