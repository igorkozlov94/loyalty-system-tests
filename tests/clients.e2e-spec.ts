import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { createApp } from './helpers/app.helper';
import { resetDb } from './helpers/db.helper';
import { loginAs, seedUser } from './helpers/auth.helper';

describe('Clients (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let adminToken: string;
  let clientId: string;
  let groupId: string;

  const server = () => app.getHttpServer();

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    await resetDb(prisma);

    await seedUser(prisma, { role: 'admin', name: 'Clients Admin', login: 'clients_admin', password: 'admin12345' });
    adminToken = await loginAs(app, { login: 'clients_admin', password: 'admin12345' });

    const group = await prisma.loyaltyGroup.create({
      data: { name: 'VIP', cashbackPct: 15, bonusLifetimeDays: 365, redemptionLimit: 'none' },
    });
    groupId = group.id;

    await prisma.loyaltyRules.create({ data: { cashbackPct: 5, bonusLifetimeDays: 180, burnNotifyDays: 7 } });
  });

  afterAll(async () => {
    await resetDb(prisma);
    await app.close();
  });

  describe('POST /clients', () => {
    it('creates a client with email', async () => {
      const res = await request(server())
        .post('/v1/clients')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'Тест Клиент', email: 'testclient@example.com' })
        .expect(201);

      expect(res.body).toMatchObject({ name: 'Тест Клиент', email: 'testclient@example.com', balance: 0, cashback_pct: 5 });
      clientId = res.body.id;
    });

    it('creates a client in a group (inherits group cashback)', async () => {
      const res = await request(server())
        .post('/v1/clients')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'VIP Клиент', phone: '+79163330001', group_id: groupId })
        .expect(201);

      expect(res.body.group_name).toBe('VIP');
      expect(res.body.cashback_pct).toBe(15);
    });

    it('returns 400 without contact info', async () => {
      await request(server())
        .post('/v1/clients')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'Без контакта' })
        .expect(400);
    });

    it('returns 409 for duplicate email', async () => {
      await request(server())
        .post('/v1/clients')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'Дубликат', email: 'testclient@example.com' })
        .expect(409);
    });
  });

  describe('GET /clients', () => {
    it('returns paginated client list', async () => {
      const res = await request(server())
        .get('/v1/clients')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body.data.length).toBeGreaterThanOrEqual(2);
      expect(res.body.pagination).toBeDefined();
    });

    it('returns 401 without token', async () => {
      await request(server()).get('/v1/clients').expect(401);
    });
  });

  describe('GET /clients/:id', () => {
    it('returns client profile', async () => {
      const res = await request(server())
        .get(`/v1/clients/${clientId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body.id).toBe(clientId);
    });

    it('returns 404 for unknown id', async () => {
      await request(server())
        .get('/v1/clients/00000000-0000-0000-0000-000000000000')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(404);
    });
  });

  describe('PATCH /clients/:id/group', () => {
    it('assigns client to group', async () => {
      const res = await request(server())
        .patch(`/v1/clients/${clientId}/group`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ group_id: groupId })
        .expect(200);

      expect(res.body.group_name).toBe('VIP');
      expect(res.body.cashback_pct).toBe(15);
    });

    it('removes client from group (null)', async () => {
      const res = await request(server())
        .patch(`/v1/clients/${clientId}/group`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ group_id: null })
        .expect(200);

      expect(res.body.group_name).toBeNull();
    });
  });

  describe('POST /clients/:id/adjustment', () => {
    it('credits bonuses', async () => {
      const res = await request(server())
        .post(`/v1/clients/${clientId}/adjustment`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ direction: 'credit', amount: 200, comment: 'Ручное начисление' })
        .expect(200);

      expect(res.body).toMatchObject({ type: 'adjustment', direction: 'credit', amount: 200, balance_after: 200 });
    });

    it('returns 400 when balance is insufficient for debit', async () => {
      await request(server())
        .post(`/v1/clients/${clientId}/adjustment`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ direction: 'debit', amount: 9999 })
        .expect(400);
    });
  });
});
