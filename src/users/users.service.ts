import { Injectable } from '@nestjs/common';
import { Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class UsersService {
  constructor(private prisma: PrismaService) {}

  findById(id: string) {
    return this.prisma.user.findUnique({
      where: { id },
      include: { clientLoyalty: { include: { group: true } }, location: true },
    });
  }

  findByPhone(phone: string) {
    return this.prisma.user.findUnique({ where: { phone } });
  }

  findByEmail(email: string) {
    return this.prisma.user.findUnique({ where: { email } });
  }

  findByLogin(login: string) {
    return this.prisma.user.findUnique({ where: { login } });
  }

  findByPhoneOrEmail(phone?: string, email?: string) {
    if (phone) {
      return this.findByPhone(phone);
    }
    return this.findByEmail(email!);
  }

  /** Самостоятельная регистрация клиента по телефону или почте при первом входе. */
  async createClient(params: { phone?: string; email?: string }) {
    return this.prisma.user.create({
      data: {
        role: Role.client,
        name: '',
        phone: params.phone,
        email: params.email,
        clientLoyalty: { create: {} },
      },
    });
  }
}
