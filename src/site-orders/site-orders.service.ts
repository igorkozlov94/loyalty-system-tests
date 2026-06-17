import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, SiteOrder, SiteOrderStatus, User } from '@prisma/client';
import { ActionLogService } from '../action-log/action-log.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateSiteOrderResponseDto } from './dto/create-site-order-response.dto';
import { CreateSiteOrderDto } from './dto/create-site-order.dto';
import { SiteOrderQueryDto } from './dto/site-order-query.dto';
import { SiteOrderResponseDto } from './dto/site-order-response.dto';
import { UpdateSiteOrderStatusDto } from './dto/update-site-order-status.dto';

const TARGET_TYPE = 'site_order';

type SiteOrderWithAssignee = SiteOrder & { assignedToUser: User | null };

@Injectable()
export class SiteOrdersService {
  constructor(
    private prisma: PrismaService,
    private actionLog: ActionLogService,
  ) {}

  async create(dto: CreateSiteOrderDto): Promise<CreateSiteOrderResponseDto> {
    const order = await this.prisma.siteOrder.create({
      data: {
        clientName: dto.client_name,
        phone: dto.phone,
        productDescription: dto.product_description,
        desiredDate: dto.desired_date ? new Date(dto.desired_date) : undefined,
        comment: dto.comment,
      },
    });
    return {
      id: order.id,
      message: 'Заявка принята. Мы свяжемся с вами в ближайшее время.',
    };
  }

  async list(query: SiteOrderQueryDto): Promise<{
    data: SiteOrderResponseDto[];
    counts: Record<SiteOrderStatus, number>;
  }> {
    const where: Prisma.SiteOrderWhereInput = {};
    if (query.status) {
      where.status = query.status;
    }

    const [orders, grouped] = await Promise.all([
      this.prisma.siteOrder.findMany({
        where,
        include: { assignedToUser: true },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.siteOrder.groupBy({ by: ['status'], _count: true }),
    ]);

    const counts: Record<SiteOrderStatus, number> = {
      new: 0,
      in_progress: 0,
      completed: 0,
    };
    for (const row of grouped) {
      counts[row.status] = row._count;
    }

    return {
      data: orders.map((order) => this.toDto(order)),
      counts,
    };
  }

  async updateStatus(
    actorId: string,
    id: string,
    dto: UpdateSiteOrderStatusDto,
  ): Promise<SiteOrderResponseDto> {
    const existing = await this.prisma.siteOrder.findUnique({
      where: { id },
      include: { assignedToUser: true },
    });
    if (!existing) {
      throw new NotFoundException('Заявка не найдена');
    }

    const updated = await this.prisma.siteOrder.update({
      where: { id },
      data: { status: dto.status },
      include: { assignedToUser: true },
    });

    const result = this.toDto(updated);
    await this.actionLog.record({
      actorId,
      action: 'site_order.update_status',
      targetType: TARGET_TYPE,
      targetId: id,
      valueBefore: this.toDto(existing),
      valueAfter: result,
    });
    return result;
  }

  private toDto(order: SiteOrderWithAssignee): SiteOrderResponseDto {
    return {
      id: order.id,
      client_name: order.clientName,
      phone: order.phone,
      product_description: order.productDescription,
      desired_date: order.desiredDate,
      comment: order.comment,
      status: order.status,
      assigned_to_name: order.assignedToUser?.name ?? null,
      created_at: order.createdAt,
      updated_at: order.updatedAt,
    };
  }
}
