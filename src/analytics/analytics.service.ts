import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AnalyticsQueryDto } from './dto/analytics-query.dto';

@Injectable()
export class AnalyticsService {
  constructor(private prisma: PrismaService) {}

  async getDashboard(query: AnalyticsQueryDto) {
    const { dateFrom, dateTo, label } = this.resolvePeriod(query);

    const txWhere = {
      ...(dateFrom || dateTo
        ? { createdAt: { gte: dateFrom, lte: dateTo } }
        : {}),
    };

    const [
      clients_total,
      clients_new,
      totalBalance,
      earnAgg,
      spendAgg,
      burnAgg,
      earnOpsCount,
      clientsByGroup,
      earnSpendByDay,
      opsBySeller,
      smsMessages,
      emailMessages,
    ] = await Promise.all([
      this.prisma.user.count({ where: { role: 'client' } }),
      this.prisma.user.count({
        where: {
          role: 'client',
          ...(dateFrom || dateTo
            ? { createdAt: { gte: dateFrom, lte: dateTo } }
            : {}),
        },
      }),
      this.prisma.clientLoyalty.aggregate({ _sum: { balance: true } }),
      this.prisma.bonusTransaction.aggregate({
        where: { type: 'earn', ...txWhere },
        _sum: { amount: true },
      }),
      this.prisma.bonusTransaction.aggregate({
        where: { type: 'spend', ...txWhere },
        _sum: { amount: true },
      }),
      this.prisma.bonusTransaction.aggregate({
        where: { type: 'burn', ...txWhere },
        _sum: { amount: true },
      }),
      this.prisma.bonusTransaction.count({
        where: { type: 'earn', ...txWhere },
      }),
      this.prisma.loyaltyGroup.findMany({
        select: {
          name: true,
          _count: { select: { clients: true } },
        },
        orderBy: { sortOrder: 'asc' },
      }),
      this.getEarnSpendByDay(dateFrom, dateTo),
      this.getOpsBySeller(dateFrom, dateTo),
      this.prisma.serviceMessage.aggregate({
        where: { channel: 'sms', ...txWhere },
        _count: { id: true },
      }),
      this.prisma.serviceMessage.aggregate({
        where: { channel: 'email', ...txWhere },
        _count: { id: true },
      }),
    ]);

    const [smsErrors, emailErrors, pushTotal, pushErrors] = await Promise.all([
      this.prisma.serviceMessage.count({
        where: { channel: 'sms', status: 'error', ...txWhere },
      }),
      this.prisma.serviceMessage.count({
        where: { channel: 'email', status: 'error', ...txWhere },
      }),
      this.prisma.pushCampaign.aggregate({
        where: txWhere,
        _sum: { sentCount: true },
      }),
      this.prisma.pushCampaign.aggregate({
        where: txWhere,
        _sum: { errorCount: true },
      }),
    ]);

    const activeClientIds = await this.prisma.bonusTransaction
      .findMany({
        where: txWhere,
        select: { clientId: true },
        distinct: ['clientId'],
      })
      .then((rows) => new Set(rows.map((r) => r.clientId)));

    const clients_active = activeClientIds.size;
    const clients_active_pct =
      clients_total > 0
        ? Math.round((clients_active / clients_total) * 10000) / 100
        : 0;

    const noGroupCount = await this.prisma.user.count({
      where: {
        role: 'client',
        clientLoyalty: { groupId: null },
      },
    });

    const clients_by_group = [
      ...clientsByGroup.map((g) => ({
        group_name: g.name,
        count: g._count.clients,
      })),
      { group_name: 'Без группы', count: noGroupCount },
    ];

    return {
      period_label: label,
      clients_total,
      clients_new,
      clients_active,
      clients_active_pct,
      bonuses_earned: earnAgg._sum.amount ?? 0,
      bonuses_earned_ops: earnOpsCount,
      bonuses_spent: spendAgg._sum.amount ?? 0,
      bonuses_burned: burnAgg._sum.amount ?? 0,
      total_balance: totalBalance._sum.balance ?? 0,
      clients_by_group,
      earn_spend_by_day: earnSpendByDay,
      ops_by_seller: opsBySeller,
      messages_summary: {
        sms_total: smsMessages._count.id,
        sms_errors: smsErrors,
        email_total: emailMessages._count.id,
        email_errors: emailErrors,
        push_total: pushTotal._sum.sentCount ?? 0,
        push_errors: pushErrors._sum.errorCount ?? 0,
      },
    };
  }

