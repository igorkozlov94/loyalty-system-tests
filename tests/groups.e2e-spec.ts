import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { createApp } from './helpers/app.helper';
import { resetDb } from './helpers/db.helper';
import { loginAs, seedUser, signJwt } from './helpers/auth.helper';

describe('Groups (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let adminToken: string;
  let clientToken: string;
  let groupId: string;

  const server = () => app.getHttpServer();

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    await resetDb(prisma);

    await seedUser(prisma, { role: 'admin', name: 'Groups Admin', login: 'groups_admin', password: 'admin12345' });
    adminToken = await loginAs(app, { login: 'groups_admin', password: 'admin12345' });

    const client = await prisma.user.create({ data: { role: 'client', name: '', phone: '+79165554601' } });
    clientToken = await signJwt(app, { sub: client.id, role: 'client' });
  });

  afterAll(async () => {
    await resetDb(prisma);
    await app.close();
  });

  it('returns 401 without token', async () => {
    await request(server()).get('/v1/groups').expect(401);
  });

  it('returns 403 for non-admin', async () => {
    await request(server())
      .get('/v1/groups')
      .set('Authorization', `Bearer ${clientToken}`)
      .expect(403);
  });

  it('returns empty list initially', async () => {
    const res = await request(server())
      .get('/v1/groups')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(res.body).toEqual({ data: [] });
  });

  describe('POST /groups', () => {
    it('creates a group with required fields', async () => {
      const res = await request(server())
        .post('/v1/groups')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'Стандарт', cashback_pct: 5, bonus_lifetime_days: 180, redemption_limit: 'none' })
        .expect(201);

      expect(res.body).toMatchObject({ name: 'Стандарт', cashback_pct: 5, clients_count: 0 });
      groupId = res.body.id;
    });

    it('returns 400 when required fields are missing', async () => {
      await request(server())
        .post('/v1/groups')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'Без кешбека' })
        .expect(400);
    });
  });

  describe('PATCH /groups/:id', () => {
    it('updates cashback_pct', async () => {
      const res = await request(server())
        .patch(`/v1/groups/${groupId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ cashback_pct: 7 })
        .expect(200);

      expect(res.body.cashback_pct).toBe(7);
    });

    it('returns 404 for unknown id', async () => {
      await request(server())
        .patch('/v1/groups/00000000-0000-0000-0000-000000000000')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'X' })
        .expect(404);
    });
  });

  describe('DELETE /groups/:id', () => {
    it('deletes a group', async () => {
      await request(server())
        .delete(`/v1/groups/${groupId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(204);
    });

    it('returns 404 on second delete', async () => {
      await request(server())
        .delete(`/v1/groups/${groupId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(404);
    });
  });
});
