import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

const EXPORT_TYPES = [
  'clients',
  'balances',
  'transactions',
  'action-log',
  'push-history',
  'message-log',
] as const;
type ExportType = (typeof EXPORT_TYPES)[number];

type CellValue = string | number | null | undefined | Date | boolean;

interface RawExport {
  headers: string[];
  rows: CellValue[][];
  filename: string;
}

function toCsv(headers: string[], rows: CellValue[][]): string {
  const escape = (v: CellValue): string => {
    if (v === null || v === undefined) return '';
    const s = v instanceof Date ? v.toISOString() : String(v);
    if (s.includes(',') || s.includes('"') || s.includes('\n'))
      return `"${s.replace(/"/g, '""')}"`;
    return s;
  };
  return [headers.join(','), ...rows.map((r) => r.map(escape).join(','))].join(
    '\n',
  );
}

function toObjects(
  headers: string[],
  rows: CellValue[][],
): Record<string, CellValue>[] {
  return rows.map((row) =>
    Object.fromEntries(headers.map((h, i) => [h, row[i] ?? null])),
  );
}

@Injectable()
export class ExportsService {
  constructor(private prisma: PrismaService) {}

  async export(
    type: string,
    period?: string,
  ): Promise<{ csv: string; filename: string }> {
    const raw = await this.getRaw(type, period);
    return { csv: toCsv(raw.headers, raw.rows), filename: raw.filename };
  }

  async exportJson(
    type: string,
    period?: string,
  ): Promise<{ data: Record<string, CellValue>[]; filename: string }> {
    const raw = await this.getRaw(type, period);
    const jsonFilename = raw.filename.replace(/\.csv$/, '.json');
    return { data: toObjects(raw.headers, raw.rows), filename: jsonFilename };
  }

  private async getRaw(type: string, period?: string): Promise<RawExport> {
    if (!EXPORT_TYPES.includes(type as ExportType)) {
      throw new BadRequestException(`Неизвестный тип экспорта: ${type}`);
    }

    const { dateFrom, dateTo } = this.resolvePeriod(period);
    const dateFilter =
      dateFrom || dateTo ? { createdAt: { gte: dateFrom, lte: dateTo } } : {};

    switch (type as ExportType) {
      case 'clients':
        return this.rawClients();
      case 'balances':
        return this.rawBalances();
      case 'transactions':
        return this.rawTransactions(dateFilter);
      case 'action-log':
        return this.rawActionLog(dateFilter);
      case 'push-history':
        return this.rawPushHistory(dateFilter);
      case 'message-log':
        return this.rawMessageLog(dateFilter);
    }
  }

  private async rawClients(): Promise<RawExport> {
    const rows = await this.prisma.user.findMany({
      where: { role: 'client' },
      include: { clientLoyalty: { include: { group: true } } },
      orderBy: { name: 'asc' },
    });
    return {
      headers: ['id', 'name', 'phone', 'email', 'group', 'balance', 'created_at'],
      rows: rows.map((u) => [
        u.id,
        u.name,
        u.phone,
        u.email,
        u.clientLoyalty?.group?.name ?? '',
        u.clientLoyalty?.balance ?? 0,
        u.createdAt,
      ]),
      filename: 'clients.csv',
    };
  }

  private async rawBalances(): Promise<RawExport> {
    const rows = await this.prisma.clientLoyalty.findMany({
      include: { user: true, group: true },
      orderBy: { balance: 'desc' },
    });
    return {
      headers: [
        'client_id', 'name', 'phone', 'group',
        'balance', 'lifetime_earned', 'lifetime_spent', 'lifetime_burned',
      ],
      rows: rows.map((l) => [
        l.userId,
        l.user.name,
        l.user.phone,
        l.group?.name ?? '',
        l.balance,
        l.lifetimeEarned,
        l.lifetimeSpent,
        l.lifetimeBurned,
      ]),
      filename: 'balances.csv',
    };
  }

  private async rawTransactions(dateFilter: object): Promise<RawExport> {
    const rows = await this.prisma.bonusTransaction.findMany({
      where: dateFilter,
      include: { client: true, location: true, performedBy: true },
      orderBy: { createdAt: 'desc' },
    });
    return {
      headers: [
        'id', 'client_name', 'type', 'direction', 'amount',
        'balance_after', 'purchase_amount', 'location', 'performed_by', 'created_at',
      ],
      rows: rows.map((t) => [
        t.id,
        t.client.name,
        t.type,
        t.direction,
        t.amount,
        t.balanceAfter,
        t.purchaseAmount ? Number(t.purchaseAmount) : '',
        t.location?.name ?? '',
        t.performedBy?.name ?? '',
        t.createdAt,
      ]),
      filename: 'transactions.csv',
    };
  }

  private async rawActionLog(dateFilter: object): Promise<RawExport> {
    const rows = await this.prisma.actionLog.findMany({
      where: dateFilter,
      include: { actor: true },
      orderBy: { createdAt: 'desc' },
    });
    return {
      headers: [
        'id', 'actor_name', 'actor_role', 'action',
        'target_type', 'target_id', 'created_at',
      ],
      rows: rows.map((r) => [
        r.id,
        r.actor.name,
        r.actor.role,
        r.action,
        r.targetType,
        r.targetId ?? '',
        r.createdAt,
      ]),
      filename: 'action-log.csv',
    };
  }

  private async rawPushHistory(dateFilter: object): Promise<RawExport> {
    const rows = await this.prisma.pushCampaign.findMany({
      where: dateFilter,
      include: { sentBy: true, audienceGroup: true },
      orderBy: { createdAt: 'desc' },
    });
    return {
      headers: [
        'id', 'body', 'audience_type', 'audience_group',
        'sent_count', 'error_count', 'sent_by', 'created_at',
      ],
      rows: rows.map((r) => [
        r.id,
        r.body,
        r.audienceType,
        r.audienceGroup?.name ?? '',
        r.sentCount,
        r.errorCount,
        r.sentBy?.name ?? '',
        r.createdAt,
      ]),
      filename: 'push-history.csv',
    };
  }

  private async rawMessageLog(dateFilter: object): Promise<RawExport> {
    const rows = await this.prisma.serviceMessage.findMany({
      where: dateFilter,
      orderBy: { createdAt: 'desc' },
    });
    return {
      headers: [
        'id', 'channel', 'type', 'recipient_name',
        'recipient_address', 'status', 'error_code', 'created_at', 'delivered_at',
      ],
      rows: rows.map((r) => [
        r.id,
        r.channel,
        r.type,
        r.recipientName ?? '',
        r.recipientAddress,
        r.status,
        r.errorCode ?? '',
        r.createdAt,
        r.deliveredAt ?? '',
      ]),
      filename: 'message-log.csv',
    };
  }

  private resolvePeriod(period?: string): { dateFrom?: Date; dateTo?: Date } {
    if (!period) return {};
    const now = new Date();
    const days =
      period === '7d' ? 7 : period === '30d' ? 30 : period === '90d' ? 90 : null;
    if (!days) return {};
    const from = new Date(now);
    from.setDate(from.getDate() - days);
    from.setHours(0, 0, 0, 0);
    return { dateFrom: from, dateTo: now };
  }
}
