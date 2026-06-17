import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { createApp } from './helpers/app.helper';
import { resetDb } from './helpers/db.helper';
import { seedUser, signJwt } from './helpers/auth.helper';

describe('Analytics (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let adminToken: string;
  let clientToken: string;

  const server = () => app.getHttpServer();

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    await resetDb(prisma);

    const admin = await seedUser(prisma, {
      role: 'admin',
      name: 'Аналитик Тест',
      login: 'analytics_admin',
      password: 'pass12345',
    });
    adminToken = await signJwt(app, { sub: admin.id, role: 'admin' });

    const client = await prisma.user.create({
      data: { role: 'client', name: 'Клиент Аналитики', phone: '+79160000001' },
    });
    clientToken = await signJwt(app, { sub: client.id, role: 'client' });
  });

  afterAll(async () => {
    await resetDb(prisma);
    await app.close();
  });

  describe('GET /analytics', () => {
    it('returns dashboard data for admin', async () => {
      const res = await request(server())
        .get('/v1/analytics')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body).toMatchObject({
        period_label: expect.any(String),
        clients_total: expect.any(Number),
        clients_new: expect.any(Number),
        clients_active: expect.any(Number),
        bonuses_earned: expect.any(Number),
        bonuses_spent: expect.any(Number),
        total_balance: expect.any(Number),
        clients_by_group: expect.any(Array),
        earn_spend_by_day: expect.any(Array),
        ops_by_seller: expect.any(Array),
        messages_summary: expect.objectContaining({
          sms_total: expect.any(Number),
          email_total: expect.any(Number),
        }),
      });
    });

    it('accepts period=7d and returns period_label', async () => {
      const res = await request(server())
        .get('/v1/analytics?period=7d')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body.period_label).toMatch(/\d{2}\.\d{2}/);
    });

    it('accepts period=30d', async () => {
      const res = await request(server())
        .get('/v1/analytics?period=30d')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body.period_label).toMatch(/\d{2}\.\d{2}/);
    });

    it('accepts period=all', async () => {
      const res = await request(server())
        .get('/v1/analytics?period=all')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body.period_label).toBe('За всё время');
    });

    it('returns 403 for client', async () => {
      await request(server())
        .get('/v1/analytics')
        .set('Authorization', `Bearer ${clientToken}`)
        .expect(403);
    });

    it('returns 401 without token', async () => {
      await request(server()).get('/v1/analytics').expect(401);
    });
  });
});
