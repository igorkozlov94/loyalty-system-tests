import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { createApp } from './helpers/app.helper';
import { resetDb } from './helpers/db.helper';
import { loginAs, seedUser, signJwt } from './helpers/auth.helper';

describe('Rules (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let adminToken: string;
  let clientToken: string;

  const server = () => app.getHttpServer();

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    await resetDb(prisma);

    await seedUser(prisma, { role: 'admin', name: 'Rules Admin', login: 'rules_admin', password: 'admin12345' });
    adminToken = await loginAs(app, { login: 'rules_admin', password: 'admin12345' });

    const client = await prisma.user.create({ data: { role: 'client', name: '', phone: '+79165554602' } });
    clientToken = await signJwt(app, { sub: client.id, role: 'client' });
  });

  afterAll(async () => {
    await resetDb(prisma);
    await app.close();
  });

  it('returns default singleton rules', async () => {
    const res = await request(server())
      .get('/v1/rules')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body).toMatchObject({ cashback_pct: 0, bonus_lifetime_days: 365, updated_by_name: null });
  });

  it('returns 403 for client', async () => {
    await request(server())
      .get('/v1/rules')
      .set('Authorization', `Bearer ${clientToken}`)
      .expect(403);
  });

  describe('PUT /rules', () => {
    it('saves new rules and records updated_by_name', async () => {
      const res = await request(server())
        .put('/v1/rules')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ cashback_pct: 5, bonus_lifetime_days: 180, redemption_limit: 'percent', redemption_value: 50, burn_notify_days: 14 })
        .expect(200);

      expect(res.body).toMatchObject({ cashback_pct: 5, bonus_lifetime_days: 180, updated_by_name: 'Rules Admin' });
    });

    it('overwrites rules (singleton — always 1 row)', async () => {
      await request(server())
        .put('/v1/rules')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ cashback_pct: 3, bonus_lifetime_days: 90, redemption_limit: 'none', burn_notify_days: 7 })
        .expect(200);

      const count = await prisma.loyaltyRules.count();
      expect(count).toBe(1);
    });

    it('returns 400 when required fields are missing', async () => {
      await request(server())
        .put('/v1/rules')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ cashback_pct: 5 })
        .expect(400);
    });
  });
});
