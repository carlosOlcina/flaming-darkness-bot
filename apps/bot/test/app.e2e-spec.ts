import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('AppController (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    vi.stubEnv('DATABASE_URL', undefined);
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [
        AppModule.register(
          {
            mode: 'mock',
            guildId: '123456789012345678',
          },
          {
            mode: 'mock',
            guildId: '123456789012345678',
            adminRoleId: '123456789012345679',
            webOrigin: 'http://localhost:5173',
            secureCookies: false,
          },
        ),
      ],
    })
      .overrideProvider(PrismaService)
      .useValue({})
      .compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  it('R3 GET / works with isolated persistence', () => {
    return request(app.getHttpServer())
      .get('/')
      .expect(200)
      .expect('Hello World!');
  });

  afterEach(async () => {
    await app.close();
    vi.unstubAllEnvs();
  });
});
