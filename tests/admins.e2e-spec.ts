import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { createApp } from './helpers/app.helper';
import { resetDb } from './helpers/db.helper';
import { seedUser, signJwt } from './helpers/auth.helper';

describe('Admins (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let adminToken: string;
  let targetAdminId: string;

  const server = () => app.getHttpServer();

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    await resetDb(prisma);

    const admin = await seedUser(prisma, {
      role: 'admin',
      name: 'Главный Админ',
      login: 'main_admin_e2e',
      password: 'pass12345',
    });
    adminToken = await signJwt(app, { sub: admin.id, role: 'admin' });

    const target = await seedUser(prisma, {
      role: 'admin',
      name: 'Целевой Админ',
      login: 'target_admin_e2e',
      password: 'pass12345',
    });
    targetAdminId = target.id;
  });

  afterAll(async () => {
    await resetDb(prisma);
    await app.close();
  });

  describe('GET /admins', () => {
    it('returns list of admins', async () => {
      const res = await request(server())
        .get('/v1/admins')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body.data).toBeInstanceOf(Array);
      expect(res.body.data.length).toBeGreaterThanOrEqual(2);
      expect(res.body.data[0]).toMatchObject({
        id: expect.any(String),
        name: expect.any(String),
        is_active: expect.any(Boolean),
        is_current: expect.any(Boolean),
      });
    });
  });

  describe('PATCH /admins/:id', () => {
    it('blocks an admin (is_active = false)', async () => {
      const res = await request(server())
        .patch(`/v1/admins/${targetAdminId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ is_active: false })
        .expect(200);

      expect(res.body.id).toBe(targetAdminId);
      expect(res.body.is_active).toBe(false);
    });

    it('unblocks an admin (is_active = true)', async () => {
      const res = await request(server())
        .patch(`/v1/admins/${targetAdminId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ is_active: true })
        .expect(200);

      expect(res.body.is_active).toBe(true);
    });

    it('returns 404 for unknown id', async () => {
      await request(server())
        .patch('/v1/admins/00000000-0000-0000-0000-000000000000')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ is_active: false })
        .expect(404);
    });

    it('returns 401 without token', async () => {
      await request(server())
        .patch(`/v1/admins/${targetAdminId}`)
        .send({ is_active: false })
        .expect(401);
    });
  });
});
