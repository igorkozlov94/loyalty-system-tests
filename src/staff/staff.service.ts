import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Location, Prisma, Role, User } from '@prisma/client';
import { PrismaClientKnownRequestError } from '@prisma/client/runtime/library';
import { PrismaService } from '../prisma/prisma.service';
import { AdminListItemDto } from './dto/admin-list-item.dto';
import { NewEmployeeInputDto } from './dto/new-employee-input.dto';
import { SellerListItemDto } from './dto/seller-list-item.dto';
import { UpdateSellerDto } from './dto/update-seller.dto';

type UserWithLocation = User & { location: Location | null };

@Injectable()
export class StaffService {
  constructor(private prisma: PrismaService) {}

  async listSellers(): Promise<{ data: SellerListItemDto[] }> {
    const sellers = await this.prisma.user.findMany({
      where: { role: Role.seller },
      include: { location: true },
      orderBy: { name: 'asc' },
    });
    const data = await Promise.all(sellers.map((u) => this.toSellerDto(u)));
    return { data };
  }

  async createSeller(dto: NewEmployeeInputDto): Promise<SellerListItemDto> {
    this.validateContactInfo(dto);
    try {
      const user = await this.prisma.user.create({
        data: {
          role: Role.seller,
          name: dto.name,
          phone: dto.phone ?? null,
          email: dto.email ?? null,
          login: dto.login ?? null,
          locationId: dto.location_id ?? null,
        },
        include: { location: true },
      });
      return this.toSellerDto(user);
    } catch (e) {
      if (e instanceof PrismaClientKnownRequestError && e.code === 'P2002') {
        throw new ConflictException(
          'Пользователь с таким телефоном, email или логином уже существует',
        );
      }
      throw e;
    }
  }

  async updateSeller(
    id: string,
    dto: UpdateSellerDto,
  ): Promise<SellerListItemDto> {
    await this.findSellerOrFail(id);
    const data: Prisma.UserUncheckedUpdateInput = {};
    if (dto.name !== undefined) data.name = dto.name;
    if (dto.location_id !== undefined) data.locationId = dto.location_id;
    if (dto.is_active !== undefined) data.isActive = dto.is_active;
    const updated = await this.prisma.user.update({
      where: { id },
      data,
      include: { location: true },
    });
    return this.toSellerDto(updated);
  }

  async listAdmins(
    currentUserId: string,
  ): Promise<{ data: AdminListItemDto[] }> {
    const admins = await this.prisma.user.findMany({
      where: { role: Role.admin },
      orderBy: { name: 'asc' },
    });
    const data = await Promise.all(
      admins.map((u) => this.toAdminDto(u, currentUserId)),
    );
    return { data };
  }

  async createAdmin(
    currentUserId: string,
    dto: NewEmployeeInputDto,
  ): Promise<AdminListItemDto> {
    this.validateContactInfo(dto);
    try {
      const user = await this.prisma.user.create({
        data: {
          role: Role.admin,
          name: dto.name,
          phone: dto.phone ?? null,
          email: dto.email ?? null,
          login: dto.login ?? null,
        },
      });
      return this.toAdminDto(user, currentUserId);
    } catch (e) {
      if (e instanceof PrismaClientKnownRequestError && e.code === 'P2002') {
        throw new ConflictException(
          'Пользователь с таким телефоном, email или логином уже существует',
        );
      }
      throw e;
    }
  }

  async updateAdmin(
    currentUserId: string,
    id: string,
    dto: UpdateSellerDto,
  ): Promise<AdminListItemDto> {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user || user.role !== Role.admin) {
      throw new NotFoundException('Администратор не найден');
    }
    const data: Prisma.UserUncheckedUpdateInput = {};
    if (dto.name !== undefined) data.name = dto.name;
    if (dto.is_active !== undefined) data.isActive = dto.is_active;
    const updated = await this.prisma.user.update({ where: { id }, data });
    return this.toAdminDto(updated, currentUserId);
  }

  private validateContactInfo(dto: NewEmployeeInputDto): void {
    if (!dto.phone && !dto.email && !dto.login) {
      throw new BadRequestException(
        'Укажите хотя бы одно из: phone, email, login',
      );
    }
  }

  private async findSellerOrFail(id: string): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user || user.role !== Role.seller) {
      throw new NotFoundException('Продавец не найден');
    }
  }

  private async toSellerDto(
    user: UserWithLocation,
  ): Promise<SellerListItemDto> {
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const [ops_last_30d, lastTx] = await Promise.all([
      this.prisma.bonusTransaction.count({
        where: { performedById: user.id, createdAt: { gte: thirtyDaysAgo } },
      }),
      this.prisma.bonusTransaction.findFirst({
        where: { performedById: user.id },
        orderBy: { createdAt: 'desc' },
        select: { createdAt: true },
      }),
    ]);

    return {
      id: user.id,
      name: user.name,
      phone: user.phone,
      email: user.email,
      location_name: user.location?.name ?? null,
      ops_last_30d,
      last_active_at: lastTx?.createdAt ?? null,
      is_active: user.isActive,
    };
  }

  private async toAdminDto(
    user: User,
    currentUserId: string,
  ): Promise<AdminListItemDto> {
    const lastTx = await this.prisma.bonusTransaction.findFirst({
      where: { performedById: user.id },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true },
    });
    return {
      id: user.id,
      name: user.name,
      phone: user.phone,
      email: user.email,
      last_active_at: lastTx?.createdAt ?? null,
      is_active: user.isActive,
      is_current: user.id === currentUserId,
    };
  }
}
