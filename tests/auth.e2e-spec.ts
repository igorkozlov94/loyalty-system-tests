import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { NotificationsService } from '../src/notifications/notifications.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { createApp } from './helpers/app.helper';
import { resetDb } from './helpers/db.helper';
import { seedUser } from './helpers/auth.helper';

describe('Auth (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  const sentCodes: { target: string; code: string }[] = [];

  const lastCodeFor = (target: string): string => {
    const codes = sentCodes.filter((c) => c.target === target);
    return codes[codes.length - 1].code;
  };

  const wrongCodeFor = (target: string): string => {
    const real = Number(lastCodeFor(target));
    return String((real + 1) % 10000).padStart(4, '0');
  };

  const server = () => app.getHttpServer();

  beforeAll(async () => {
    app = await createApp((builder) =>
      builder.overrideProvider(NotificationsService).useValue({
        sendSmsCode: (phone: string, code: string) => {
          sentCodes.push({ target: phone, code });
          return Promise.resolve();
        },
        sendEmailCode: (email: string, code: string) => {
          sentCodes.push({ target: email, code });
          return Promise.resolve();
        },
      }),
    );
    prisma = app.get(PrismaService);
    await resetDb(prisma);
  });

  afterAll(async () => {
    await resetDb(prisma);
    await app.close();
  });

  describe('phone OTP login (new client)', () => {
    const phone = '+79161112233';
    let accessToken: string;
    let refreshToken: string;

    it('sends an OTP code', async () => {
      const res = await request(server())
        .post('/v1/auth/send-code')
        .send({ phone })
        .expect(201);

      expect(res.body.retry_after).toBeGreaterThan(0);
      expect(lastCodeFor(phone)).toMatch(/^\d{4}$/);
    });

    it('rate-limits an immediate resend', async () => {
      const res = await request(server())
        .post('/v1/auth/send-code')
        .send({ phone })
        .expect(429);

      expect(res.body.error).toBe('too_many_requests');
      expect(res.body.retry_after).toBeGreaterThan(0);
    });

    it('rejects an incorrect code', async () => {
      const res = await request(server())
        .post('/v1/auth/verify-code')
        .send({ phone, code: wrongCodeFor(phone) })
        .expect(401);

      expect(res.body.message).toBe('Неверный код');
    });

    it('verifies the code, creates a client, and returns tokens', async () => {
      const res = await request(server())
        .post('/v1/auth/verify-code')
        .send({ phone, code: lastCodeFor(phone) })
        .expect(201);

      expect(res.body).toMatchObject({ role: 'client', expires_in: expect.any(Number) });
      expect(typeof res.body.access_token).toBe('string');
      expect(typeof res.body.refresh_token).toBe('string');

      accessToken = res.body.access_token;
      refreshToken = res.body.refresh_token;
    });

    it('returns the client profile via GET /me', async () => {
      const res = await request(server())
        .get('/v1/me')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      expect(res.body).toMatchObject({ role: 'client', phone, balance: 0 });
    });

    it('updates email/push_enabled but ignores push_token for clients', async () => {
      const res = await request(server())
        .patch('/v1/me')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ email: 'client@example.com', push_enabled: true, push_token: 'should-be-ignored' })
        .expect(200);

      expect(res.body.email).toBe('client@example.com');

      const dbUser = await prisma.user.findUnique({ where: { phone } });
      expect(dbUser?.pushEnabled).toBe(true);
      expect(dbUser?.pushToken).toBeNull();
    });

    it('returns a QR token via GET /me/qr', async () => {
      const res = await request(server())
        .get('/v1/me/qr')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      expect(typeof res.body.qr_token).toBe('string');
      expect(typeof res.body.expires_at).toBe('string');
      expect(res.body.group_name).toBeNull();

      const dbUser = await prisma.user.findUnique({ where: { phone } });
      expect(dbUser?.qrToken).toBe(res.body.qr_token);

      const again = await request(server())
        .get('/v1/me/qr')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);
      expect(again.body.qr_token).toBe(res.body.qr_token);
    });

    it('rotates tokens on refresh and revokes the previous refresh token', async () => {
      const res = await request(server())
        .post('/v1/auth/refresh')
        .send({ refresh_token: refreshToken })
        .expect(201);

      const previousRefreshToken = refreshToken;
      accessToken = res.body.access_token;
      refreshToken = res.body.refresh_token;
      expect(refreshToken).not.toBe(previousRefreshToken);

      await request(server())
        .post('/v1/auth/refresh')
        .send({ refresh_token: previousRefreshToken })
        .expect(401);
    });

    it('revokes refresh tokens on logout', async () => {
      await request(server())
        .post('/v1/auth/logout')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(204);

      await request(server())
        .post('/v1/auth/refresh')
        .send({ refresh_token: refreshToken })
        .expect(401);
    });
  });

  describe('send-code validation', () => {
    it('rejects when neither phone nor email is provided', async () => {
      await request(server()).post('/v1/auth/send-code').send({}).expect(400);
    });

    it('rejects when both phone and email are provided', async () => {
      await request(server())
        .post('/v1/auth/send-code')
        .send({ phone: '+79160000000', email: 'a@b.com' })
        .expect(400);
    });

    it('returns 404 for an unknown email (staff-only login)', async () => {
      await request(server())
        .post('/v1/auth/send-code')
        .send({ email: 'unknown@example.com' })
        .expect(404);
    });
  });

  describe('login (staff)', () => {
    const login = 'admin_test';
    const password = 'admin12345';

    beforeAll(async () => {
      await seedUser(prisma, { role: 'admin', name: 'Test Admin', login, password });
    });

    it('logs in with correct credentials', async () => {
      const res = await request(server())
        .post('/v1/auth/login')
        .send({ login, password })
        .expect(201);

      expect(res.body.role).toBe('admin');
      expect(typeof res.body.access_token).toBe('string');
    });

    it('rejects an incorrect password', async () => {
      await request(server())
        .post('/v1/auth/login')
        .send({ login, password: 'wrong' })
        .expect(401);
    });

    it('rejects an unknown login', async () => {
      await request(server())
        .post('/v1/auth/login')
        .send({ login: 'nope', password: 'x' })
        .expect(401);
    });

    it('allows updating push_token but ignores email for staff', async () => {
      const loginRes = await request(server())
        .post('/v1/auth/login')
        .send({ login, password })
        .expect(201);
      const accessToken: string = loginRes.body.access_token;

      const res = await request(server())
        .patch('/v1/me')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ push_token: 'staff-device-token', email: 'ignored@example.com' })
        .expect(200);

      expect(res.body.email).toBeNull();

      const dbUser = await prisma.user.findUnique({ where: { login } });
      expect(dbUser?.pushToken).toBe('staff-device-token');
      expect(dbUser?.email).toBeNull();
    });
  });

  describe('unauthenticated access', () => {
    it('rejects GET /me without a token', async () => {
      await request(server()).get('/v1/me').expect(401);
    });
  });
});
