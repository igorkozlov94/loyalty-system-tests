import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { createApp } from './helpers/app.helper';
import { resetDb } from './helpers/db.helper';
import { seedUser, signJwt } from './helpers/auth.helper';

describe('Locations (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let adminToken: string;
  let clientToken: string;
  let locationId: string;

  const server = () => app.getHttpServer();

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    await resetDb(prisma);

    const admin = await seedUser(prisma, { role: 'admin', name: 'Локации Админ', login: 'locations_admin', password: 'pass12345' });
    adminToken = await signJwt(app, { sub: admin.id, role: 'admin' });

    const client = await prisma.user.create({ data: { role: 'client', name: 'Клиент', phone: '+79160000099' } });
    clientToken = await signJwt(app, { sub: client.id, role: 'client' });
  });

  afterAll(async () => {
    await resetDb(prisma);
    await app.close();
  });

  describe('POST /locations', () => {
    it('creates a location', async () => {
      const res = await request(server())
        .post('/v1/locations')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'ул. Кирова', address: 'г. Калуга, ул. Кирова, 10' })
        .expect(201);

      expect(res.body).toMatchObject({ name: 'ул. Кирова', is_active: true, sellers_count: 0 });
      locationId = res.body.id;
    });

    it('returns 400 without name', async () => {
      await request(server())
        .post('/v1/locations')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ address: 'Без названия' })
        .expect(400);
    });

    it('returns 403 for client', async () => {
      await request(server())
        .post('/v1/locations')
        .set('Authorization', `Bearer ${clientToken}`)
        .send({ name: 'X' })
        .expect(403);
    });
  });

  describe('GET /locations', () => {
    it('returns list with sellers_count', async () => {
      const res = await request(server())
        .get('/v1/locations')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body.data[0]).toMatchObject({ name: expect.any(String), is_active: expect.any(Boolean), sellers_count: expect.any(Number) });
    });

    it('returns 401 without token', async () => {
      await request(server()).get('/v1/locations').expect(401);
    });
  });

  describe('PATCH /locations/:id', () => {
    it('updates name and deactivates', async () => {
      const res = await request(server())
        .patch(`/v1/locations/${locationId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'ул. Кирова (обновлено)', is_active: false })
        .expect(200);

      expect(res.body).toMatchObject({ name: 'ул. Кирова (обновлено)', is_active: false });
    });

    it('returns 404 for unknown id', async () => {
      await request(server())
        .patch('/v1/locations/00000000-0000-0000-0000-000000000000')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'X' })
        .expect(404);
    });
  });

  describe('DELETE /locations/:id', () => {
    it('deletes a location', async () => {
      const res = await request(server())
        .post('/v1/locations')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'Временная точка' });

      await request(server())
        .delete(`/v1/locations/${res.body.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(204);
    });

    it('returns 404 for unknown id', async () => {
      await request(server())
        .delete('/v1/locations/00000000-0000-0000-0000-000000000000')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(404);
    });
  });
});
