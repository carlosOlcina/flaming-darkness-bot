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
      const context = await NestFactory.createApplicationContext(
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
        {
          logger: false,
          abortOnError: false,
        },
      );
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

describe('Albion catalog PostgreSQL integration', () => {
  const schemaName = `albion_catalog_${randomUUID().replaceAll('-', '')}`;
  const fixtureUrl = new URL(databaseUrl);
  fixtureUrl.searchParams.set('schema', schemaName);
  const pool = new Pool({
    connectionString: databaseUrl,
    options: `-c search_path=${schemaName}`,
    connectionTimeoutMillis: 5000,
  });
  const releaseId = randomUUID();
  const spellReleaseId = randomUUID();
  const source = 'https://github.com/ao-data/ao-bin-dumps';
  const revision = 'd277a5cf8a76535f1dccadbf35b36350ae2665aa';
  const itemHash =
    '06f2b8845f2a72683feb5c7c7229a2c7a6a57eefa71ba7af80d3a4d9b320fdcb';
  const spellHash =
    '0ca66d6feb5bf8bee9adfb7b032998e4b1a868d1b1c5f4c3f3a62d5fb229a0ca';
  const itemId = 'T4_TEST_ITEM@2';
  const skillId = 'TEST_SKILL';

  beforeAll(async () => {
    const deploy = runPrisma(['migrate', 'deploy'], fixtureUrl.toString());
    expect(deploy).toContain(
      'Applying migration `20261223000000_albion_catalog`',
    );
    await pool.query(
      `INSERT INTO "AlbionCatalogRelease" (id, source, "sourceRevision", "sourceFile", sha256)
       VALUES ($1, $2, $3, 'formatted/items.json', $4), ($5, $2, $3, 'spells.json', $6)`,
      [releaseId, source, revision, itemHash, spellReleaseId, spellHash],
    );
    await pool.query(`INSERT INTO "AlbionCategory" (code) VALUES ('weapons')`);
    await pool.query(
      `INSERT INTO "AlbionCategory" (code, "parentCode", "sortOrder") VALUES ('weapons/test', 'weapons', 10)`,
    );
    await pool.query(`INSERT INTO "EquipmentSlot" (code) VALUES ('mainhand')`);
    await pool.query(
      `INSERT INTO "AlbionItem" ("uniqueName", "categoryCode", "slotCode", tier, "enchantmentLevel", "lastSeenReleaseId")
       VALUES ($1, 'weapons/test', 'mainhand', 4, 2, $2), ('TEST_UNCLASSIFIED', NULL, NULL, NULL, NULL, $2)`,
      [itemId, releaseId],
    );
    await pool.query(
      `INSERT INTO "AlbionSkill" ("uniqueName", "lastSeenReleaseId") VALUES ($1, $2)`,
      [skillId, spellReleaseId],
    );
    await pool.query(
      `INSERT INTO "AlbionItemSkill" ("itemUniqueName", "skillUniqueName", "group", "sortOrder")
       VALUES ($1, $2, 'active:1', 0), ($1, $2, 'active:2', 1)`,
      [itemId, skillId],
    );
    await pool.query(
      `INSERT INTO "AlbionItemTranslation" ("itemUniqueName", locale, name)
       VALUES ($1, 'ES-ES', 'Equipo de prueba'), ($1, 'EN-US', 'Test equipment')`,
      [itemId],
    );
    await pool.query(
      `INSERT INTO "AlbionCategoryTranslation" ("categoryCode", locale, name)
       VALUES ('weapons/test', 'ES-ES', 'Categoría de prueba'), ('weapons/test', 'EN-US', 'Test category')`,
    );
    await pool.query(
      `INSERT INTO "AlbionSkillTranslation" ("skillUniqueName", locale, name)
       VALUES ($1, 'ES-ES', 'Habilidad de prueba'), ($1, 'EN-US', 'Test skill')`,
      [skillId],
    );
  });

  afterAll(async () => {
    try {
      await pool.query(`DROP SCHEMA IF EXISTS "${schemaName}" CASCADE`);
    } finally {
      await pool.end();
    }
  });

  it('R6/R9: deploys versioned catalog tables from empty and reruns the migration without duplicating history', async () => {
    expect(runPrisma(['migrate', 'deploy'], fixtureUrl.toString())).toContain(
      'No pending migrations',
    );
    expect(runPrisma(['migrate', 'status'], fixtureUrl.toString())).toContain(
      'Database schema is up to date',
    );
    const history = await pool.query<{ count: number }>(
      `SELECT count(*)::int AS count FROM "_prisma_migrations" WHERE migration_name = $1 AND finished_at IS NOT NULL`,
      ['20261223000000_albion_catalog'],
    );
    expect(history.rows).toEqual([{ count: 1 }]);
    const indexes = await pool.query<{ indexname: string }>(
      `SELECT indexname FROM pg_indexes WHERE schemaname = $1`,
      [schemaName],
    );
    expect(indexes.rows.map((row) => row.indexname)).toEqual(
      expect.arrayContaining([
        'AlbionCategory_parentCode_idx',
        'AlbionItem_categoryCode_tier_enchantmentLevel_idx',
        'AlbionItem_slotCode_tier_enchantmentLevel_idx',
        'AlbionItemTranslation_locale_name_idx',
        'AlbionSkillTranslation_locale_name_idx',
        'AlbionItemSkill_skillUniqueName_idx',
      ]),
    );
  });

  it('R1: records a source revision, individual file and SHA-256 without duplicate provenance', async () => {
    const releases = await pool.query(
      `SELECT source, "sourceRevision", "sourceFile", sha256 FROM "AlbionCatalogRelease" ORDER BY "sourceFile"`,
    );
    expect(releases.rows).toEqual([
      {
        source,
        sourceRevision: revision,
        sourceFile: 'formatted/items.json',
        sha256: itemHash,
      },
      {
        source,
        sourceRevision: revision,
        sourceFile: 'spells.json',
        sha256: spellHash,
      },
    ]);
    await expect(
      pool.query(
        `INSERT INTO "AlbionCatalogRelease" (id, source, "sourceRevision", "sourceFile", sha256) VALUES ($1, $2, $3, 'formatted/items.json', $4)`,
        [randomUUID(), source, revision, itemHash],
      ),
    ).rejects.toMatchObject({ code: '23505' });
    await expect(
      pool.query(
        `INSERT INTO "AlbionCatalogRelease" (id, source, "sourceRevision", "sourceFile", sha256) VALUES ($1, $2, $3, 'invalid.json', 'invalid')`,
        [randomUUID(), source, revision],
      ),
    ).rejects.toMatchObject({ code: '23514' });
  });

  it('R2/R4: persists exact item identity, optional attributes, hierarchical categories, slot and skill groups', async () => {
    const result = await pool.query(
      `SELECT i."uniqueName", i.tier, i."enchantmentLevel", i."isAvailable", c.code AS category,
        c."parentCode", s.code AS slot, a."skillUniqueName", a."group", a."sortOrder"
       FROM "AlbionItem" i JOIN "AlbionCategory" c ON i."categoryCode" = c.code
       JOIN "EquipmentSlot" s ON i."slotCode" = s.code
       JOIN "AlbionItemSkill" a ON i."uniqueName" = a."itemUniqueName"
       WHERE i."uniqueName" = $1 ORDER BY a."sortOrder"`,
      [itemId],
    );
    const item = {
      uniqueName: itemId,
      tier: 4,
      enchantmentLevel: 2,
      isAvailable: true,
      category: 'weapons/test',
      parentCode: 'weapons',
      slot: 'mainhand',
      skillUniqueName: skillId,
    };
    expect(result.rows).toEqual([
      { ...item, group: 'active:1', sortOrder: 0 },
      { ...item, group: 'active:2', sortOrder: 1 },
    ]);
    const optional = await pool.query(
      `SELECT "categoryCode", "slotCode", tier, "enchantmentLevel" FROM "AlbionItem" WHERE "uniqueName" = 'TEST_UNCLASSIFIED'`,
    );
    expect(optional.rows).toEqual([
      {
        categoryCode: null,
        slotCode: null,
        tier: null,
        enchantmentLevel: null,
      },
    ]);
    await expect(
      pool.query(
        `INSERT INTO "AlbionItem" ("uniqueName", "lastSeenReleaseId") VALUES ($1, $2)`,
        [itemId, releaseId],
      ),
    ).rejects.toMatchObject({ code: '23505' });
    await expect(
      pool.query(`UPDATE "AlbionItem" SET tier = -1 WHERE "uniqueName" = $1`, [
        itemId,
      ]),
    ).rejects.toMatchObject({ code: '23514' });
    await expect(
      pool.query(
        `UPDATE "AlbionItem" SET "enchantmentLevel" = -1 WHERE "uniqueName" = $1`,
        [itemId],
      ),
    ).rejects.toMatchObject({ code: '23514' });
  });

  it('R3/R4/R5: stores localized names by locale, rejects duplicate translations and permits missing translations', async () => {
    const names = await pool.query(
      `SELECT i.locale, i.name AS item, c.name AS category, s.name AS skill
       FROM "AlbionItemTranslation" i JOIN "AlbionCategoryTranslation" c ON i.locale = c.locale
       JOIN "AlbionSkillTranslation" s ON i.locale = s.locale WHERE i."itemUniqueName" = $1 ORDER BY i.locale`,
      [itemId],
    );
    expect(names.rows).toEqual([
      {
        locale: 'EN-US',
        item: 'Test equipment',
        category: 'Test category',
        skill: 'Test skill',
      },
      {
        locale: 'ES-ES',
        item: 'Equipo de prueba',
        category: 'Categoría de prueba',
        skill: 'Habilidad de prueba',
      },
    ]);
    await expect(
      pool.query(
        `INSERT INTO "AlbionItemTranslation" ("itemUniqueName", locale, name) VALUES ($1, 'ES-ES', 'Duplicado')`,
        [itemId],
      ),
    ).rejects.toMatchObject({ code: '23505' });
    await expect(
      pool.query(
        `INSERT INTO "AlbionCategoryTranslation" ("categoryCode", locale, name) VALUES ('weapons/test', 'ES-ES', 'Duplicado')`,
      ),
    ).rejects.toMatchObject({ code: '23505' });
    await expect(
      pool.query(
        `INSERT INTO "AlbionSkillTranslation" ("skillUniqueName", locale, name) VALUES ($1, 'ES-ES', 'Duplicado')`,
        [skillId],
      ),
    ).rejects.toMatchObject({ code: '23505' });
    const missing = await pool.query(
      `SELECT name FROM "AlbionItemTranslation" WHERE "itemUniqueName" = 'TEST_UNCLASSIFIED'`,
    );
    expect(missing.rows).toEqual([]);
  });

  it('R5: enforces referenced category, slot, release and skill identities and unique skill associations', async () => {
    const invalidQueries = [
      `UPDATE "AlbionCategory" SET "parentCode" = 'missing' WHERE code = 'weapons/test'`,
      `UPDATE "AlbionItem" SET "categoryCode" = 'missing' WHERE "uniqueName" = $1`,
      `UPDATE "AlbionItem" SET "slotCode" = 'missing' WHERE "uniqueName" = $1`,
      `INSERT INTO "AlbionItemSkill" ("itemUniqueName", "skillUniqueName", "group") VALUES ($1, 'missing', 'active:1')`,
      `INSERT INTO "AlbionItemTranslation" ("itemUniqueName", locale, name) VALUES ('missing', 'ES-ES', 'Test')`,
    ];
    for (const query of invalidQueries) {
      await expect(
        pool.query(query, query.includes('$1') ? [itemId] : []),
      ).rejects.toMatchObject({ code: '23503' });
    }
    await expect(
      pool.query(
        `UPDATE "AlbionItem" SET "lastSeenReleaseId" = $1 WHERE "uniqueName" = $2`,
        [randomUUID(), itemId],
      ),
    ).rejects.toMatchObject({ code: '23503' });
    await expect(
      pool.query(
        `INSERT INTO "AlbionItemSkill" ("itemUniqueName", "skillUniqueName", "group") VALUES ($1, $2, 'active:1')`,
        [itemId, skillId],
      ),
    ).rejects.toMatchObject({ code: '23505' });
    await expect(
      pool.query(`DELETE FROM "EquipmentSlot" WHERE code = 'mainhand'`),
    ).rejects.toMatchObject({ code: '23503' });
  });

  it('R7/R9: preserves retired identities, release provenance and external references across a new revision', async () => {
    await pool.query(
      `CREATE TABLE "GuildReferenceProbe" (item TEXT REFERENCES "AlbionItem" ("uniqueName") ON DELETE RESTRICT ON UPDATE RESTRICT)`,
    );
    await pool.query(`INSERT INTO "GuildReferenceProbe" (item) VALUES ($1)`, [
      itemId,
    ]);
    const nextReleaseId = randomUUID();
    await pool.query(
      `INSERT INTO "AlbionCatalogRelease" (id, source, "sourceRevision", "sourceFile", sha256) VALUES ($1, $2, 'next-revision', 'formatted/items.json', $3)`,
      [nextReleaseId, source, 'a'.repeat(64)],
    );
    await pool.query(
      `UPDATE "AlbionItem" SET "isAvailable" = false WHERE "uniqueName" = $1`,
      [itemId],
    );
    await pool.query(
      `UPDATE "AlbionItem" SET "lastSeenReleaseId" = $1 WHERE "uniqueName" = 'TEST_UNCLASSIFIED'`,
      [nextReleaseId],
    );
    const result = await pool.query(
      `SELECT r.item, i."isAvailable", i."lastSeenReleaseId", t.name FROM "GuildReferenceProbe" r
       JOIN "AlbionItem" i ON r.item = i."uniqueName"
       JOIN "AlbionItemTranslation" t ON r.item = t."itemUniqueName" AND t.locale = 'ES-ES'`,
    );
    expect(result.rows).toEqual([
      {
        item: itemId,
        isAvailable: false,
        lastSeenReleaseId: releaseId,
        name: 'Equipo de prueba',
      },
    ]);
    await expect(
      pool.query(`DELETE FROM "AlbionItem" WHERE "uniqueName" = $1`, [itemId]),
    ).rejects.toMatchObject({ code: '23503' });
    await expect(
      pool.query(
        `UPDATE "AlbionItem" SET "uniqueName" = 'recycled' WHERE "uniqueName" = $1`,
        [itemId],
      ),
    ).rejects.toMatchObject({ code: '23503' });
    await pool.query(`DROP TABLE "GuildReferenceProbe"`);
  });

  it('R8: the migrated schema contains the catalog tables and their declared fields', async () => {
    const result = await pool.query<{
      table_name: string;
      column_name: string;
    }>(
      `SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = $1 AND (table_name LIKE 'Albion%' OR table_name = 'EquipmentSlot') ORDER BY table_name, column_name`,
      [schemaName],
    );
    const columns: Record<string, string[]> = {};
    for (const row of result.rows) {
      (columns[row.table_name] ??= []).push(row.column_name);
    }
    expect(columns).toEqual({
      AlbionCatalogRelease: [
        'id',
        'recordedAt',
        'sha256',
        'source',
        'sourceFile',
        'sourceRevision',
      ],
      AlbionCategory: ['code', 'parentCode', 'sortOrder'],
      AlbionCategoryTranslation: ['categoryCode', 'locale', 'name'],
      AlbionItem: [
        'categoryCode',
        'enchantmentLevel',
        'isAvailable',
        'lastSeenReleaseId',
        'slotCode',
        'tier',
        'uniqueName',
      ],
      AlbionItemSkill: [
        'group',
        'itemUniqueName',
        'skillUniqueName',
        'sortOrder',
      ],
      AlbionItemTranslation: ['itemUniqueName', 'locale', 'name'],
      AlbionSkill: ['isAvailable', 'lastSeenReleaseId', 'uniqueName'],
      AlbionSkillTranslation: ['locale', 'name', 'skillUniqueName'],
      EquipmentSlot: ['code'],
    });
  });
});
