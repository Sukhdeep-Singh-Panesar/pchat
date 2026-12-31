import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';

describe('AppController (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleFixture: TestingModule =
        await Test.createTestingModule({
          imports: [AppModule],
        }).compile();

    app = moduleFixture.createNestApplication({
      bodyParser: false,
    });

    await app.init();
  });

  it('GET / returns a public response', async () => {
    await request(app.getHttpServer())
        .get('/')
        .expect(200)
        .expect('Hello World!');
  });

  it('GET /health returns API status', async () => {
    await request(app.getHttpServer())
        .get('/health')
        .expect(200)
        .expect({
          status: 'ok',
          service: 'pchat-api',
          database: 'ok',
        });
  });

  it('GET /users is no longer available', async () => {
    await request(app.getHttpServer())
        .get('/users')
        .expect(404);
  });

  it('POST /users is no longer available', async () => {
    await request(app.getHttpServer())
        .post('/users')
        .send({})
        .expect(404);
  });

  it('returns no session for an anonymous user', async () => {
    await request(app.getHttpServer())
        .get('/api/auth/get-session')
        .expect(200)
        .expect('null');
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });
});
