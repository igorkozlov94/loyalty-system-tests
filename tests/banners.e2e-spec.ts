import { NestExpressApplication } from '@nestjs/platform-express';
import { rmSync } from 'node:fs';
import request from 'supertest';
import { BANNER_UPLOAD_DIR } from '../src/banners/banners.multer';
import { PrismaService } from '../src/prisma/prisma.service';
import { createApp } from './helpers/app.helper';
import { resetDb } from './helpers/db.helper';
import { loginAs, seedUser, signJwt } from './helpers/auth.helper';

describe('Banners (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let adminToken: string;
  let clientToken: string;
  let bannerId: string;

  const server = () => app.getHttpServer();

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    await resetDb(prisma);

    await seedUser(prisma, { role: 'admin', name: 'Banners Admin', login: 'banners_admin', password: 'admin12345' });
    adminToken = await loginAs(app, { login: 'banners_admin', password: 'admin12345' });

    const client = await prisma.user.create({ data: { role: 'client', name: '', phone: '+79165554455' } });
    clientToken = await signJwt(app, { sub: client.id, role: 'client' });
  });

  afterAll(async () => {
    await resetDb(prisma);
    await app.close();
    rmSync(BANNER_UPLOAD_DIR, { recursive: true, force: true });
  });

  it('returns 401 without token', async () => {
    await request(server()).get('/v1/banners').expect(401);
  });

  it('returns an empty list initially', async () => {
    const res = await request(server())
      .get('/v1/banners')
      .set('Authorization', `Bearer ${clientToken}`)
      .expect(200);
    expect(res.body).toEqual({ data: [] });
  });

  describe('POST /banners', () => {
    it('rejects non-admin', async () => {
      await request(server())
        .post('/v1/banners')
        .set('Authorization', `Bearer ${clientToken}`)
        .field('title', 'Акция')
        .expect(403);
    });

    it('creates a banner (no image, is_published defaults to false)', async () => {
      const res = await request(server())
        .post('/v1/banners')
        .set('Authorization', `Bearer ${adminToken}`)
        .field('title', 'Скидка 20%')
        .expect(201);

      expect(res.body).toMatchObject({ title: 'Скидка 20%', image_url: null, is_published: false });
      bannerId = res.body.id;
    });

    it('creates a banner with uploaded image and serves it statically', async () => {
      const res = await request(server())
        .post('/v1/banners')
        .set('Authorization', `Bearer ${adminToken}`)
        .field('title', 'Новинка')
        .field('is_published', 'true')
        .attach('image', Buffer.from('fake-image'), { filename: 'banner.png', contentType: 'image/png' })
        .expect(201);

      expect(res.body.image_url).toMatch(/^\/uploads\/banners\/.+\.png$/);
      await request(server()).get(res.body.image_url).expect(200);
    });

    it('rejects non-image files', async () => {
      await request(server())
        .post('/v1/banners')
        .set('Authorization', `Bearer ${adminToken}`)
        .field('title', 'Doc')
        .attach('image', Buffer.from('data'), { filename: 'doc.txt', contentType: 'text/plain' })
        .expect(400);
    });
  });

  describe('GET /banners visibility', () => {
    it('hides unpublished banners from non-admins', async () => {
      const res = await request(server())
        .get('/v1/banners')
        .set('Authorization', `Bearer ${clientToken}`)
        .expect(200);
      const titles = res.body.data.map((b: { title: string }) => b.title);
      expect(titles).not.toContain('Скидка 20%');
      expect(titles).toContain('Новинка');
    });

    it('shows all banners (incl. unpublished) to admins', async () => {
      const res = await request(server())
        .get('/v1/banners')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      const titles = res.body.data.map((b: { title: string }) => b.title);
      expect(titles).toContain('Скидка 20%');
    });
  });

  describe('PATCH /banners/:id', () => {
    it('updates fields', async () => {
      const res = await request(server())
        .patch(`/v1/banners/${bannerId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .field('title', 'Скидка 30%')
        .field('is_published', 'true')
        .expect(200);

      expect(res.body).toMatchObject({ id: bannerId, title: 'Скидка 30%', is_published: true });
    });

    it('returns 404 for unknown id', async () => {
      await request(server())
        .patch('/v1/banners/00000000-0000-0000-0000-000000000000')
        .set('Authorization', `Bearer ${adminToken}`)
        .field('title', 'X')
        .expect(404);
    });
  });

  describe('DELETE /banners/:id', () => {
    it('deletes the banner', async () => {
      await request(server())
        .delete(`/v1/banners/${bannerId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(204);
    });

    it('returns 404 on second delete', async () => {
      await request(server())
        .delete(`/v1/banners/${bannerId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(404);
    });
  });
});
