import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { createApp } from './helpers/app.helper';
import { resetDb } from './helpers/db.helper';
import { seedUser, signJwt } from './helpers/auth.helper';

describe('Cashier (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let sellerToken: string;
  let clientId: string;
  let clientPhone: string;

  const server = () => app.getHttpServer();

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    await resetDb(prisma);

    const seller = await seedUser(prisma, { role: 'seller', name: 'Кассир Тест', login: 'cashier_seller', password: 'pass12345' });
    sellerToken = await signJwt(app, { sub: seller.id, role: 'seller' });

    clientPhone = '+79165551234';
    const client = await prisma.user.create({
      data: {
        role: 'client',
        name: 'Клиент Тестов',
        phone: clientPhone,
        qrToken: 'test-qr-token-12345',
        qrUpdatedAt: new Date(Date.now() + 3_600_000),
      },
    });
    clientId = client.id;

    await prisma.loyaltyRules.create({ data: { cashbackPct: 10, bonusLifetimeDays: 365, burnNotifyDays: 7 } });
  });

  afterAll(async () => {
    await resetDb(prisma);
    await app.close();
  });

  describe('POST /cashier/lookup', () => {
    it('finds client by phone and returns cashback_pct', async () => {
      const res = await request(server())
        .post('/v1/cashier/lookup')
        .set('Authorization', `Bearer ${sellerToken}`)
        .send({ phone: clientPhone })
        .expect(200);

      expect(res.body).toMatchObject({ id: clientId, phone: clientPhone, balance: 0, cashback_pct: 10 });
    });

    it('finds client by qr_token', async () => {
      const res = await request(server())
        .post('/v1/cashier/lookup')
        .set('Authorization', `Bearer ${sellerToken}`)
        .send({ qr_token: 'test-qr-token-12345' })
        .expect(200);

      expect(res.body.id).toBe(clientId);
    });

    it('returns 404 for unknown phone', async () => {
      await request(server())
        .post('/v1/cashier/lookup')
        .set('Authorization', `Bearer ${sellerToken}`)
        .send({ phone: '+79999999999' })
        .expect(404);
    });

    it('returns 400 when no identifier provided', async () => {
      await request(server())
        .post('/v1/cashier/lookup')
        .set('Authorization', `Bearer ${sellerToken}`)
        .send({})
        .expect(400);
    });
  });

  describe('POST /cashier/earn', () => {
    it('accrues bonuses (10% of purchase)', async () => {
      const res = await request(server())
        .post('/v1/cashier/earn')
        .set('Authorization', `Bearer ${sellerToken}`)
        .send({ client_id: clientId, purchase_amount: 1000 })
        .expect(200);

      expect(res.body).toMatchObject({ bonuses_earned: 100, new_balance: 100 });
      expect(res.body.transaction).toMatchObject({ type: 'earn', direction: 'credit', amount: 100 });
    });
  });

  describe('POST /cashier/spend', () => {
    it('deducts bonuses and returns discount_to_apply', async () => {
      const res = await request(server())
        .post('/v1/cashier/spend')
        .set('Authorization', `Bearer ${sellerToken}`)
        .send({ client_id: clientId, purchase_amount: 500, amount_to_spend: 50 })
        .expect(200);

      expect(res.body).toMatchObject({ bonuses_spent: 50, new_balance: 50, discount_to_apply: 50 });
    });

    it('returns 400 when balance is insufficient', async () => {
      await request(server())
        .post('/v1/cashier/spend')
        .set('Authorization', `Bearer ${sellerToken}`)
        .send({ client_id: clientId, purchase_amount: 500, amount_to_spend: 9999 })
        .expect(400);
    });
  });
});
