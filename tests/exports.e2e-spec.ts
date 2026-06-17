import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { createApp } from './helpers/app.helper';
import { resetDb } from './helpers/db.helper';
import { seedUser, signJwt } from './helpers/auth.helper';

describe('Exports (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let adminToken: string;
  let clientToken: string;

  const server = () => app.getHttpServer();

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    await resetDb(prisma);

    const admin = await seedUser(prisma, { role: 'admin', name: 'Экспорт Тест', login: 'exports_admin', password: 'pass12345' });
    adminToken = await signJwt(app, { sub: admin.id, role: 'admin' });

    const group = await prisma.loyaltyGroup.create({ data: { name: 'Серебро', cashbackPct: 7, bonusLifetimeDays: 365 } });

    const client = await prisma.user.create({
      data: {
        role: 'client',
        name: 'Экспорт Клиент',
        phone: '+79160000030',
        email: 'export@test.com',
        clientLoyalty: { create: { groupId: group.id, balance: 200, lifetimeEarned: 300 } },
      },
    });
    clientToken = await signJwt(app, { sub: client.id, role: 'client' });
  });

  afterAll(async () => {
    await resetDb(prisma);
    await app.close();
  });

  const expectCsv = (res: request.Response, ...headers: string[]) => {
    expect(res.headers['content-type']).toContain('text/csv');
    for (const h of headers) expect(res.text.split('\n')[0]).toContain(h);
  };

  it('exports clients CSV with correct headers and data', async () => {
    const res = await request(server())
      .get('/v1/exports/clients')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expectCsv(res, 'id', 'name', 'phone', 'email', 'balance');
    expect(res.text).toContain('Экспорт Клиент');
  });

  it('exports balances CSV', async () => {
    const res = await request(server())
      .get('/v1/exports/balances')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expectCsv(res, 'client_id', 'name', 'balance', 'lifetime_earned');
  });

  it('exports transactions CSV', async () => {
    const res = await request(server())
      .get('/v1/exports/transactions')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expectCsv(res, 'id', 'client_name', 'type', 'amount');
  });

  it('exports action-log CSV', async () => {
    const res = await request(server())
      .get('/v1/exports/action-log')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expectCsv(res, 'id', 'actor_name', 'action', 'target_type');
  });

  it('returns 400 for unknown export type', async () => {
    await request(server())
      .get('/v1/exports/unknown-type')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(400);
  });

  it('returns 403 for client', async () => {
    await request(server())
      .get('/v1/exports/clients')
      .set('Authorization', `Bearer ${clientToken}`)
      .expect(403);
  });

  it('returns 401 without token', async () => {
    await request(server()).get('/v1/exports/clients').expect(401);
  });
});
