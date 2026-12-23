import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

export const databaseDirectory = fileURLToPath(
  new URL('../../../packages/database/', import.meta.url),
);
const require = createRequire(
  new URL('../../../packages/database/package.json', import.meta.url),
);
export const botDirectory = fileURLToPath(new URL('../', import.meta.url));

export function runPrisma(args: string[], databaseUrl = ''): string {
  return execFileSync(
    process.execPath,
    [require.resolve('prisma/build/index.js'), ...args],
    {
      cwd: databaseDirectory,
      env: { ...process.env, DATABASE_URL: databaseUrl },
      encoding: 'utf8',
      timeout: 30000,
    },
  );
}
