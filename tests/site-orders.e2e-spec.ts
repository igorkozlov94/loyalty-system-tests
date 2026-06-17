import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { createApp } from './helpers/app.helper';
import { resetDb } from './helpers/db.helper';
import { loginAs, seedUser, signJwt } from './helpers/auth.helper';

describe('SiteOrders (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let adminToken: string;
  let clientToken: string;
  let orderId: string;

  const server = () => app.getHttpServer();

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    await resetDb(prisma);

    await seedUser(prisma, { role: 'admin', name: 'Site Orders Admin', login: 'site_orders_admin', password: 'admin12345' });
    adminToken = await loginAs(app, { login: 'site_orders_admin', password: 'admin12345' });

    const client = await prisma.user.create({ data: { role: 'client', name: '', phone: '+79165554500' } });
    clientToken = await signJwt(app, { sub: client.id, role: 'client' });
  });

  afterAll(async () => {
    await resetDb(prisma);
    await app.close();
  });

  describe('POST /orders', () => {
    it('accepts an anonymous order', async () => {
      const res = await request(server())
        .post('/v1/orders')
        .send({ client_name: 'Иван Петров', phone: '+79161234567', product_description: 'Торт, 2 кг' })
        .expect(201);

      expect(res.body.id).toBeDefined();
      expect(res.body.message).toContain('Заявка принята');
      orderId = res.body.id;
    });

    it('returns 400 for missing required fields', async () => {
      await request(server())
        .post('/v1/orders')
        .send({ client_name: 'Без телефона' })
        .expect(400);
    });
  });

  describe('GET /orders', () => {
    it('returns 401 without token', async () => {
      await request(server()).get('/v1/orders').expect(401);
    });

    it('returns 403 for non-admin', async () => {
      await request(server())
        .get('/v1/orders')
        .set('Authorization', `Bearer ${clientToken}`)
        .expect(403);
    });

    it('lists orders with status counts', async () => {
      const res = await request(server())
        .get('/v1/orders')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body.counts).toMatchObject({ new: expect.any(Number) });
      expect(res.body.data.length).toBeGreaterThanOrEqual(1);
    });
  });

  describe('PATCH /orders/:id/status', () => {
    it('updates status to in_progress', async () => {
      const res = await request(server())
        .patch(`/v1/orders/${orderId}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'in_progress' })
        .expect(200);

      expect(res.body).toMatchObject({ id: orderId, status: 'in_progress' });
    });

    it('returns 400 for invalid status value', async () => {
      await request(server())
        .patch(`/v1/orders/${orderId}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'done' })
        .expect(400);
    });

    it('returns 404 for unknown id', async () => {
      await request(server())
        .patch('/v1/orders/00000000-0000-0000-0000-000000000000/status')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'in_progress' })
        .expect(404);
    });
  });
});