  private async getEarnSpendByDay(dateFrom?: Date, dateTo?: Date) {
    const rows = await this.prisma.bonusTransaction.findMany({
      where: {
        type: { in: ['earn', 'spend'] },
        ...(dateFrom || dateTo
          ? { createdAt: { gte: dateFrom, lte: dateTo } }
          : {}),
      },
      select: { type: true, amount: true, createdAt: true },
    });

    const map = new Map<string, { earned: number; spent: number }>();
    for (const row of rows) {
      const date = row.createdAt.toISOString().split('T')[0];
      const entry = map.get(date) ?? { earned: 0, spent: 0 };
      if (row.type === 'earn') entry.earned += row.amount;
      if (row.type === 'spend') entry.spent += row.amount;
      map.set(date, entry);
    }

    return [...map.entries()]
      .map(([date, v]) => ({ date, ...v }))
      .sort((a, b) => a.date.localeCompare(b.date));
  }

  private async getOpsBySeller(dateFrom?: Date, dateTo?: Date) {
    const rows = await this.prisma.bonusTransaction.findMany({
      where: {
        performedById: { not: null },
        type: { in: ['earn', 'spend'] },
        ...(dateFrom || dateTo
          ? { createdAt: { gte: dateFrom, lte: dateTo } }
          : {}),
      },
      include: { performedBy: { include: { location: true } } },
    });

    const map = new Map<
      string,
      {
        seller_name: string;
        location_name: string | null;
        earn_count: number;
        spend_count: number;
        total_bonuses: number;
      }
    >();

    for (const row of rows) {
      const id = row.performedById!;
      const entry = map.get(id) ?? {
        seller_name: row.performedBy!.name,
        location_name: row.performedBy?.location?.name ?? null,
        earn_count: 0,
        spend_count: 0,
        total_bonuses: 0,
      };
      if (row.type === 'earn') {
        entry.earn_count++;
        entry.total_bonuses += row.amount;
      }
      if (row.type === 'spend') entry.spend_count++;
      map.set(id, entry);
    }

    return [...map.values()].sort((a, b) => b.earn_count - a.earn_count);
  }

  private resolvePeriod(query: AnalyticsQueryDto): {
    dateFrom?: Date;
    dateTo?: Date;
    label: string;
  } {
    const now = new Date();
    const period = query.period ?? '30d';

    if (period === 'custom' && query.date_from && query.date_to) {
      const from = new Date(query.date_from);
      const to = new Date(query.date_to);
      to.setHours(23, 59, 59, 999);
      const fmt = (d: Date) =>
        `${d.getDate().toString().padStart(2, '0')}.${(d.getMonth() + 1).toString().padStart(2, '0')}`;
      return { dateFrom: from, dateTo: to, label: `${fmt(from)} — ${fmt(to)}` };
    }

    if (period === 'all') return { label: 'За всё время' };

    const days = period === '7d' ? 7 : period === '90d' ? 90 : 30;
    const from = new Date(now);
    from.setDate(from.getDate() - days);
    from.setHours(0, 0, 0, 0);
    const fmt = (d: Date) =>
      `${d.getDate().toString().padStart(2, '0')}.${(d.getMonth() + 1).toString().padStart(2, '0')}`;
    return { dateFrom: from, dateTo: now, label: `${fmt(from)} — ${fmt(now)}` };
  }
}
