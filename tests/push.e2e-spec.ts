import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { createApp } from './helpers/app.helper';
import { resetDb } from './helpers/db.helper';
import { seedUser, signJwt } from './helpers/auth.helper';

describe('Push & Notifications (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let adminToken: string;
  let clientToken: string;
  let clientId: string;
  let groupId: string;

  const server = () => app.getHttpServer();

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    await resetDb(prisma);

    const admin = await seedUser(prisma, { role: 'admin', name: 'Пуш Менеджер', login: 'push_admin', password: 'pass12345' });
    adminToken = await signJwt(app, { sub: admin.id, role: 'admin' });

    const group = await prisma.loyaltyGroup.create({ data: { name: 'Тест Группа', cashbackPct: 5, bonusLifetimeDays: 365 } });
    groupId = group.id;

    const client = await prisma.user.create({
      data: {
        role: 'client',
        name: 'Клиент Пуш',
        phone: '+79160000010',
        pushEnabled: true,
        clientLoyalty: { create: { groupId: group.id } },
      },
    });
    clientId = client.id;
    clientToken = await signJwt(app, { sub: client.id, role: 'client' });
  });

  afterAll(async () => {
    await resetDb(prisma);
    await app.close();
  });

  describe('POST /push', () => {
    it('sends push to all clients and creates notification records', async () => {
      const res = await request(server())
        .post('/v1/push')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ body: 'Привет всем!', audience_type: 'all' })
        .expect(202);

      expect(res.body).toMatchObject({ body: 'Привет всем!', audience_type: 'all', sent_count: expect.any(Number) });

      const notif = await prisma.notification.findFirst({ where: { userId: clientId } });
      expect(notif?.body).toBe('Привет всем!');
    });

    it('sends push to a group', async () => {
      const res = await request(server())
        .post('/v1/push')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ body: 'Для группы!', audience_type: 'group', audience_group_id: groupId })
        .expect(202);

      expect(res.body.sent_count).toBeGreaterThanOrEqual(1);
    });

    it('returns 400 when audience_group_id is missing for group type', async () => {
      await request(server())
        .post('/v1/push')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ body: 'Без группы', audience_type: 'group' })
        .expect(400);
    });

    it('returns 403 for non-admin', async () => {
      await request(server())
        .post('/v1/push')
        .set('Authorization', `Bearer ${clientToken}`)
        .send({ body: 'X', audience_type: 'all' })
        .expect(403);
    });
  });

  describe('GET /me/notifications', () => {
    it('returns notifications for authenticated client', async () => {
      const res = await request(server())
        .get('/v1/me/notifications')
        .set('Authorization', `Bearer ${clientToken}`)
        .expect(200);

      expect(res.body.data.length).toBeGreaterThan(0);
      expect(res.body.data[0]).toMatchObject({ body: expect.any(String), is_read: false });
    });
  });

  describe('PATCH /me/notifications', () => {
    it('marks all notifications as read', async () => {
      const res = await request(server())
        .patch('/v1/me/notifications')
        .set('Authorization', `Bearer ${clientToken}`)
        .send({ all: true })
        .expect(200);

      expect(res.body.data.every((n: { is_read: boolean }) => n.is_read)).toBe(true);
    });
  });
});
