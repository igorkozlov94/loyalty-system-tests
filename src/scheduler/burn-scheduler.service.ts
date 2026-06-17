import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class BurnSchedulerService {
  private readonly logger = new Logger(BurnSchedulerService.name);

  constructor(private prisma: PrismaService) {}

  /** Ежедневно в 03:00 — списывает просроченные бонусы (FIFO по ТЗ §10.2). */
  @Cron('0 3 * * *')
  async burnExpired(): Promise<void> {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // Клиенты, у которых есть просроченные начисления
    const expiredClients = await this.prisma.bonusTransaction.findMany({
      where: { type: 'earn', direction: 'credit', expiresAt: { lt: today } },
      distinct: ['clientId'],
      select: { clientId: true },
    });

    if (!expiredClients.length) return;

    let burned = 0;
    for (const { clientId } of expiredClients) {
      // Идемпотентность: не обрабатываем повторно сегодня
      const alreadyBurned = await this.prisma.bonusTransaction.findFirst({
        where: { clientId, type: 'burn', direction: 'debit', createdAt: { gte: today } },
      });
      if (alreadyBurned) continue;

      const loyalty = await this.prisma.clientLoyalty.findUnique({
        where: { userId: clientId },
      });
      if (!loyalty || loyalty.balance <= 0) continue;

      // FIFO-walk: расходы покрывают начисления начиная с ближайших к сгоранию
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

      let burnAmount = 0;
      for (const earn of earns) {
        const remaining = Math.max(0, earn.amount - debits);
        debits = Math.max(0, debits - earn.amount);
        if (remaining > 0 && earn.expiresAt! < today) {
          burnAmount += remaining;
        }
      }

      if (!burnAmount) continue;

      const newBalance = loyalty.balance - burnAmount;

      await this.prisma.$transaction([
        this.prisma.bonusTransaction.create({
          data: {
            clientId,
            type: 'burn',
            direction: 'debit',
            amount: burnAmount,
            balanceAfter: newBalance,
            comment: 'Сгорание бонусов по истечении срока действия',
          },
        }),
        this.prisma.clientLoyalty.update({
          where: { userId: clientId },
          data: {
            balance: newBalance,
            lifetimeBurned: { increment: burnAmount },
          },
        }),
      ]);

      await this.prisma.notification.create({
        data: {
          userId: clientId,
          body: `У вас сгорело ${burnAmount} бонусов`,
          isAuto: true,
        },
      });

      burned++;
    }

    if (burned) this.logger.log(`Burn job: FIFO списание у ${burned} клиентов`);
  }

  /** Ежедневно в 08:00 — отправляет предупреждения о скором сгорании. */
  @Cron('0 8 * * *')
  async notifyUpcomingBurn(): Promise<void> {
    const rules = await this.prisma.loyaltyRules.findFirst();
    const notifyDays = rules?.burnNotifyDays ?? 7;

    const notifyDate = new Date();
    notifyDate.setDate(notifyDate.getDate() + notifyDays);
    notifyDate.setHours(0, 0, 0, 0);
    const notifyDateEnd = new Date(notifyDate);
    notifyDateEnd.setHours(23, 59, 59, 999);

    // Клиенты, у которых бонусы сгорают ровно через notifyDays дней
    const upcoming = await this.prisma.bonusTransaction.groupBy({
      by: ['clientId'],
      where: {
        type: 'earn',
        direction: 'credit',
        expiresAt: { gte: notifyDate, lte: notifyDateEnd },
      },
      _sum: { amount: true },
    });

    for (const row of upcoming) {
      const amount = row._sum.amount ?? 0;
      if (!amount) continue;

      const loyalty = await this.prisma.clientLoyalty.findUnique({
        where: { userId: row.clientId },
        select: { balance: true },
      });
      if (!loyalty || loyalty.balance <= 0) continue;

      const burningSoon = Math.min(loyalty.balance, amount);

      // Проверяем — не отправляли ли уже сегодня
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const alreadySent = await this.prisma.notification.findFirst({
        where: {
          userId: row.clientId,
          isAuto: true,
          createdAt: { gte: today },
          body: { contains: 'сгорят' },
        },
      });
      if (alreadySent) continue;

      await this.prisma.notification.create({
        data: {
          userId: row.clientId,
          body: `Через ${notifyDays} дней сгорят ${burningSoon} бонусов. Успейте их потратить!`,
          isAuto: true,
        },
      });
    }
  }
}
