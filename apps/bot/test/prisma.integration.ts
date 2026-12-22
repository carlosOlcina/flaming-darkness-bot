import { randomUUID } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { NestFactory } from '@nestjs/core';
import { Pool } from 'pg';
import { runPrisma } from './prisma-cli.js';
import { requireTestDatabaseUrl } from './prisma-test-database.js';

const databaseUrl = requireTestDatabaseUrl(process.env.TEST_DATABASE_URL);

describe('PostgreSQL integration', () => {
  it('resolves one compiled Prisma service through Nest and queries PostgreSQL', async () => {
    vi.stubEnv('DATABASE_URL', databaseUrl);
    try {
      const appModulePath = new URL('../dist/app.module.js', import.meta.url)
        .href;
      const servicePath = new URL(
        '../dist/prisma/prisma.service.js',
        import.meta.url,
      ).href;
      const { AppModule } = (await import(
        appModulePath
      )) as typeof import('../src/app.module.js');
      const { PrismaService } = (await import(
        servicePath
      )) as typeof import('../src/prisma/prisma.service.js');
      const context = await NestFactory.createApplicationContext(AppModule, {
        logger: false,
        abortOnError: false,
      });
      try {
        const service = context.get(PrismaService);
        expect(context.get(PrismaService)).toBe(service);
        expect(await service.$queryRaw`SELECT 1 AS value`).toEqual([
          { value: 1 },
        ]);
      } finally {
        await context.close();
      }
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('deploys the current schema without domain migrations', () => {
    expect(runPrisma(['migrate', 'deploy'], databaseUrl)).toContain(
      'No pending migrations',
    );
  });

  it('applies a temporary migration only once and preserves its data', async () => {
    const schemaName = `migration_probe_${randomUUID().replaceAll('-', '')}`;
    const fixtureUrl = new URL(databaseUrl);
    fixtureUrl.searchParams.set('schema', schemaName);
    const directory = mkdtempSync(join(tmpdir(), 'prisma-migration-'));
    const pool = new Pool({
      connectionString: databaseUrl,
      connectionTimeoutMillis: 5000,
    });
    try {
      const schemaPath = join(directory, 'schema.prisma');
      const configPath = join(directory, 'prisma.config.ts');
      const migrationDirectory = join(
        directory,
        'migrations',
        '20260101000000_probe',
      );
      mkdirSync(migrationDirectory, { recursive: true });
      writeFileSync(
        schemaPath,
        'datasource db {\n  provider = "postgresql"\n}\nmodel MigrationProbe {\n  id Int @id\n}\n',
      );
      writeFileSync(
        configPath,
        'export default { schema: "./schema.prisma", migrations: { path: "./migrations" }, datasource: { url: process.env.DATABASE_URL } };\n',
      );
      const migrationFile = join(migrationDirectory, 'migration.sql');
      runPrisma(
        [
          'migrate',
          'diff',
          '--from-empty',
          '--to-schema',
          schemaPath,
          '--script',
          '--output',
          migrationFile,
          '--config',
          configPath,
        ],
        fixtureUrl.toString(),
      );

      const deploy = () =>
        runPrisma(
          ['migrate', 'deploy', '--config', configPath],
          fixtureUrl.toString(),
        );
      expect(deploy()).toContain('20260101000000_probe');
      await pool.query(
        `INSERT INTO "${schemaName}"."MigrationProbe" (id) VALUES ($1)`,
        [42],
      );
      expect(deploy()).toContain('No pending migrations');
      expect(
        runPrisma(
          ['migrate', 'status', '--config', configPath],
          fixtureUrl.toString(),
        ),
      ).toContain('Database schema is up to date');
      const data = await pool.query<{ id: number }>(
        `SELECT id FROM "${schemaName}"."MigrationProbe"`,
      );
      expect(data.rows).toEqual([{ id: 42 }]);
      const history = await pool.query<{ count: number }>(
        `SELECT count(*)::int AS count FROM "${schemaName}"."_prisma_migrations" WHERE migration_name = $1 AND finished_at IS NOT NULL`,
        ['20260101000000_probe'],
      );
      expect(history.rows).toEqual([{ count: 1 }]);
    } finally {
      try {
        await pool.query(`DROP SCHEMA IF EXISTS "${schemaName}" CASCADE`);
      } finally {
        await pool.end();
        rmSync(directory, { recursive: true, force: true });
      }
    }
  });
});
