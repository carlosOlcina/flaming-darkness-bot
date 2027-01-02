import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { Pool } from 'pg';
import { PrismaClient, createPrismaAdapter } from '@flaming-darkness/database';
import { PrismaAuthRepository } from '../src/auth/auth.repository.js';
import { GuildPermissionService } from '../src/auth/guild-permission.service.js';
import { MockDiscordAuthGateway } from '../src/auth/discord-auth.gateway.js';
import {
  ACCESS_TTL,
  hashToken,
  issueTokens,
  newToken,
} from '../src/auth/auth-token.js';
import { runPrisma } from './prisma-cli.js';
import { requireTestDatabaseUrl } from './prisma-test-database.js';

const databaseUrl = requireTestDatabaseUrl(process.env.TEST_DATABASE_URL);
const schema = 'auth_' + randomUUID().replaceAll('-', '');
const upgradeSchema = 'auth_upgrade_' + randomUUID().replaceAll('-', '');
const fixtureUrl = new URL(databaseUrl);
fixtureUrl.searchParams.set('schema', schema);
const pool = new Pool({
  connectionString: databaseUrl,
  options: '-c search_path=' + schema,
  connectionTimeoutMillis: 5000,
});
const client = new PrismaClient({
  adapter: createPrismaAdapter(databaseUrl, schema),
});
const repository = new PrismaAuthRepository(client);
const discordId = '123456789012345679';
const guildId = '123456789012345678';
const now = new Date();

beforeAll(async () => {
  expect(runPrisma(['migrate', 'deploy'], fixtureUrl.toString())).toContain(
    '20261231000000_discord_oauth_access_control',
  );
  await client.discordUser.create({ data: { discordId } });
});

afterAll(async () => {
  try {
    await client.$disconnect();
    await pool.query('DROP SCHEMA IF EXISTS "' + schema + '" CASCADE');
    await pool.query('DROP SCHEMA IF EXISTS "' + upgradeSchema + '" CASCADE');
  } finally {
    await pool.end();
  }
});

it('R4/R11 consumes an OAuth transaction once, verifies nonce and expiry, and persists state and nonce hashes', async () => {
  const stateHash = hashToken(newToken());
  const browserNonceHash = hashToken(newToken());
  const codeVerifier = newToken();
  await repository.beginOAuth(
    {
      stateHash,
      browserNonceHash,
      codeVerifier,
      expiresAt: new Date(now.getTime() + 1000),
    },
    now,
  );
  expect(
    await repository.consumeOAuth(stateHash, hashToken(newToken()), now),
  ).toBeNull();
  const values = await Promise.all([
    repository.consumeOAuth(stateHash, browserNonceHash, now),
    repository.consumeOAuth(stateHash, browserNonceHash, now),
  ]);
  expect(values.filter(Boolean)).toHaveLength(1);
  expect(values.find(Boolean)).toMatchObject({
    stateHash,
    browserNonceHash,
    codeVerifier,
  });
  expect(
    await repository.consumeOAuth(stateHash, browserNonceHash, now),
  ).toBeNull();
  const expired = hashToken(newToken());
  await repository.beginOAuth(
    { stateHash: expired, browserNonceHash, codeVerifier, expiresAt: now },
    now,
  );
  expect(
    await repository.consumeOAuth(expired, browserNonceHash, now),
  ).toBeNull();
});

it('R9/R10/R11/R13/R14/R15 persists hashes, invalidates the old access token and atomically revokes on concurrent refresh reuse', async () => {
  const original = issueTokens(now);
  await repository.createSession(discordId, original, now, {});
  const session = await client.authSession.findUniqueOrThrow({
    where: { accessHash: hashToken(original.access) },
  });
  expect(session.accessHash).not.toBe(original.access);
  expect(session.expiresAt).toEqual(original.expiresAt);
  expect(session.accessExpiresAt).toEqual(original.accessExpiresAt);
  const stored = await client.authRefreshToken.findUniqueOrThrow({
    where: { tokenHash: hashToken(original.refresh) },
  });
  expect(stored.tokenHash).not.toBe(original.refresh);
  await expect(
    client.authRefreshToken.create({
      data: {
        tokenHash: hashToken(newToken()),
        sessionId: session.id,
        issuedAt: now,
      },
    }),
  ).rejects.toThrow();
  const later = new Date(now.getTime() + ACCESS_TTL);
  const firstRotation = await repository.rotate(
    hashToken(original.refresh),
    later,
  );
  if (!firstRotation) throw new Error('Expected successful rotation');
  expect(firstRotation.expiresAt).toEqual(original.expiresAt);
  expect(firstRotation.accessExpiresAt).toEqual(
    new Date(later.getTime() + ACCESS_TTL),
  );
  expect(await repository.findAccess(hashToken(original.access))).toBeNull();
  const concurrent = await Promise.all([
    repository.rotate(hashToken(firstRotation.refresh), later),
    repository.rotate(hashToken(firstRotation.refresh), later),
  ]);
  expect(concurrent.filter(Boolean)).toHaveLength(1);
  const winner = concurrent.find(Boolean);
  if (!winner) throw new Error('Expected one rotation winner');
  expect(
    (await repository.findAccess(hashToken(winner.access)))?.revokedAt,
  ).not.toBeNull();
  expect(await repository.rotate(hashToken(winner.refresh), later)).toBeNull();
});

