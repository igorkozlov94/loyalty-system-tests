import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';
import { randomInt } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';

const CODE_LENGTH = 4;
const MAX_ATTEMPTS = 5;

@Injectable()
export class VerificationCodeService {
  private readonly ttlSeconds: number;
  private readonly resendSeconds: number;

  constructor(
    private prisma: PrismaService,
    private config: ConfigService,
  ) {
    this.ttlSeconds = Number(
      this.config.get('VERIFICATION_CODE_TTL_SECONDS', 300),
    );
    this.resendSeconds = Number(
      this.config.get('VERIFICATION_CODE_RESEND_SECONDS', 60),
    );
  }

  /** Создаёт новый код подтверждения, отклоняя слишком частые повторные запросы. */
  async issue(target: {
    phone?: string;
    email?: string;
  }): Promise<{ code: string; retryAfter: number }> {
    const last = await this.prisma.verificationCode.findFirst({
      where: { phone: target.phone, email: target.email },
      orderBy: { createdAt: 'desc' },
    });

    if (last) {
      const secondsSinceLast = (Date.now() - last.createdAt.getTime()) / 1000;
      if (secondsSinceLast < this.resendSeconds) {
        throw new HttpException(
          {
            error: 'too_many_requests',
            message: 'Код уже отправлен, попробуйте позже',
            retry_after: Math.ceil(this.resendSeconds - secondsSinceLast),
          },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    }

    const code = this.generateCode();
    const codeHash = await bcrypt.hash(code, 10);
    const expiresAt = new Date(Date.now() + this.ttlSeconds * 1000);

    await this.prisma.verificationCode.create({
      data: { phone: target.phone, email: target.email, codeHash, expiresAt },
    });

    return { code, retryAfter: this.resendSeconds };
  }

  /** Проверяет код. Возвращает true, если код верный и ещё не использован. */
  async verify(
    target: { phone?: string; email?: string },
    code: string,
  ): Promise<boolean> {
    const record = await this.prisma.verificationCode.findFirst({
      where: { phone: target.phone, email: target.email, consumedAt: null },
      orderBy: { createdAt: 'desc' },
    });

    if (
      !record ||
      record.expiresAt < new Date() ||
      record.attempts >= MAX_ATTEMPTS
    ) {
      return false;
    }

    const matches = await bcrypt.compare(code, record.codeHash);
    if (!matches) {
      await this.prisma.verificationCode.update({
        where: { id: record.id },
        data: { attempts: { increment: 1 } },
      });
      return false;
    }

    await this.prisma.verificationCode.update({
      where: { id: record.id },
      data: { consumedAt: new Date() },
    });
    return true;
  }

  private generateCode(): string {
    const max = 10 ** CODE_LENGTH;
    return randomInt(0, max).toString().padStart(CODE_LENGTH, '0');
  }
}
