import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { createApp } from './helpers/app.helper';
import { resetDb } from './helpers/db.helper';
import { loginAs, seedUser, signJwt } from './helpers/auth.helper';

describe('SiteContent (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let adminToken: string;
  let clientToken: string;

  const server = () => app.getHttpServer();

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    await resetDb(prisma);

    await seedUser(prisma, { role: 'admin', name: 'Site Content Admin', login: 'site_content_admin', password: 'admin12345' });
    adminToken = await loginAs(app, { login: 'site_content_admin', password: 'admin12345' });

    const client = await prisma.user.create({ data: { role: 'client', name: '', phone: '+79165554488' } });
    clientToken = await signJwt(app, { sub: client.id, role: 'client' });
  });

  afterAll(async () => {
    await resetDb(prisma);
    await app.close();
  });

  it('returns empty content by default (unauthenticated)', async () => {
    const res = await request(server()).get('/v1/site/content').expect(200);
    expect(res.body).toEqual({ hero_title: null, hero_subtitle: null, about_text: null, phone: null, whatsapp_phone: null });
  });

  describe('PUT /site/content', () => {
    it('rejects non-admin', async () => {
      await request(server())
        .put('/v1/site/content')
        .set('Authorization', `Bearer ${clientToken}`)
        .send({ hero_title: 'X' })
        .expect(403);
    });

    it('updates the singleton content', async () => {
      const res = await request(server())
        .put('/v1/site/content')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ hero_title: 'Лучшие торты в Калуге', hero_subtitle: 'На любой праздник', phone: '+7 (800) 123-45-67' })
        .expect(200);

      expect(res.body).toMatchObject({ hero_title: 'Лучшие торты в Калуге', hero_subtitle: 'На любой праздник' });
    });

    it('persists partial updates without overwriting other fields', async () => {
      await request(server())
        .put('/v1/site/content')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ hero_title: 'Новый заголовок' })
        .expect(200);

      const res = await request(server()).get('/v1/site/content').expect(200);
      expect(res.body.hero_title).toBe('Новый заголовок');
      expect(res.body.hero_subtitle).toBe('На любой праздник');
    });
  });
});
