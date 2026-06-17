import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaClientKnownRequestError } from '@prisma/client/runtime/library';
import { PrismaService } from '../prisma/prisma.service';
import { CreateLocationDto } from './dto/create-location.dto';
import { LocationResponseDto } from './dto/location-response.dto';
import { UpdateLocationDto } from './dto/update-location.dto';

@Injectable()
export class LocationsService {
  constructor(private prisma: PrismaService) {}

  async list(): Promise<{ data: LocationResponseDto[] }> {
    const locations = await this.prisma.location.findMany({
      include: { _count: { select: { users: { where: { role: 'seller', isActive: true } } } } },
      orderBy: { name: 'asc' },
    });
    return { data: locations.map((l) => this.toDto(l)) };
  }

  async create(dto: CreateLocationDto): Promise<LocationResponseDto> {
    try {
      const location = await this.prisma.location.create({
        data: { name: dto.name, address: dto.address ?? null },
        include: { _count: { select: { users: { where: { role: 'seller', isActive: true } } } } },
      });
      return this.toDto(location);
    } catch (e) {
      if (e instanceof PrismaClientKnownRequestError && e.code === 'P2002') {
        throw new ConflictException('Точка с таким названием уже существует');
      }
      throw e;
    }
  }

  async update(id: string, dto: UpdateLocationDto): Promise<LocationResponseDto> {
    await this.findOrFail(id);
    const data: Parameters<typeof this.prisma.location.update>[0]['data'] = {};
    if (dto.name !== undefined) data.name = dto.name;
    if (dto.address !== undefined) data.address = dto.address;
    if (dto.is_active !== undefined) data.isActive = dto.is_active;
    const location = await this.prisma.location.update({
      where: { id },
      data,
      include: { _count: { select: { users: { where: { role: 'seller', isActive: true } } } } },
    });
    return this.toDto(location);
  }

  async remove(id: string): Promise<void> {
    await this.findOrFail(id);
    await this.prisma.location.delete({ where: { id } });
  }

  private async findOrFail(id: string) {
    const loc = await this.prisma.location.findUnique({ where: { id } });
    if (!loc) throw new NotFoundException('Точка не найдена');
    return loc;
  }

  private toDto(
    location: { id: string; name: string; address: string | null; isActive: boolean; _count: { users: number } },
  ): LocationResponseDto {
    return {
      id: location.id,
      name: location.name,
      address: location.address,
      is_active: location.isActive,
      sellers_count: location._count.users,
    };
  }
}
