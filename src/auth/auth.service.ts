import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Role, User } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { randomUUID } from 'node:crypto';
import { sha256 } from '../common/crypto.util';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { UsersService } from '../users/users.service';
import { AuthTokensDto } from './dto/auth-tokens.dto';
import { LoginDto } from './dto/login.dto';
import { SendCodeDto } from './dto/send-code.dto';
import { VerifyCodeDto } from './dto/verify-code.dto';
import { VerificationCodeService } from './verification-code.service';

@Injectable()
export class AuthService {
  private readonly accessTtlSeconds: number;
  private readonly refreshTtlSeconds: number;

  constructor(
    private prisma: PrismaService,
    private users: UsersService,
    private jwt: JwtService,
    private config: ConfigService,
    private verificationCodes: VerificationCodeService,
    private notifications: NotificationsService,
  ) {
    this.accessTtlSeconds = Number(
      this.config.get('JWT_ACCESS_TTL_SECONDS', 3600),
    );
    this.refreshTtlSeconds = Number(
      this.config.get('JWT_REFRESH_TTL_SECONDS', 1209600),
    );
  }

  async sendCode(dto: SendCodeDto): Promise<{ retry_after: number }> {
    if (!dto.phone && !dto.email) {
      throw new BadRequestException('Укажите phone или email');
    }
    if (dto.phone && dto.email) {
      throw new BadRequestException(
        'Укажите только одно из полей: phone или email',
      );
    }

    const user = await this.users.findByPhoneOrEmail(dto.phone, dto.email);

    // Вход по email используют только сотрудники — для них учётная запись
    // должна быть создана администратором заранее. Клиенты регистрируются
    // самостоятельно по телефону при первом входе.
    if (!user && dto.email) {
      throw new NotFoundException('Пользователь не найден');
    }

    const { code, retryAfter } = await this.verificationCodes.issue({
      phone: dto.phone,
      email: dto.email,
    });

    if (dto.phone) {
      await this.notifications.sendSmsCode(dto.phone, code);
    } else {
      await this.notifications.sendEmailCode(dto.email!, code);
    }

    return { retry_after: retryAfter };
  }

  async verifyCode(dto: VerifyCodeDto): Promise<AuthTokensDto> {
    if (!dto.phone && !dto.email) {
      throw new BadRequestException('Укажите phone или email');
    }

    const isValid = await this.verificationCodes.verify(
      { phone: dto.phone, email: dto.email },
      dto.code,
    );
    if (!isValid) {
      throw new UnauthorizedException('Неверный код');
    }

    let user = await this.users.findByPhoneOrEmail(dto.phone, dto.email);

    if (!user) {
      if (dto.email) {
        throw new NotFoundException('Пользователь не найден');
      }
      user = await this.users.createClient({ phone: dto.phone });
    }

    if (!user.isActive) {
      throw new ForbiddenException('Пользователь заблокирован');
    }

    return this.issueTokens(user);
  }

  async login(dto: LoginDto): Promise<AuthTokensDto> {
    const user = await this.users.findByLogin(dto.login);
    if (!user || !user.passwordHash) {
      throw new UnauthorizedException('Неверный логин или пароль');
    }

    if (user.role === Role.client) {
      throw new ForbiddenException(
        'Клиент не может войти через логин и пароль',
      );
    }

    const passwordMatches = await bcrypt.compare(
      dto.password,
      user.passwordHash,
    );
    if (!passwordMatches) {
      throw new UnauthorizedException('Неверный логин или пароль');
    }

    if (!user.isActive) {
      throw new ForbiddenException('Пользователь заблокирован');
    }

    return this.issueTokens(user);
  }

  async refresh(refreshToken: string): Promise<AuthTokensDto> {
    const refreshSecret = this.config.get<string>('JWT_REFRESH_SECRET');
    if (!refreshSecret) throw new Error('JWT_REFRESH_SECRET must be set in environment');

    let payload: { sub: string };
    try {
      payload = await this.jwt.verifyAsync(refreshToken, {
        secret: refreshSecret,
      });
    } catch {
      throw new UnauthorizedException('Refresh-token истёк или недействителен');
    }

    const tokenHash = sha256(refreshToken);
    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
    });
    if (!stored || stored.revokedAt || stored.expiresAt < new Date()) {
      throw new UnauthorizedException('Refresh-token истёк или недействителен');
    }

    const user = await this.users.findById(payload.sub);
    if (!user || !user.isActive) {
      throw new UnauthorizedException('Refresh-token истёк или недействителен');
    }

    await this.prisma.refreshToken.update({
      where: { id: stored.id },
      data: { revokedAt: new Date() },
    });

    return this.issueTokens(user);
  }

  async logout(userId: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  private async issueTokens(user: User): Promise<AuthTokensDto> {
    const accessSecret = this.config.get<string>('JWT_ACCESS_SECRET');
    const refreshSecret = this.config.get<string>('JWT_REFRESH_SECRET');
    if (!accessSecret) throw new Error('JWT_ACCESS_SECRET must be set in environment');
    if (!refreshSecret) throw new Error('JWT_REFRESH_SECRET must be set in environment');

    const accessToken = await this.jwt.signAsync(
      { sub: user.id, role: user.role },
      { secret: accessSecret, expiresIn: this.accessTtlSeconds },
    );

    const refreshToken = await this.jwt.signAsync(
      { sub: user.id, jti: randomUUID() },
      { secret: refreshSecret, expiresIn: this.refreshTtlSeconds },
    );

    await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: sha256(refreshToken),
        expiresAt: new Date(Date.now() + this.refreshTtlSeconds * 1000),
      },
    });

    return {
      access_token: accessToken,
      refresh_token: refreshToken,
      expires_in: this.accessTtlSeconds,
      role: user.role,
    };
  }
}
