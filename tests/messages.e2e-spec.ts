import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { createApp } from './helpers/app.helper';
import { resetDb } from './helpers/db.helper';
import { seedUser, signJwt } from './helpers/auth.helper';

describe('Messages (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let adminToken: string;
  let clientToken: string;

  const server = () => app.getHttpServer();

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    await resetDb(prisma);

    const admin = await seedUser(prisma, { role: 'admin', name: 'Сообщения Тест', login: 'messages_admin', password: 'pass12345' });
    adminToken = await signJwt(app, { sub: admin.id, role: 'admin' });

    const client = await prisma.user.create({ data: { role: 'client', name: 'Клиент', phone: '+79160000020' } });
    clientToken = await signJwt(app, { sub: client.id, role: 'client' });

    await prisma.serviceMessage.createMany({
      data: [
        { channel: 'sms', type: 'login_code', recipientAddress: '+79161111111', status: 'delivered', deliveredAt: new Date() },
        { channel: 'email', type: 'service', recipientAddress: 'test@example.com', status: 'pending' },
        { channel: 'sms', type: 'access_recovery', recipientAddress: '+79162222222', status: 'error', errorCode: 'NETWORK_ERROR' },
      ],
    });
  });

  afterAll(async () => {
    await resetDb(prisma);
    await app.close();
  });

  describe('GET /messages', () => {
    it('returns messages list with summary and pagination', async () => {
      const res = await request(server())
        .get('/v1/messages')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body.data.length).toBeGreaterThanOrEqual(3);
      expect(res.body.summary).toMatchObject({
        total: expect.any(Number),
        delivered: expect.any(Number),
        errors: expect.any(Number),
        sms_total: expect.any(Number),
        email_total: expect.any(Number),
      });
    });

    it('filters by channel=sms', async () => {
      const res = await request(server())
        .get('/v1/messages?channel=sms')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body.data.every((m: { channel: string }) => m.channel === 'sms')).toBe(true);
    });

    it('filters by status=error', async () => {
      const res = await request(server())
        .get('/v1/messages?status=error')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body.data.every((m: { status: string }) => m.status === 'error')).toBe(true);
    });

    it('returns 403 for client', async () => {
      await request(server())
        .get('/v1/messages')
        .set('Authorization', `Bearer ${clientToken}`)
        .expect(403);
    });

    it('returns 401 without token', async () => {
      await request(server()).get('/v1/messages').expect(401);
    });
  });
});
