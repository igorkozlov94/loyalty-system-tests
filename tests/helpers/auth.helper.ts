import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { NestExpressApplication } from '@nestjs/platform-express';
import * as bcrypt from 'bcrypt';
import request from 'supertest';
import { PrismaService } from '../../src/prisma/prisma.service';

/**
 * Signs a JWT access token directly via NestJS JwtService.
 * Avoids the HTTP login round-trip for tests that need specific roles/ids.
 */
export async function signJwt(
  app: NestExpressApplication,
  payload: { sub: string; role: string },
): Promise<string> {
  const jwt = app.get(JwtService);
  const secret = app.get(ConfigService).get<string>('JWT_ACCESS_SECRET')!;
  return jwt.signAsync(payload, { secret, expiresIn: 3600 });
}

/**
 * Logs in a staff user via POST /v1/auth/login and returns the access token.
 */
export async function loginAs(
  app: NestExpressApplication,
  credentials: { login: string; password: string },
): Promise<string> {
  const res = await request(app.getHttpServer())
    .post('/v1/auth/login')
    .send(credentials);
  return res.body.access_token;
}

/**
 * Creates a user row in the database for test setup.
 */
export async function seedUser(
  prisma: PrismaService,
  data: {
    role: 'admin' | 'seller' | 'client';
    name: string;
    login?: string;
    password?: string;
    phone?: string;
  },
) {
  return prisma.user.create({
    data: {
      role: data.role,
      name: data.name,
      login: data.login,
      passwordHash: data.password ? await bcrypt.hash(data.password, 10) : undefined,
      phone: data.phone,
    },
  });
}
