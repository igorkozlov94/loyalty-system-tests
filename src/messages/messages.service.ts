import { Injectable } from '@nestjs/common';
import { MessageChannel, MessageStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { MessagesQueryDto } from './dto/messages-query.dto';

const DEFAULT_PER_PAGE = 20;

@Injectable()
export class MessagesService {
  constructor(private prisma: PrismaService) {}

  async list(query: MessagesQueryDto) {
    const page = query.page ?? 1;
    const perPage = query.per_page ?? DEFAULT_PER_PAGE;

    const where: Prisma.ServiceMessageWhereInput = {};
    if (query.channel) where.channel = query.channel;
    if (query.status) where.status = query.status;

    const [total, messages, delivered, errors, pending] = await Promise.all([
      this.prisma.serviceMessage.count({ where }),
      this.prisma.serviceMessage.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * perPage,
        take: perPage,
      }),
      this.prisma.serviceMessage.count({
        where: { ...where, status: MessageStatus.delivered },
      }),
      this.prisma.serviceMessage.count({
        where: { ...where, status: MessageStatus.error },
      }),
      this.prisma.serviceMessage.count({
        where: { ...where, status: MessageStatus.pending },
      }),
    ]);

    return {
      data: messages.map((m) => ({
        id: m.id,
        channel: m.channel,
        type: m.type,
        recipient_name: m.recipientName,
        recipient_address: m.recipientAddress,
        status: m.status,
        error_code: m.errorCode,
        error_message: m.errorMessage,
        created_at: m.createdAt,
        delivered_at: m.deliveredAt,
      })),
      summary: {
        total,
        delivered,
        errors,
        pending,
        sms_total: await this.prisma.serviceMessage.count({
          where: { ...where, channel: MessageChannel.sms },
        }),
        email_total: await this.prisma.serviceMessage.count({
          where: { ...where, channel: MessageChannel.email },
        }),
      },
      pagination: {
        page,
        per_page: perPage,
        total,
        total_pages: Math.max(1, Math.ceil(total / perPage)),
      },
    };
  }
}
