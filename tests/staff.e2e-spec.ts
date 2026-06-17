import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { createApp } from './helpers/app.helper';
import { resetDb } from './helpers/db.helper';
import { loginAs, seedUser, signJwt } from './helpers/auth.helper';

describe('Staff (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let adminToken: string;
  let clientToken: string;
  let sellerId: string;

  const server = () => app.getHttpServer();

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    await resetDb(prisma);

    await seedUser(prisma, { role: 'admin', name: 'Staff Admin', login: 'staff_admin', password: 'admin12345' });
    adminToken = await loginAs(app, { login: 'staff_admin', password: 'admin12345' });

    const client = await prisma.user.create({ data: { role: 'client', name: '', phone: '+79165554603' } });
    clientToken = await signJwt(app, { sub: client.id, role: 'client' });
  });

  afterAll(async () => {
    await resetDb(prisma);
    await app.close();
  });

  describe('POST /sellers', () => {
    it('creates a seller', async () => {
      const res = await request(server())
        .post('/v1/sellers')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'Мария Продавец', email: 'maria@example.com' })
        .expect(201);

      expect(res.body).toMatchObject({ name: 'Мария Продавец', is_active: true, ops_last_30d: 0 });
      sellerId = res.body.id;
    });

    it('returns 400 when no contact info provided', async () => {
      await request(server())
        .post('/v1/sellers')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'Без контактов' })
        .expect(400);
    });

    it('returns 409 for duplicate phone', async () => {
      await request(server())
        .post('/v1/sellers')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'Иван', phone: '+79161112233' })
        .expect(201);

      await request(server())
        .post('/v1/sellers')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'Другой', phone: '+79161112233' })
        .expect(409);
    });
  });

  describe('GET /sellers', () => {
    it('returns seller list', async () => {
      const res = await request(server())
        .get('/v1/sellers')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body.data.length).toBeGreaterThanOrEqual(1);
    });

    it('returns 403 for non-admin', async () => {
      await request(server())
        .get('/v1/sellers')
        .set('Authorization', `Bearer ${clientToken}`)
        .expect(403);
    });
  });

  describe('PATCH /sellers/:id', () => {
    it('updates seller fields', async () => {
      const res = await request(server())
        .patch(`/v1/sellers/${sellerId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'Мария Иванова', is_active: false })
        .expect(200);

      expect(res.body).toMatchObject({ name: 'Мария Иванова', is_active: false });
    });
  });

  describe('POST /admins', () => {
    it('creates a new admin', async () => {
      const res = await request(server())
        .post('/v1/admins')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'Второй Админ', email: 'admin2@example.com' })
        .expect(201);

      expect(res.body).toMatchObject({ name: 'Второй Админ', is_current: false });
    });
  });
});
