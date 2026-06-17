import { ValidationPipe } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { Test, TestingModuleBuilder } from '@nestjs/testing';
import { join } from 'node:path';
import { AppModule } from '../../src/app.module';

/**
 * Bootstraps the NestJS application for e2e tests.
 * Pass an optional `configure` callback to override providers (e.g. mock NotificationsService).
 */
export async function createApp(
  configure?: (builder: TestingModuleBuilder) => TestingModuleBuilder,
): Promise<NestExpressApplication> {
  let builder = Test.createTestingModule({ imports: [AppModule] });
  if (configure) builder = configure(builder);
  const fixture = await builder.compile();

  const app = fixture.createNestApplication<NestExpressApplication>();
  app.setGlobalPrefix('v1');
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  app.useStaticAssets(join(process.cwd(), 'uploads'), { prefix: '/uploads' });
  await app.init();

  return app;
}
