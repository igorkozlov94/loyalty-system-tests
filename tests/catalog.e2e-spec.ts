import { NestExpressApplication } from '@nestjs/platform-express';
import { rmSync } from 'node:fs';
import request from 'supertest';
import { CATALOG_UPLOAD_DIR } from '../src/catalog/catalog.multer';
import { PrismaService } from '../src/prisma/prisma.service';
import { createApp } from './helpers/app.helper';
import { resetDb } from './helpers/db.helper';
import { loginAs, seedUser, signJwt } from './helpers/auth.helper';

describe('Catalog (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let adminToken: string;
  let clientToken: string;
  let itemId: string;

  const server = () => app.getHttpServer();

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    await resetDb(prisma);

    await seedUser(prisma, { role: 'admin', name: 'Catalog Admin', login: 'catalog_admin', password: 'admin12345' });
    adminToken = await loginAs(app, { login: 'catalog_admin', password: 'admin12345' });

    const client = await prisma.user.create({ data: { role: 'client', name: '', phone: '+79165554433' } });
    clientToken = await signJwt(app, { sub: client.id, role: 'client' });
  });

  afterAll(async () => {
    await resetDb(prisma);
    await app.close();
    rmSync(CATALOG_UPLOAD_DIR, { recursive: true, force: true });
  });

  it('returns an empty list for anonymous users initially', async () => {
    const res = await request(server()).get('/v1/catalog').expect(200);
    expect(res.body).toEqual({ data: [] });
  });

  describe('POST /catalog', () => {
    it('rejects non-admin', async () => {
      await request(server())
        .post('/v1/catalog')
        .set('Authorization', `Bearer ${clientToken}`)
        .field('name', 'Стрижка')
        .field('price_label', '1500 ₽')
        .expect(403);
    });

    it('creates an item (no image, is_published defaults to true)', async () => {
      const res = await request(server())
        .post('/v1/catalog')
        .set('Authorization', `Bearer ${adminToken}`)
        .field('name', 'Стрижка')
        .field('price_label', '1500 ₽')
        .expect(201);

      expect(res.body).toMatchObject({ name: 'Стрижка', price_label: '1500 ₽', image_url: null, is_published: true });
      itemId = res.body.id;
    });

    it('creates an item with uploaded image', async () => {
      const res = await request(server())
        .post('/v1/catalog')
        .set('Authorization', `Bearer ${adminToken}`)
        .field('name', 'Маникюр')
        .field('price_label', '2000 ₽')
        .attach('image', Buffer.from('fake'), { filename: 'manicure.png', contentType: 'image/png' })
        .expect(201);

      expect(res.body.image_url).toMatch(/^\/uploads\/catalog\/.+\.png$/);
    });

    it('enforces the max-4-hits limit', async () => {
      for (const name of ['Hit1', 'Hit2', 'Hit3', 'Hit4']) {
        await request(server())
          .post('/v1/catalog')
          .set('Authorization', `Bearer ${adminToken}`)
          .field('name', name)
          .field('price_label', '500 ₽')
          .field('is_hit', 'true')
          .expect(201);
      }

      const res = await request(server())
        .post('/v1/catalog')
        .set('Authorization', `Bearer ${adminToken}`)
        .field('name', 'Hit5')
        .field('price_label', '500 ₽')
        .field('is_hit', 'true')
        .expect(422);

      expect(res.body.message).toMatch(/лимит хитов/);
    });
  });

  describe('GET /catalog visibility', () => {
    it('hides unpublished items from anonymous', async () => {
      await request(server())
        .post('/v1/catalog')
        .set('Authorization', `Bearer ${adminToken}`)
        .field('name', 'Черновик')
        .field('price_label', '0')
        .field('is_published', 'false');

      const res = await request(server()).get('/v1/catalog').expect(200);
      const names = res.body.data.map((i: { name: string }) => i.name);
      expect(names).not.toContain('Черновик');
    });

    it('shows unpublished items to admin', async () => {
      const res = await request(server())
        .get('/v1/catalog')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      const names = res.body.data.map((i: { name: string }) => i.name);
      expect(names).toContain('Черновик');
    });
  });

  describe('PATCH /catalog/:id', () => {
    it('updates fields', async () => {
      const res = await request(server())
        .patch(`/v1/catalog/${itemId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .field('name', 'Стрижка модельная')
        .expect(200);

      expect(res.body).toMatchObject({ id: itemId, name: 'Стрижка модельная' });
    });

    it('returns 404 for unknown id', async () => {
      await request(server())
        .patch('/v1/catalog/00000000-0000-0000-0000-000000000000')
        .set('Authorization', `Bearer ${adminToken}`)
        .field('name', 'X')
        .expect(404);
    });
  });

  describe('DELETE /catalog/:id', () => {
    it('deletes the item', async () => {
      await request(server())
        .delete(`/v1/catalog/${itemId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(204);
    });

    it('returns 404 on second delete', async () => {
      await request(server())
        .delete(`/v1/catalog/${itemId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(404);
    });
  });
});
