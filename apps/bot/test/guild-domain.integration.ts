import { randomUUID } from 'node:crypto';
import {
  CtaStatus,
  createPrismaAdapter,
  PrismaClient,
} from '@flaming-darkness/database';
import { Pool } from 'pg';
import { runPrisma } from './prisma-cli.js';
import { requireTestDatabaseUrl } from './prisma-test-database.js';

const databaseUrl = requireTestDatabaseUrl(process.env.TEST_DATABASE_URL);
const schemaName = `guild_${randomUUID().replaceAll('-', '')}`;
const fixtureUrl = new URL(databaseUrl);
fixtureUrl.searchParams.set('schema', schemaName);
const pool = new Pool({
  connectionString: databaseUrl,
  options: `-c search_path=${schemaName}`,
  connectionTimeoutMillis: 5000,
});
const client = new PrismaClient({
  adapter: createPrismaAdapter(databaseUrl, schemaName),
});
const organizerDiscordId = '12345678901234567890';
const playerDiscordId = '12345678901234567891';
const otherPlayer = '12345678901234567892';
const scheduledAt = new Date('2027-01-01T18:00:00.123Z');

async function composition() {
  const template = await client.composition.create({ data: { name: 'Raid' } });
  const party = await client.compositionParty.create({
    data: { compositionId: template.id, name: 'Party 1', position: 1 },
  });
  const secondParty = await client.compositionParty.create({
    data: { compositionId: template.id, name: 'Support', position: 2 },
  });
  const role = await client.compositionRole.create({
    data: {
      compositionId: template.id,
      partyId: party.id,
      name: 'Healer',
      position: 1,
    },
  });
  const secondRole = await client.compositionRole.create({
    data: {
      compositionId: template.id,
      partyId: secondParty.id,
      name: 'Tank',
      position: 1,
    },
  });
  const slot = await client.compositionSlot.create({
    data: { compositionId: template.id, roleId: role.id, position: 1 },
  });
  const secondSlot = await client.compositionSlot.create({
    data: { compositionId: template.id, roleId: role.id, position: 2 },
  });
  await client.compositionSlot.create({
    data: { compositionId: template.id, roleId: secondRole.id, position: 1 },
  });
  return { template, party, role, slot, secondSlot };
}

function createCta(compositionId: string) {
  return client.cta.create({
    data: { compositionId, organizerDiscordId, name: 'CTA', scheduledAt },
  });
}

function signup(
  ctaId: string,
  compositionId: string,
  slotId: string,
  player = playerDiscordId,
) {
  return { ctaId, compositionId, slotId, playerDiscordId: player };
}

beforeAll(async () => {
  expect(runPrisma(['migrate', 'deploy'], fixtureUrl.toString())).toContain(
    '20261230000000_guild_domain',
  );
  await client.discordUser.createMany({
    data: [organizerDiscordId, playerDiscordId, otherPlayer].map(
      (discordId) => ({ discordId }),
    ),
  });
});

afterAll(async () => {
  try {
    await client.$disconnect();
    await pool.query(`DROP SCHEMA IF EXISTS "${schemaName}" CASCADE`);
  } finally {
    await pool.end();
  }
});

