import { NestExpressApplication } from '@nestjs/platform-express';
import { Prisma } from '@prisma/client';
import { rmSync } from 'node:fs';
import request from 'supertest';
import { BANNER_UPLOAD_DIR } from '../src/banners/banners.multer';
import { CATALOG_UPLOAD_DIR } from '../src/catalog/catalog.multer';
import { PrismaService } from '../src/prisma/prisma.service';
import { loginAs, seedUser, signJwt } from './helpers/auth.helper';
import { createApp } from './helpers/app.helper';
import { resetDb } from './helpers/db.helper';

interface ActionLogEntry {
  action: string;
  value_before: { name?: string; title?: string } | null;
  value_after: { name?: string; title?: string } | null;
  actor_name: string;
  actor_role: string;
}

describe('ActionLog (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let adminToken: string;
  let clientToken: string;
  let sellerUserId: string;

  const server = () => app.getHttpServer();

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    await resetDb(prisma);

    await seedUser(prisma, {
      role: 'admin',
      name: 'Action Log Admin',
      login: 'action_log_admin',
      password: 'admin12345',
    });
    adminToken = await loginAs(app, { login: 'action_log_admin', password: 'admin12345' });

    const clientUser = await prisma.user.create({
      data: { role: 'client', name: '', phone: '+79165554466' },
    });
    clientToken = await signJwt(app, { sub: clientUser.id, role: 'client' });

    // Seed action log via API so real action log entries are created
    const item = await request(server())
      .post('/v1/catalog')
      .set('Authorization', `Bearer ${adminToken}`)
      .field('name', 'Тестовая услуга')
      .field('price_label', '1000 ₽');

    await request(server())
      .patch(`/v1/catalog/${item.body.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .field('name', 'Тестовая услуга обновлена');

    const banner = await request(server())
      .post('/v1/banners')
      .set('Authorization', `Bearer ${adminToken}`)
      .field('title', 'Тестовый баннер');

    await request(server())
      .delete(`/v1/banners/${banner.body.id}`)
      .set('Authorization', `Bearer ${adminToken}`);

    const seller = await prisma.user.create({
      data: { role: 'seller', name: 'Продавец Иванов', phone: '+79165554477' },
    });
    sellerUserId = seller.id;
    await prisma.actionLog.create({
      data: {
        actorId: seller.id,
        action: 'seller.scan_qr',
        targetType: 'client',
        comment: 'Тестовое действие продавца',
        valueBefore: Prisma.JsonNull,
        valueAfter: Prisma.JsonNull,
      },
    });
  });

  afterAll(async () => {
    await resetDb(prisma);
    await app.close();
    rmSync(CATALOG_UPLOAD_DIR, { recursive: true, force: true });
    rmSync(BANNER_UPLOAD_DIR, { recursive: true, force: true });
  });

  it('returns 401 without token', async () => {
    await request(server()).get('/v1/action-log').expect(401);
  });

  it('returns 403 for non-admin', async () => {
    await request(server())
      .get('/v1/action-log')
      .set('Authorization', `Bearer ${clientToken}`)
      .expect(403);
  });

  it('returns paginated entries ordered newest first', async () => {
    const res = await request(server())
      .get('/v1/action-log')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.pagination.total).toBe(5);
    const actions: string[] = res.body.data.map((e: { action: string }) => e.action);
    expect(actions).toEqual([
      'seller.scan_qr',
      'banner.delete',
      'banner.create',
      'catalog_item.update',
      'catalog_item.create',
    ]);
  });

  it('records value_before/value_after snapshots correctly', async () => {
    const res = await request(server())
      .get('/v1/action-log')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    const byAction = (action: string): ActionLogEntry =>
      (res.body.data as ActionLogEntry[]).find((e) => e.action === action)!;

    expect(byAction('catalog_item.create').value_before).toBeNull();
    expect(byAction('catalog_item.create').value_after!.name).toBe('Тестовая услуга');
    expect(byAction('catalog_item.update').value_before!.name).toBe('Тестовая услуга');
    expect(byAction('catalog_item.update').value_after!.name).toBe('Тестовая услуга обновлена');
    expect(byAction('banner.delete').value_before!.title).toBe('Тестовый баннер');
    expect(byAction('catalog_item.create').actor_name).toBe('Action Log Admin');
  });

  it('filters by role', async () => {
    const res = await request(server())
      .get('/v1/action-log?role=seller')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.pagination.total).toBe(1);
    expect(res.body.data[0].action).toBe('seller.scan_qr');
  });

  it('filters by actor_id', async () => {
    const res = await request(server())
      .get(`/v1/action-log?actor_id=${sellerUserId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.pagination.total).toBe(1);
    expect(res.body.data[0].actor_role).toBe('seller');
  });

  it('returns 400 for invalid UUID actor_id', async () => {
    await request(server())
      .get('/v1/action-log?actor_id=not-a-uuid')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(400);
  });
});