it('R13/R17 races refresh and logout without resurrecting sessions, and expires at the absolute limit', async () => {
  const original = issueTokens(now);
  await repository.createSession(discordId, original, now, {});
  const outcomes = await Promise.all([
    repository.rotate(hashToken(original.refresh), now),
    repository.logout({ refresh: hashToken(original.refresh) }, now),
  ]);
  const row = await repository.findRefresh(hashToken(original.refresh));
  expect(row?.session.revokedAt).toEqual(now);
  if (outcomes[0])
    expect(
      (await repository.findAccess(hashToken(outcomes[0].access)))?.revokedAt,
    ).toEqual(now);
  const bounded = issueTokens(now);
  await repository.createSession(discordId, bounded, now, {});
  const nearExpiry = new Date(bounded.expiresAt.getTime() - 50);
  const rotated = await repository.rotate(
    hashToken(bounded.refresh),
    nearExpiry,
  );
  if (!rotated) throw new Error('Expected final bounded rotation');
  expect(rotated.accessExpiresAt).toEqual(bounded.expiresAt);
  expect(
    await repository.rotate(hashToken(rotated.refresh), bounded.expiresAt),
  ).toBeNull();
});

it('R26/R28 persists permission policy, handles initial creation and revision races without overwriting', async () => {
  const first = {
    schemaVersion: 1 as const,
    roleGrants: [{ roleId: '123', permissions: [] }],
  };
  const second = { schemaVersion: 1 as const, roleGrants: [] };
  const results = await Promise.allSettled([
    repository.savePolicy(guildId, 0, first, discordId, now),
    repository.savePolicy(guildId, 0, second, discordId, now),
  ]);
  expect(
    results.filter((result) => result.status === 'fulfilled'),
  ).toHaveLength(1);
  expect(results.find((result) => result.status === 'rejected')).toMatchObject({
    reason: { code: 'PERMISSION_REVISION_CONFLICT' },
  });
  const freshRepository = new PrismaAuthRepository(client);
  const saved = await freshRepository.getPolicy(guildId);
  expect(saved).toMatchObject({ revision: 1 });
  const updates = await Promise.allSettled([
    freshRepository.savePolicy(guildId, 1, first, discordId, now),
    repository.savePolicy(guildId, 1, second, discordId, now),
  ]);
  expect(
    updates.filter((result) => result.status === 'fulfilled'),
  ).toHaveLength(1);
  expect(updates.find((result) => result.status === 'rejected')).toMatchObject({
    reason: { code: 'PERMISSION_REVISION_CONFLICT' },
  });
  expect(await freshRepository.getPolicy(guildId)).toMatchObject({
    revision: 2,
  });
  await expect(
    repository.savePolicy(guildId, 1, first, discordId, now),
  ).rejects.toMatchObject({ code: 'PERMISSION_REVISION_CONFLICT' });
});

