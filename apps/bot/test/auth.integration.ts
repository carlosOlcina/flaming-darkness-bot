import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { Pool } from 'pg';
import { PrismaClient, createPrismaAdapter } from '@flaming-darkness/database';
import { PrismaAuthRepository } from '../src/auth/auth.repository.js';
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

it('R33 upgrades a previously migrated guild and Albion catalog, preserving existing identities and compositions', async () => {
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
  } finally {
    await connection.query('SET search_path TO "' + schema + '"');
    connection.release();
  }
});
