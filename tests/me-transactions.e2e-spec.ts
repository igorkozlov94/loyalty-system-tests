import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { createApp } from './helpers/app.helper';
import { resetDb } from './helpers/db.helper';
import { seedUser, signJwt } from './helpers/auth.helper';

describe('Me transactions (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let clientToken: string;
  let clientId: string;
  let sellerToken: string;
  let earnTxId: string;

  const server = () => app.getHttpServer();

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    await resetDb(prisma);

    await prisma.loyaltyRules.create({ data: { cashbackPct: 10, bonusLifetimeDays: 365, burnNotifyDays: 7 } });

    const client = await prisma.user.create({ data: { role: 'client', name: 'Мой Клиент', phone: '+79165550001' } });
    clientId = client.id;
    clientToken = await signJwt(app, { sub: client.id, role: 'client' });

    const seller = await seedUser(prisma, { role: 'seller', name: 'Продавец', login: 'me_tx_seller', password: 'pass12345' });
    sellerToken = await signJwt(app, { sub: seller.id, role: 'seller' });

    // Create transactions via cashier
    await request(server())
      .post('/v1/cashier/earn')
      .set('Authorization', `Bearer ${sellerToken}`)
      .send({ client_id: clientId, purchase_amount: 1000 });

    await request(server())
      .post('/v1/cashier/spend')
      .set('Authorization', `Bearer ${sellerToken}`)
      .send({ client_id: clientId, purchase_amount: 300, amount_to_spend: 30 });
  });

  afterAll(async () => {
    await resetDb(prisma);
    await app.close();
  });

  describe('GET /me/transactions', () => {
    it('returns transaction list with summary', async () => {
      const res = await request(server())
        .get('/v1/me/transactions')
        .set('Authorization', `Bearer ${clientToken}`)
        .expect(200);

      expect(res.body.data).toHaveLength(2);
      expect(res.body.summary).toMatchObject({ total_earned: 100, total_spent: 30 });
      expect(res.body.pagination).toBeDefined();
      earnTxId = res.body.data.find((t: { type: string }) => t.type === 'earn').id;
    });

    it('filters by type=earn', async () => {
      const res = await request(server())
        .get('/v1/me/transactions?type=earn')
        .set('Authorization', `Bearer ${clientToken}`)
        .expect(200);

      expect(res.body.data).toHaveLength(1);
      expect(res.body.data[0].type).toBe('earn');
    });

    it('returns 401 without token', async () => {
      await request(server()).get('/v1/me/transactions').expect(401);
    });
  });

  describe('GET /me/transactions/:id', () => {
    it('returns transaction detail with expires_at', async () => {
      const res = await request(server())
        .get(`/v1/me/transactions/${earnTxId}`)
        .set('Authorization', `Bearer ${clientToken}`)
        .expect(200);

      expect(res.body.id).toBe(earnTxId);
      expect(res.body).toHaveProperty('expires_at');
    });

    it('returns 404 for unknown transaction', async () => {
      await request(server())
        .get('/v1/me/transactions/00000000-0000-0000-0000-000000000000')
        .set('Authorization', `Bearer ${clientToken}`)
        .expect(404);
    });
  });
});