describe('Guild domain PostgreSQL integration', () => {
  it('R17: deploys and reapplies all migrations with complete history', async () => {
    expect(runPrisma(['migrate', 'deploy'], fixtureUrl.toString())).toContain(
      'No pending migrations',
    );
    expect(runPrisma(['migrate', 'status'], fixtureUrl.toString())).toContain(
      'Database schema is up to date',
    );
    const history = await pool.query<{ migration_name: string }>(
      'SELECT migration_name FROM "_prisma_migrations" WHERE finished_at IS NOT NULL ORDER BY migration_name',
    );
    expect(history.rows.map((row) => row.migration_name)).toEqual([
      '20261223000000_albion_catalog',
      '20261230000000_guild_domain',
      '20261231000000_discord_oauth_access_control',
      '20270101000000_composition_management_api',
    ]);
    const tables = await pool.query<{ table_name: string }>(
      `SELECT table_name FROM information_schema.tables WHERE table_schema = $1 AND table_name <> '_prisma_migrations'`,
      [schemaName],
    );
    expect(tables.rows.map((row) => row.table_name).sort()).toEqual(
      [
        'AlbionCatalogRelease',
        'AlbionCategory',
        'AlbionCategoryTranslation',
        'AlbionItem',
        'AlbionItemSkill',
        'AlbionItemTranslation',
        'AlbionSkill',
        'AlbionSkillTranslation',
        'AuthSession',
        'AuthRefreshToken',
        'Composition',
        'CompositionParty',
        'CompositionRole',
        'CompositionSlot',
        'Cta',
        'CtaSignup',
        'DiscordUser',
        'EquipmentSlot',
        'GuildPermissionConfiguration',
        'OAuthTransaction',
      ].sort(),
    );
  });

  it('R1–R4/R20: persists ordered composition tree and rejects blank names', async () => {
    const { template, party, role } = await composition();
    const tree = await client.composition.findUniqueOrThrow({
      where: { id: template.id },
      include: {
        parties: {
          orderBy: { position: 'asc' },
          include: {
            roles: {
              orderBy: { position: 'asc' },
              include: { slots: { orderBy: { position: 'asc' } } },
            },
          },
        },
      },
    });
    expect(tree.name).toBe('Raid');
    expect(
      tree.parties.map(({ name, position, roles }) => ({
        name,
        position,
        roles: roles.map((item) => ({
          name: item.name,
          position: item.position,
          slots: item.slots.map((slot) => slot.position),
        })),
      })),
    ).toEqual([
      {
        name: 'Party 1',
        position: 1,
        roles: [{ name: 'Healer', position: 1, slots: [1, 2] }],
      },
      {
        name: 'Support',
        position: 2,
        roles: [{ name: 'Tank', position: 1, slots: [1] }],
      },
    ]);
    const cta = await createCta(template.id);
    for (const [table, id] of [
      ['Composition', template.id],
      ['CompositionParty', party.id],
      ['CompositionRole', role.id],
      ['Cta', cta.id],
    ]) {
      await expect(
        pool.query(`UPDATE "${table}" SET name = $1 WHERE id = $2`, [
          ' \t\n',
          id,
        ]),
      ).rejects.toMatchObject({ code: '23514' });
    }
  });

  it('R5: rejects non-positive and duplicate positions under each parent', async () => {
    const { template, party, role, slot, secondSlot } = await composition();
    for (const [table, id] of [
      ['CompositionParty', party.id],
      ['CompositionRole', role.id],
      ['CompositionSlot', slot.id],
    ]) {
      for (const position of [0, -1]) {
        await expect(
          pool.query(`UPDATE "${table}" SET position = $1 WHERE id = $2`, [
            position,
            id,
          ]),
        ).rejects.toMatchObject({ code: '23514' });
      }
    }
    await expect(
      client.compositionParty.create({
        data: { compositionId: template.id, name: 'Duplicate', position: 1 },
      }),
    ).rejects.toMatchObject({ code: 'P2002' });
    await expect(
      client.compositionRole.create({
        data: {
          compositionId: template.id,
          partyId: party.id,
          name: 'Duplicate',
          position: 1,
        },
      }),
    ).rejects.toMatchObject({ code: 'P2002' });
    await expect(
      pool.query('UPDATE "CompositionSlot" SET position = 1 WHERE id = $1', [
        secondSlot.id,
      ]),
    ).rejects.toMatchObject({ code: '23505' });
  });

  it('R6/R11: rejects incoherent references and restricts parent changes', async () => {
    const a = await composition();
    const b = await composition();
    const cta = await createCta(a.template.id);
    const queries = [
      [
        'UPDATE "CompositionParty" SET "compositionId" = $1 WHERE id = $2',
        [randomUUID(), a.party.id],
      ],
      [
        'UPDATE "CompositionRole" SET "compositionId" = $1 WHERE id = $2',
        [b.template.id, a.role.id],
      ],
      [
        'UPDATE "CompositionSlot" SET "compositionId" = $1 WHERE id = $2',
        [b.template.id, a.slot.id],
      ],
      [
        'UPDATE "Cta" SET "organizerDiscordId" = $1 WHERE id = $2',
        ['999', cta.id],
      ],
      ['DELETE FROM "Composition" WHERE id = $1', [a.template.id]],
      [
        'UPDATE "Composition" SET id = $1 WHERE id = $2',
        [randomUUID(), a.template.id],
      ],
      [
        'INSERT INTO "CtaSignup" ("ctaId", "compositionId", "slotId", "playerDiscordId") VALUES ($1,$2,$3,$4)',
        [cta.id, a.template.id, b.slot.id, playerDiscordId],
      ],
      [
        'INSERT INTO "CtaSignup" ("ctaId", "compositionId", "slotId", "playerDiscordId") VALUES ($1,$2,$3,$4)',
        [cta.id, b.template.id, b.slot.id, playerDiscordId],
      ],
      [
        'INSERT INTO "CtaSignup" ("ctaId", "compositionId", "slotId", "playerDiscordId") VALUES ($1,$2,$3,$4)',
        [cta.id, a.template.id, a.slot.id, '999'],
      ],
    ] as const;
    for (const [query, parameters] of queries) {
      await expect(pool.query(query, [...parameters])).rejects.toMatchObject({
        code: '23503',
      });
    }
  });

  it('R7–R9/R20: stores Discord identities, CTA scheduling and publication states', async () => {
    const { template, slot } = await composition();
    const first = await createCta(template.id);
    const second = await createCta(template.id);
    expect(first).toMatchObject({
      organizerDiscordId,
      compositionId: template.id,
      name: 'CTA',
      scheduledAt,
      status: CtaStatus.PENDING_PUBLICATION,
      discordChannelId: null,
      discordMessageId: null,
    });
    await client.ctaSignup.create({
      data: signup(first.id, template.id, slot.id),
    });
    const owner = await client.discordUser.findUniqueOrThrow({
      where: { discordId: organizerDiscordId },
      include: { organizedCtas: true },
    });
    expect(owner.organizedCtas.map(({ id }) => id)).toEqual(
      expect.arrayContaining([first.id, second.id]),
    );
    expect(
      await client.discordUser.findUniqueOrThrow({
        where: { discordId: playerDiscordId },
        include: { signups: true },
      }),
    ).toMatchObject({
      discordId: playerDiscordId,
      signups: expect.arrayContaining([
        expect.objectContaining({ ctaId: first.id }),
      ]),
    });
    await expect(
      client.discordUser.create({ data: { discordId: organizerDiscordId } }),
    ).rejects.toMatchObject({ code: 'P2002' });
    for (const invalidId of ['0', '01', 'abc', '1\n']) {
      await expect(
        pool.query('INSERT INTO "DiscordUser" ("discordId") VALUES ($1)', [
          invalidId,
        ]),
      ).rejects.toMatchObject({ code: '23514' });
    }
    const channel = '12345678901234567900';
    const message = '12345678901234567901';
    await expect(
      pool.query('UPDATE "Cta" SET "discordMessageId" = $1 WHERE id = $2', [
        message,
        first.id,
      ]),
    ).rejects.toMatchObject({ code: '23514' });
    await expect(
      pool.query('UPDATE "Cta" SET "discordChannelId" = $1 WHERE id = $2', [
        '0',
        first.id,
      ]),
    ).rejects.toMatchObject({ code: '23514' });
    expect(
      await client.cta.update({
        where: { id: first.id },
        data: { discordChannelId: channel },
      }),
    ).toMatchObject({ discordChannelId: channel, discordMessageId: null });
    await expect(
      pool.query('UPDATE "Cta" SET "discordMessageId" = $1 WHERE id = $2', [
        'x',
        first.id,
      ]),
    ).rejects.toMatchObject({ code: '23514' });
    expect(
      await client.cta.update({
        where: { id: first.id },
        data: { discordMessageId: message, status: CtaStatus.OPEN },
      }),
    ).toMatchObject({
      discordChannelId: channel,
      discordMessageId: message,
      status: CtaStatus.OPEN,
    });
    await expect(
      client.cta.update({
        where: { id: second.id },
        data: { discordChannelId: channel, discordMessageId: message },
      }),
    ).rejects.toMatchObject({ code: 'P2002' });
    await expect(
      pool.query('UPDATE "Cta" SET status = \'INVALID\' WHERE id = $1', [
        second.id,
      ]),
    ).rejects.toMatchObject({ code: '22P02' });
  });

  it('R10/R12/R16: keeps occupancy independent and preserves signups after cancellation', async () => {
    const { template, slot } = await composition();
    const first = await createCta(template.id);
    const second = await createCta(template.id);
    await client.ctaSignup.create({
      data: signup(first.id, template.id, slot.id),
    });
    await client.ctaSignup.create({
      data: signup(second.id, template.id, slot.id),
    });
    const read = (id: string) =>
      client.cta.findUniqueOrThrow({
        where: { id },
        include: {
          signups: true,
          composition: {
            include: {
              parties: { include: { roles: { include: { slots: true } } } },
            },
          },
        },
      });
    expect((await read(first.id)).composition).toEqual(
      (await read(second.id)).composition,
    );
    expect((await read(first.id)).signups).toEqual([
      expect.objectContaining({ ctaId: first.id, slotId: slot.id }),
    ]);
    await client.cta.update({
      where: { id: first.id },
      data: { status: CtaStatus.CANCELLED },
    });
    expect(await read(first.id)).toMatchObject({
      status: CtaStatus.CANCELLED,
      signups: [expect.objectContaining({ slotId: slot.id })],
    });
    await client.ctaSignup.delete({
      where: { ctaId_playerDiscordId: { ctaId: second.id, playerDiscordId } },
    });
    expect((await read(second.id)).signups).toEqual([]);
    expect((await read(first.id)).signups).toHaveLength(1);
    expect(
      await client.compositionSlot.findUniqueOrThrow({
        where: { id: slot.id },
      }),
    ).toEqual(slot);
    await client.ctaSignup.create({
      data: signup(second.id, template.id, slot.id, otherPlayer),
    });
    expect((await read(second.id)).signups).toEqual([
      expect.objectContaining({ playerDiscordId: otherPlayer }),
    ]);
  });
});