it('R33 and composition-management-api R44 upgrade a populated guild and Albion catalog preserving historical relationships', async () => {
  const connection = await pool.connect();
  try {
    await connection.query('CREATE SCHEMA "' + upgradeSchema + '"');
    await connection.query('SET search_path TO "' + upgradeSchema + '"');
    for (const migration of [
      '20261223000000_albion_catalog',
      '20261230000000_guild_domain',
    ]) {
      await connection.query(
        readFileSync(
          new URL(
            '../../../packages/database/prisma/migrations/' +
              migration +
              '/migration.sql',
            import.meta.url,
          ),
          'utf8',
        ),
      );
    }
    const compositionId = randomUUID();
    await connection.query(
      'INSERT INTO "DiscordUser" ("discordId") VALUES ($1)',
      [discordId],
    );
    await connection.query('INSERT INTO "AlbionCategory" (code) VALUES ($1)', [
      'existing',
    ]);
    await connection.query(
      'INSERT INTO "Composition" (id, name) VALUES ($1, $2)',
      [compositionId, 'Existing composition'],
    );
    await connection.query(
      readFileSync(
        new URL(
          '../../../packages/database/prisma/migrations/20261231000000_discord_oauth_access_control/migration.sql',
          import.meta.url,
        ),
        'utf8',
      ),
    );
    expect(
      (await connection.query('SELECT "discordId" FROM "DiscordUser"')).rows,
    ).toEqual([{ discordId }]);
    expect(
      (await connection.query('SELECT code FROM "AlbionCategory"')).rows,
    ).toEqual([{ code: 'existing' }]);
    expect(
      (await connection.query('SELECT id, name FROM "Composition"')).rows,
    ).toEqual([{ id: compositionId, name: 'Existing composition' }]);
    expect(
      (
        await connection.query(
          'SELECT count(*)::int AS count FROM "OAuthTransaction"',
        )
      ).rows,
    ).toEqual([{ count: 0 }]);
    const partyId = randomUUID();
    const roleId = randomUUID();
    const slotId = randomUUID();
    const ctaId = randomUUID();
    await connection.query(
      'INSERT INTO "CompositionParty" (id, "compositionId", name, position) VALUES ($1,$2,$3,1)',
      [partyId, compositionId, 'Party'],
    );
    await connection.query(
      'INSERT INTO "CompositionRole" (id, "compositionId", "partyId", name, position) VALUES ($1,$2,$3,$4,1)',
      [roleId, compositionId, partyId, 'Tank'],
    );
    await connection.query(
      'INSERT INTO "CompositionSlot" (id, "compositionId", "roleId", position) VALUES ($1,$2,$3,1)',
      [slotId, compositionId, roleId],
    );
    await connection.query(
      'INSERT INTO "Cta" (id, "compositionId", "organizerDiscordId", name, "scheduledAt") VALUES ($1,$2,$3,$4,$5)',
      [ctaId, compositionId, discordId, 'Past', now],
    );
    await connection.query(
      'INSERT INTO "CtaSignup" ("ctaId", "compositionId", "slotId", "playerDiscordId") VALUES ($1,$2,$3,$4)',
      [ctaId, compositionId, slotId, discordId],
    );
    await connection.query(
      'INSERT INTO "GuildPermissionConfiguration" ("guildId", revision, policy, "updatedAt", "updatedByDiscordId") VALUES ($1,1,$2,$3,$4)',
      [guildId, { schemaVersion: 1, roleGrants: [] }, now, discordId],
    );
    const preservedTables = [
      'AlbionCategory',
      'CompositionParty',
      'CompositionRole',
      'CompositionSlot',
      'Cta',
      'CtaSignup',
      'GuildPermissionConfiguration',
    ];
    const snapshot = async () => {
      const rows: unknown[] = [];
      for (const table of preservedTables)
        rows.push(
          (await connection.query('SELECT * FROM "' + table + '"')).rows,
        );
      return rows;
    };
    const before = await snapshot();
    await connection.query(
      readFileSync(
        new URL(
          '../../../packages/database/prisma/migrations/20270101000000_composition_management_api/migration.sql',
          import.meta.url,
        ),
        'utf8',
      ),
    );
    expect(await snapshot()).toEqual(before);
    expect(
      (await connection.query('SELECT id,name,"deletedAt" FROM "Composition"'))
        .rows,
    ).toEqual([
      { id: compositionId, name: 'Existing composition', deletedAt: null },
    ]);
  } finally {
    await connection.query('SET search_path TO "' + schema + '"');
    connection.release();
  }
});

it('composition-management-api R30/R31/R34/R35/R36 persists, preserves and revokes individual grants', async () => {
  const config = {
    mode: 'mock' as const,
    guildId,
    adminRoleId: '123456789012345679',
    webOrigin: 'https://web.test',
    secureCookies: true,
  };
  await client.guildPermissionConfiguration.upsert({
    where: { guildId },
    create: {
      guildId,
      revision: 1,
      policy: { schemaVersion: 1, roleGrants: [] },
      updatedAt: now,
      updatedByDiscordId: discordId,
    },
    update: { revision: 1, policy: { schemaVersion: 1, roleGrants: [] } },
  });
  const grant = {
    discordId: '700000000000000002',
    permissions: ['composition.create'],
  };
  const gateway = new MockDiscordAuthGateway(config);
  const service = new GuildPermissionService(config, repository, gateway);
  expect((await service.get()).policy.userGrants).toEqual([]);
  await service.update(
    { revision: 1, roleGrants: [], userGrants: [grant] },
    discordId,
  );
  const fresh = new GuildPermissionService(
    config,
    new PrismaAuthRepository(client),
    gateway,
  );
  expect((await fresh.get()).policy.userGrants).toEqual([grant]);
  expect(
    (await fresh.update({ revision: 2, roleGrants: [] }, discordId)).policy
      .userGrants,
  ).toEqual([grant]);
  await expect(
    service.update({ revision: 2, roleGrants: [], userGrants: [] }, discordId),
  ).rejects.toMatchObject({ code: 'PERMISSION_REVISION_CONFLICT' });
  await service.update(
    { revision: 3, roleGrants: [], userGrants: [] },
    discordId,
  );
  expect((await fresh.get()).policy.userGrants).toEqual([]);
});
