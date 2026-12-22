import { requireTestDatabaseUrl } from './prisma-test-database.js';

const testUrl =
  'postgresql://test:password@127.0.0.1:55432/flaming_darkness_test';

describe('Integration database guard', () => {
  afterEach(() => vi.unstubAllEnvs());

  it.each([testUrl, testUrl.replace('127.0.0.1', 'localhost')])(
    'accepts a dedicated local database URL',
    (url) => {
      expect(requireTestDatabaseUrl(url)).toBe(url);
    },
  );

  it.each([
    undefined,
    '',
    'not a URL',
    testUrl.replace('127.0.0.1', 'db.example.com'),
    testUrl.replace(':55432', ''),
    testUrl.replace('flaming_darkness_test', 'production'),
    `${testUrl}?host=db.example.com`,
    `${testUrl}?schema=public`,
    `${testUrl}#fragment`,
  ])('rejects unsafe integration targets before connecting', (url) => {
    vi.stubEnv('DATABASE_URL', testUrl);
    expect(() => requireTestDatabaseUrl(url)).toThrow(
      /^TEST_DATABASE_URL must identify a dedicated local flaming_darkness_test database$/,
    );
  });
});