async function raceSignups(
  first: ReturnType<typeof signup>,
  second: ReturnType<typeof signup>,
) {
  const left = await pool.connect();
  const right = await pool.connect();
  const insert =
    'INSERT INTO "CtaSignup" ("ctaId", "compositionId", "slotId", "playerDiscordId") VALUES ($1,$2,$3,$4)';
  try {
    await Promise.all([left.query('BEGIN'), right.query('BEGIN')]);
    const [leftIdentity, rightIdentity] = await Promise.all([
      left.query<{ pid: number }>('SELECT pg_backend_pid() AS pid'),
      right.query<{ pid: number }>('SELECT pg_backend_pid() AS pid'),
    ]);
    const leftPid = leftIdentity.rows[0].pid;
    const rightPid = rightIdentity.rows[0].pid;
    const parameters = (data: ReturnType<typeof signup>) => [
      data.ctaId,
      data.compositionId,
      data.slotId,
      data.playerDiscordId,
    ];
    await left.query(insert, parameters(first));
    const pending = right.query(insert, parameters(second));
    const result = pending.then(
      () => ({ code: 'success' }),
      (error: unknown) => error,
    );
    await vi.waitFor(
      async () => {
        const blockers = await pool.query<{ pids: number[] }>(
          'SELECT pg_blocking_pids($1) AS pids',
          [rightPid],
        );
        expect(blockers.rows[0].pids).toContain(leftPid);
      },
      { timeout: 5000 },
    );
    await left.query('COMMIT');
    expect(await result).toMatchObject({ code: '23505' });
    await right.query('ROLLBACK');
  } finally {
    await Promise.all([left.query('ROLLBACK'), right.query('ROLLBACK')]);
    left.release();
    right.release();
  }
}

