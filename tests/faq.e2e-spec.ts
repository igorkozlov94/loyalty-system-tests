import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { createApp } from './helpers/app.helper';
import { resetDb } from './helpers/db.helper';
import { loginAs, seedUser, signJwt } from './helpers/auth.helper';

describe('FAQ (e2e)', () => {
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

    await seedUser(prisma, { role: 'admin', name: 'Faq Admin', login: 'faq_admin', password: 'admin12345' });
    adminToken = await loginAs(app, { login: 'faq_admin', password: 'admin12345' });

    const client = await prisma.user.create({ data: { role: 'client', name: '', phone: '+79165554499' } });
    clientToken = await signJwt(app, { sub: client.id, role: 'client' });
  });

  afterAll(async () => {
    await resetDb(prisma);
    await app.close();
  });

  it('returns empty list initially', async () => {
    const res = await request(server()).get('/v1/site/faq').expect(200);
    expect(res.body).toEqual({ data: [] });
  });

  describe('POST /site/faq', () => {
    it('rejects non-admin', async () => {
      await request(server())
        .post('/v1/site/faq')
        .set('Authorization', `Bearer ${clientToken}`)
        .send({ question: 'Q', answer: 'A' })
        .expect(403);
    });

    it('creates a published FAQ item', async () => {
      const res = await request(server())
        .post('/v1/site/faq')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ question: 'Как заказать торт?', answer: 'Через сайт' })
        .expect(201);

      expect(res.body).toMatchObject({ question: 'Как заказать торт?', answer: 'Через сайт', is_published: true });
      itemId = res.body.id;
    });

    it('creates a draft FAQ item (is_published: false)', async () => {
      const res = await request(server())
        .post('/v1/site/faq')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ question: 'Черновик', answer: 'Скрыт', is_published: false })
        .expect(201);

      expect(res.body.is_published).toBe(false);
    });
  });

  describe('GET /site/faq visibility', () => {
    it('hides unpublished items from non-admins', async () => {
      const res = await request(server())
        .get('/v1/site/faq')
        .set('Authorization', `Bearer ${clientToken}`)
        .expect(200);
      const questions = res.body.data.map((i: { question: string }) => i.question);
      expect(questions).not.toContain('Черновик');
      expect(questions).toContain('Как заказать торт?');
    });
  });

  describe('PATCH /site/faq/:id', () => {
    it('updates answer and sort_order', async () => {
      const res = await request(server())
        .patch(`/v1/site/faq/${itemId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ answer: 'Через сайт или приложение', sort_order: 5 })
        .expect(200);

      expect(res.body).toMatchObject({ id: itemId, answer: 'Через сайт или приложение', sort_order: 5 });
    });

    it('returns 404 for unknown id', async () => {
      await request(server())
        .patch('/v1/site/faq/00000000-0000-0000-0000-000000000000')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ answer: 'X' })
        .expect(404);
    });
  });

  describe('DELETE /site/faq/:id', () => {
    it('deletes the item', async () => {
      await request(server())
        .delete(`/v1/site/faq/${itemId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(204);
    });

    it('returns 404 on second delete', async () => {
      await request(server())
        .delete(`/v1/site/faq/${itemId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(404);
    });
  });
});
