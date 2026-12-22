import { requireDatabaseUrl } from '../src/prisma/database-url.js';

export function requireTestDatabaseUrl(value: string | undefined): string {
  try {
    const url = new URL(requireDatabaseUrl(value));
    if (
      !['127.0.0.1', 'localhost'].includes(url.hostname) ||
      url.pathname !== '/flaming_darkness_test' ||
      !url.port ||
      url.search ||
      url.hash
    ) {
      throw new Error('Invalid integration database');
    }
    return url.toString();
  } catch {
    throw new Error(
      'TEST_DATABASE_URL must identify a dedicated local flaming_darkness_test database',
    );
  }
}