describe('Guild signup constraints', () => {
  it('R13/R14: rejects duplicate players and concurrent slot or player conflicts', async () => {
    const { template, slot, secondSlot } = await composition();
    const cta = await createCta(template.id);
    const playerRace = await createCta(template.id);
    const first = signup(cta.id, template.id, slot.id);
    await raceSignups(first, signup(cta.id, template.id, slot.id, otherPlayer));
    expect(
      await client.ctaSignup.findMany({ where: { ctaId: cta.id } }),
    ).toEqual([expect.objectContaining(first)]);
    await expect(
      client.ctaSignup.create({
        data: signup(cta.id, template.id, secondSlot.id),
      }),
    ).rejects.toMatchObject({ code: 'P2002' });
    const independent = signup(playerRace.id, template.id, slot.id);
    await raceSignups(
      independent,
      signup(playerRace.id, template.id, secondSlot.id),
    );
    expect(
      await client.ctaSignup.findMany({ where: { ctaId: playerRace.id } }),
    ).toEqual([expect.objectContaining(independent)]);
  });

  it('R15: rolls back a conflicting move and permits a valid move', async () => {
    const { template, slot, secondSlot } = await composition();
    const cta = await createCta(template.id);
    const original = await client.ctaSignup.create({
      data: signup(cta.id, template.id, slot.id),
    });
    await client.ctaSignup.create({
      data: signup(cta.id, template.id, secondSlot.id, otherPlayer),
    });
    const where = { ctaId_playerDiscordId: { ctaId: cta.id, playerDiscordId } };
    await expect(
      client.$transaction(async (transaction) => {
        await transaction.ctaSignup.update({
          where,
          data: { slotId: secondSlot.id },
        });
      }),
    ).rejects.toMatchObject({ code: 'P2002' });
    expect(await client.ctaSignup.findUniqueOrThrow({ where })).toEqual(
      original,
    );
    await client.ctaSignup.delete({
      where: {
        ctaId_playerDiscordId: { ctaId: cta.id, playerDiscordId: otherPlayer },
      },
    });
    await client.$transaction(async (transaction) => {
      await transaction.ctaSignup.update({
        where,
        data: { slotId: secondSlot.id },
      });
    });
    expect(await client.ctaSignup.findUniqueOrThrow({ where })).toEqual({
      ...original,
      slotId: secondSlot.id,
    });
  });
});
