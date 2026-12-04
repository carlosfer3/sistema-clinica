import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('AppController (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    process.env.JWT_SECRET = 'test-only-secret-with-at-least-32-characters';
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue({})
      .compile();

    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();
  });

  it('/api (GET)', () => {
    return request(app.getHttpServer())
      .get('/api')
      .expect(200)
      .expect('Hello World!');
  });

  it('does not expose the unprefixed route', async () => {
    await request(app.getHttpServer()).get('/').expect(404);
  });

  afterEach(async () => {
    await app.close();
  });
});

describe('GET /api/health (e2e)', () => {
  async function appWith(prisma: object) {
    process.env.JWT_SECRET = 'test-only-secret-with-at-least-32-characters';
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .compile();
    const app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();
    return app;
  }

  it('is public and returns ok when the database answers SELECT 1', async () => {
    const app = await appWith({ $queryRaw: async () => [{ '?column?': 1 }] });
    await request(app.getHttpServer())
      .get('/api/health')
      .expect(200)
      .expect({ status: 'ok', db: 'ok', version: '0.2.0' });
    await app.close();
  });

  it('reports the deployed version from APP_VERSION', async () => {
    process.env.APP_VERSION = '0.3.0-demo';
    try {
      const app = await appWith({ $queryRaw: async () => [{ '?column?': 1 }] });
      await request(app.getHttpServer())
        .get('/api/health')
        .expect(200)
        .expect({ status: 'ok', db: 'ok', version: '0.3.0-demo' });
      await app.close();
    } finally {
      delete process.env.APP_VERSION;
    }
  });

  it('returns 503 when the database fails', async () => {
    const app = await appWith({
      $queryRaw: async () => {
        throw new Error('down');
      },
    });
    await request(app.getHttpServer()).get('/api/health').expect(503);
    await app.close();
  });
});
