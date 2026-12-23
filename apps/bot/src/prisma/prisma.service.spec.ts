import { Test } from '@nestjs/testing';
import { createPrismaAdapter } from '@flaming-darkness/database';
import { PrismaModule } from './prisma.module.js';
import { PrismaService } from './prisma.service.js';

const clientMocks = vi.hoisted(() => ({
  $connect: vi.fn().mockResolvedValue(undefined),
  $queryRaw: vi.fn().mockResolvedValue([{ value: 1 }]),
  $disconnect: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('@flaming-darkness/database', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@flaming-darkness/database')>();
  return {
    ...actual,
    createPrismaAdapter: vi.fn(actual.createPrismaAdapter),
    PrismaClient: class {
      $connect = clientMocks.$connect;
      $queryRaw = clientMocks.$queryRaw;
      $disconnect = clientMocks.$disconnect;
    },
  };
});

const databaseUrl = 'postgresql://user:secret@localhost/app?sslmode=require';

describe('PrismaService', () => {
  beforeEach(() => {
    vi.stubEnv('DATABASE_URL', databaseUrl);
    vi.clearAllMocks();
  });

  afterEach(() => vi.unstubAllEnvs());

  it('passes DATABASE_URL to the PostgreSQL adapter', () => {
    const service = new PrismaService();
    expect(createPrismaAdapter).toHaveBeenCalledWith(databaseUrl);
    expect(service).toBeInstanceOf(PrismaService);
  });

  it('rejects startup with a missing URL before constructing the adapter', () => {
    vi.stubEnv('DATABASE_URL', undefined);
    expect(() => new PrismaService()).toThrow('DATABASE_URL is required');
    expect(createPrismaAdapter).toHaveBeenCalledWith(undefined);
  });

  it('connects once, queries PostgreSQL and disconnects Prisma when Nest closes its module', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [PrismaModule],
    }).compile();
    const service = moduleRef.get(PrismaService);
    await moduleRef.init();
    expect(moduleRef.get(PrismaService)).toBe(service);
    expect(clientMocks.$connect).toHaveBeenCalledTimes(1);
    expect(clientMocks.$queryRaw).toHaveBeenCalledWith(['SELECT 1 AS value']);
    await moduleRef.close();
    expect(clientMocks.$disconnect).toHaveBeenCalledTimes(1);
  }, 15_000);

  it.each(['$connect', '$queryRaw'] as const)(
    'rejects startup and disconnects when PostgreSQL is unavailable during %s',
    async (method) => {
      const service = new PrismaService();
      clientMocks[method].mockRejectedValueOnce(new Error(databaseUrl));
      await expect(service.onModuleInit()).rejects.toThrow(
        /^PostgreSQL connection unavailable$/,
      );
      expect(clientMocks.$disconnect).toHaveBeenCalledTimes(1);
    },
  );

  it('reports a cleanup failure without exposing the driver error', async () => {
    const service = new PrismaService();
    clientMocks.$connect.mockRejectedValueOnce(new Error(databaseUrl));
    clientMocks.$disconnect.mockRejectedValueOnce(new Error(databaseUrl));
    await expect(service.onModuleInit()).rejects.toThrow(
      /^PostgreSQL connection unavailable and cleanup failed$/,
    );
  });

  it('reports a closing failure without exposing credentials', async () => {
    const service = new PrismaService();
    clientMocks.$disconnect.mockRejectedValueOnce(new Error(databaseUrl));
    await expect(service.onModuleDestroy()).rejects.toThrow(
      /^PostgreSQL connection could not be closed$/,
    );
  });
});
