import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { PushAudienceType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreatePushCampaignDto } from './dto/create-push-campaign.dto';

const PER_PAGE = 20;
const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
const EXPO_CHUNK_SIZE = 100;

@Injectable()
export class PushService {
  private readonly logger = new Logger(PushService.name);

  constructor(private prisma: PrismaService) {}

  async listCampaigns(page = 1) {
    const [total, campaigns] = await Promise.all([
      this.prisma.pushCampaign.count(),
      this.prisma.pushCampaign.findMany({
        include: { sentBy: true, audienceGroup: true },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * PER_PAGE,
        take: PER_PAGE,
      }),
    ]);

    return {
      data: campaigns.map((c) => ({
        id: c.id,
        body: c.body,
        audience_type: c.audienceType,
        audience_label: this.buildAudienceLabel(
          c.audienceType,
          c.sentCount,
          c.audienceGroup?.name,
        ),
        sent_count: c.sentCount,
        error_count: c.errorCount,
        sent_by_name: c.sentBy?.name ?? null,
        created_at: c.createdAt,
      })),
      pagination: {
        page,
        per_page: PER_PAGE,
        total,
        total_pages: Math.max(1, Math.ceil(total / PER_PAGE)),
      },
    };
  }

  async createCampaign(actorId: string, dto: CreatePushCampaignDto) {
    if (
      dto.audience_type === PushAudienceType.group &&
      !dto.audience_group_id
    ) {
      throw new BadRequestException(
        'audience_group_id обязателен для типа group',
      );
    }
    if (
      dto.audience_type === PushAudienceType.manual &&
      !dto.audience_user_ids?.length
    ) {
      throw new BadRequestException(
        'audience_user_ids обязателен для типа manual',
      );
    }

    const targetIds = await this.resolveTargetIds(dto);

    const campaign = await this.prisma.pushCampaign.create({
      data: {
        body: dto.body,
        audienceType: dto.audience_type,
        audienceGroupId: dto.audience_group_id ?? null,
        audienceUserIds: dto.audience_user_ids ?? [],
        sentById: actorId,
        sentCount: targetIds.length,
        errorCount: 0,
      },
      include: { sentBy: true, audienceGroup: true },
    });

    if (targetIds.length > 0) {
      await this.prisma.notification.createMany({
        data: targetIds.map((userId) => ({
          userId,
          campaignId: campaign.id,
          body: dto.body,
          isAuto: false,
        })),
        skipDuplicates: true,
      });

      // Отправляем реальные push через Expo
      const errorCount = await this.sendExpoPushes(targetIds, dto.body, campaign.id);
      if (errorCount > 0) {
        await this.prisma.pushCampaign.update({
          where: { id: campaign.id },
          data: { errorCount },
        });
        campaign.errorCount = errorCount;
      }
    }

    return {
      id: campaign.id,
      body: campaign.body,
      audience_type: campaign.audienceType,
      audience_label: this.buildAudienceLabel(
        campaign.audienceType,
        campaign.sentCount,
        campaign.audienceGroup?.name,
      ),
      sent_count: campaign.sentCount,
      error_count: campaign.errorCount,
      sent_by_name: campaign.sentBy?.name ?? null,
      created_at: campaign.createdAt,
    };
  }

  private async resolveTargetIds(
    dto: CreatePushCampaignDto,
  ): Promise<string[]> {
    if (dto.audience_type === PushAudienceType.all) {
      const users = await this.prisma.user.findMany({
        where: { role: 'client', pushEnabled: true },
        select: { id: true },
      });
      return users.map((u) => u.id);
    }

    if (dto.audience_type === PushAudienceType.group && dto.audience_group_id) {
      const exists = await this.prisma.loyaltyGroup.findUnique({
        where: { id: dto.audience_group_id },
      });
      if (!exists) throw new NotFoundException('Группа не найдена');

      const users = await this.prisma.user.findMany({
        where: {
          role: 'client',
          pushEnabled: true,
          clientLoyalty: { groupId: dto.audience_group_id },
        },
        select: { id: true },
      });
      return users.map((u) => u.id);
    }

    if (
      dto.audience_type === PushAudienceType.manual &&
      dto.audience_user_ids?.length
    ) {
      return dto.audience_user_ids;
    }

    return [];
  }

  private async sendExpoPushes(
    userIds: string[],
    body: string,
    campaignId: string,
  ): Promise<number> {
    const users = await this.prisma.user.findMany({
      where: { id: { in: userIds }, pushToken: { not: null } },
      select: { pushToken: true },
    });
    const tokens = users.map((u) => u.pushToken!).filter(Boolean);
    if (!tokens.length) return 0;

    let errorCount = 0;
    for (let i = 0; i < tokens.length; i += EXPO_CHUNK_SIZE) {
      const chunk = tokens.slice(i, i + EXPO_CHUNK_SIZE);
      const messages = chunk.map((token) => ({ to: token, body, data: { campaignId } }));
      try {
        const res = await fetch(EXPO_PUSH_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify(messages),
        });
        if (res.ok) {
          const json = (await res.json()) as { data: { status: string }[] };
          for (const ticket of json.data ?? []) {
            if (ticket.status === 'error') errorCount++;
          }
        } else {
          errorCount += chunk.length;
          this.logger.error(`Expo push batch failed: ${res.status}`);
        }
      } catch (err) {
        errorCount += chunk.length;
        this.logger.error(`Expo push request failed: ${(err as Error).message}`);
      }
    }
    return errorCount;
  }

  private buildAudienceLabel(
    type: PushAudienceType,
    count: number,
    groupName?: string | null,
  ): string {
    if (type === PushAudienceType.all) return 'Все пользователи';
    if (type === PushAudienceType.group && groupName) return groupName;
    if (type === PushAudienceType.manual) return `Выборка (${count} чел.)`;
    if (type === PushAudienceType.auto_burn) return 'Авто: сгорание бонусов';
    return 'Неизвестно';
  }

  async getMyNotifications(userId: string) {
    const notifications = await this.prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 50,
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

  async markNotificationsRead(
    userId: string,
    dto: { ids?: string[]; all?: boolean },
  ) {
    if (dto.all) {
      await this.prisma.notification.updateMany({
        where: { userId, isRead: false },
        data: { isRead: true },
      });
    } else if (dto.ids?.length) {
      await this.prisma.notification.updateMany({
        where: { userId, id: { in: dto.ids } },
        data: { isRead: true },
      });
    }
    return this.getMyNotifications(userId);
  }
}
