import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { Pool } from 'pg';
import {
  CtaStatus,
  PrismaClient,
  createPrismaAdapter,
} from '@flaming-darkness/database';
import { PrismaCompositionRepository } from '../src/composition/composition.repository.js';
import { CompositionService } from '../src/composition/composition.service.js';
import { requireTestDatabaseUrl } from './prisma-test-database.js';
import { runPrisma } from './prisma-cli.js';

const databaseUrl = requireTestDatabaseUrl(process.env.TEST_DATABASE_URL);
const schema = 'composition_' + randomUUID().replaceAll('-', '');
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
const repository = new PrismaCompositionRepository(client);
const service = new CompositionService(repository);
const organizerDiscordId = '700000000000000001';
const playerDiscordId = '700000000000000002';
const cutoff = new Date('2027-01-01T00:00:00.123Z');
const past = new Date(cutoff.getTime() - 1);
const future = new Date(cutoff.getTime() + 1);
const createInput = {
  name: 'Raid',
  parties: [{ roles: [{ name: 'Tank', capacity: 2 }] }],
};

beforeAll(async () => {
  expect(runPrisma(['migrate', 'deploy'], fixtureUrl.toString())).toContain(
    '20270101000000_composition_management_api',
  );
  await client.discordUser.createMany({
    data: [{ discordId: organizerDiscordId }, { discordId: playerDiscordId }],
  });
});

afterAll(async () => {
  try {
    await client.$disconnect();
    await pool.query('DROP SCHEMA IF EXISTS "' + schema + '" CASCADE');
  } finally {
    await pool.end();
  }
});

function createCta(
  compositionId: string,
  scheduledAt: Date,
  status: CtaStatus = CtaStatus.OPEN,
) {
  return client.cta.create({
    data: {
      compositionId,
      scheduledAt,
      status,
      organizerDiscordId,
      name: 'CTA',
    },
  });
}

async function counts() {
  return Promise.all([
    client.composition.count(),
    client.compositionParty.count(),
    client.compositionRole.count(),
    client.compositionSlot.count(),
  ]);
}

async function waitForLock(queryPart: string): Promise<void> {
  for (let attempt = 0; attempt < 100; attempt++) {
    const result = await pool.query<{ waiting: boolean }>(
      'SELECT EXISTS (SELECT 1 FROM pg_stat_activity WHERE datname=current_database() AND wait_event_type = $1 AND query LIKE $2) AS waiting',
      ['Lock', '%' + queryPart + '%'],
    );
    if (result.rows[0]?.waiting) return;
    await delay(50);
  }
  throw new Error('Expected concurrent operation waiting for a row lock');
}

it('R6–R10/R14/R16/R18/R19 creates ordered trees including duplicate names and batched capacity, and lists in deterministic order', async () => {
  expect(await service.list()).toEqual([]);
  const input = {
    name: '  Raid  ',
    parties: [
      {
        roles: [
          { name: 'Tank', capacity: 1001 },
          { name: 'Tank', capacity: 1 },
        ],
      },
      { name: '  Party 1  ', roles: [{ name: 'Healer', capacity: 3 }] },
    ],
  };
  const first = await service.create(input);
  const second = await service.create(input);
  expect(first).toMatchObject({
    name: 'Raid',
    parties: [
      {
        name: 'Party 1',
        position: 1,
        roles: [
          { name: 'Tank', position: 1, capacity: 1001 },
          { name: 'Tank', position: 2, capacity: 1 },
        ],
      },
      {
        name: 'Party 1',
        position: 2,
        roles: [{ name: 'Healer', position: 1, capacity: 3 }],
      },
    ],
  });
  expect(first.parties[0].roles[0].slots.map((slot) => slot.position)).toEqual(
    Array.from({ length: 1001 }, (_, index) => index + 1),
  );
  expect(
    new Set(first.parties[0].roles[0].slots.map((slot) => slot.id)).size,
  ).toBe(1001);
  expect(first.id).not.toBe(second.id);
  expect(await service.get(first.id)).toEqual(first);
  expect(await service.get(second.id)).toEqual(second);
  await client.composition.updateMany({
    where: { id: { in: [first.id, second.id] } },
    data: { createdAt: cutoff },
  });
  const third = await service.create(createInput);
  await client.composition.update({
    where: { id: third.id },
    data: { createdAt: future },
  });
  const ordered = (await service.list()).map((entry) => entry.id);
  expect(ordered).toEqual([third.id, ...[first.id, second.id].sort()]);
  expect(
    await client.compositionSlot.count({ where: { compositionId: first.id } }),
  ).toBe(1005);
});

it('R17/R28 rolls back the full tree if a subsequent slot write fails', async () => {
  const before = await counts();
  await pool.query(`
    CREATE FUNCTION fail_composition_slot() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN IF NEW.position = 2 THEN RAISE EXCEPTION 'private sentinel'; END IF; RETURN NEW; END $$;
    CREATE TRIGGER reject_slot BEFORE INSERT ON "CompositionSlot" FOR EACH ROW EXECUTE FUNCTION fail_composition_slot();
  `);
  try {
    await expect(service.create(createInput)).rejects.toMatchObject({
      code: 'COMPOSITION_UNAVAILABLE',
    });
    expect(await counts()).toEqual(before);
  } finally {
    await pool.query(
      'DROP TRIGGER reject_slot ON "CompositionSlot"; DROP FUNCTION fail_composition_slot()',
    );
  }
});

it('R20/R21/R24/R27 renames only the available template name and preserves CTA and signup data', async () => {
  const composition = await service.create(createInput);
  const cta = await createCta(composition.id, future);
  const signup = await client.ctaSignup.create({
    data: {
      ctaId: cta.id,
      compositionId: composition.id,
      slotId: composition.parties[0].roles[0].slots[0].id,
      playerDiscordId,
    },
  });
  const renamed = await service.rename(composition.id, { name: ' Renamed ' });
  expect(renamed).toEqual({ ...composition, name: 'Renamed' });
  await expect(
    service.rename(composition.id, { name: 'Other', parties: [] }),
  ).rejects.toMatchObject({ code: 'INVALID_COMPOSITION' });
  expect(await service.get(composition.id)).toEqual(renamed);
  expect(await client.cta.findUnique({ where: { id: cta.id } })).toEqual(cta);
  expect(
    await client.ctaSignup.findUnique({
      where: { ctaId_playerDiscordId: { ctaId: cta.id, playerDiscordId } },
    }),
  ).toEqual(signup);
  const missing = randomUUID();
  await expect(service.get(missing)).rejects.toMatchObject({
    code: 'COMPOSITION_NOT_FOUND',
  });
  await expect(
    service.rename(missing, { name: 'Missing' }),
  ).rejects.toMatchObject({ code: 'COMPOSITION_NOT_FOUND' });
  await expect(service.remove(missing)).rejects.toMatchObject({
    code: 'COMPOSITION_NOT_FOUND',
  });
});

it.each(Object.values(CtaStatus))(
  'R22/R23/R40/R41 preserves past CTA in %s and rejects present and future CTA',
  async (status) => {
    const composition = await service.create(createInput);
    const cta = await createCta(composition.id, past, status);
    const signup = await client.ctaSignup.create({
      data: {
        ctaId: cta.id,
        compositionId: composition.id,
        slotId: composition.parties[0].roles[0].slots[0].id,
        playerDiscordId,
      },
    });
    const present = await createCta(composition.id, cutoff, status);
    await expect(
      repository.remove(composition.id, () => cutoff),
    ).rejects.toMatchObject({ code: 'COMPOSITION_IN_USE' });
    await client.cta.delete({ where: { id: present.id } });
    const upcoming = await createCta(composition.id, future, status);
    await expect(
      repository.remove(composition.id, () => cutoff),
    ).rejects.toMatchObject({ code: 'COMPOSITION_IN_USE' });
    await client.cta.delete({ where: { id: upcoming.id } });
    await repository.remove(composition.id, () => cutoff);
    expect(
      await client.composition.findUnique({ where: { id: composition.id } }),
    ).toMatchObject({ deletedAt: cutoff });
    expect(await client.cta.findUnique({ where: { id: cta.id } })).toEqual(cta);
    expect(
      await client.ctaSignup.findUnique({
        where: { ctaId_playerDiscordId: { ctaId: cta.id, playerDiscordId } },
      }),
    ).toEqual(signup);
    const tree = await client.composition.findUniqueOrThrow({
      where: { id: composition.id },
      include: {
        parties: { include: { roles: { include: { slots: true } } } },
      },
    });
    expect(
      tree.parties[0].roles[0].slots.map((slot) => slot.id).sort(),
    ).toEqual(
      composition.parties[0].roles[0].slots.map((slot) => slot.id).sort(),
    );
    expect(
      (await service.list()).some((entry) => entry.id === composition.id),
    ).toBe(false);
    await expect(service.get(composition.id)).rejects.toMatchObject({
      code: 'COMPOSITION_NOT_FOUND',
    });
    await expect(
      service.rename(composition.id, { name: 'Renamed' }),
    ).rejects.toMatchObject({ code: 'COMPOSITION_NOT_FOUND' });
    await expect(
      repository.remove(composition.id, () => cutoff),
    ).rejects.toMatchObject({ code: 'COMPOSITION_NOT_FOUND' });
  },
);

it('R22/R28/R41 soft deletes an unused composition without affecting other templates and rolls back a failed deletion', async () => {
  const first = await service.create(createInput);
  const other = await service.create(createInput);
  await pool.query(`
    CREATE FUNCTION fail_composition_delete() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN IF NEW."deletedAt" IS NOT NULL THEN RAISE EXCEPTION 'private sentinel'; END IF; RETURN NEW; END $$;
    CREATE TRIGGER reject_composition_delete BEFORE UPDATE ON "Composition" FOR EACH ROW EXECUTE FUNCTION fail_composition_delete();
  `);
  try {
    await expect(service.remove(first.id)).rejects.toMatchObject({
      code: 'COMPOSITION_UNAVAILABLE',
    });
    expect(await service.get(first.id)).toEqual(first);
  } finally {
    await pool.query(
      'DROP TRIGGER reject_composition_delete ON "Composition"; DROP FUNCTION fail_composition_delete()',
    );
  }
  await repository.remove(first.id, () => cutoff);
  expect(
    await client.composition.findUnique({ where: { id: first.id } }),
  ).toMatchObject({ deletedAt: cutoff });
  expect(await service.get(other.id)).toEqual(other);
});

it('R42/R43 rejects new and changed CTA relationships to a retired template while permitting historical edits', async () => {
  const retired = await service.create(createInput);
  const available = await service.create(createInput);
  const historical = await createCta(retired.id, past);
  const other = await createCta(available.id, past);
  await repository.remove(retired.id, () => cutoff);
  await expect(
    pool.query(
      'INSERT INTO "Cta" (id,"compositionId","organizerDiscordId",name,"scheduledAt") VALUES ($1,$2,$3,$4,$5)',
      [randomUUID(), retired.id, organizerDiscordId, 'Test', future],
    ),
  ).rejects.toMatchObject({
    code: '23514',
    constraint: 'Cta_composition_available',
  });
  await expect(
    pool.query('UPDATE "Cta" SET "compositionId"=$1 WHERE id=$2', [
      retired.id,
      other.id,
    ]),
  ).rejects.toMatchObject({
    code: '23514',
    constraint: 'Cta_composition_available',
  });
  await expect(
    pool.query('UPDATE "Cta" SET "scheduledAt"=$1 WHERE id=$2', [
      future,
      historical.id,
    ]),
  ).rejects.toMatchObject({
    code: '23514',
    constraint: 'Cta_composition_available',
  });
  expect(
    await client.cta.update({
      where: { id: historical.id },
      data: { status: CtaStatus.CANCELLED, scheduledAt: past },
    }),
  ).toEqual({ ...historical, status: CtaStatus.CANCELLED });
});

it.each(['insert', 'reschedule'])(
  'R25 serializes CTA %s before deletion and rejects deletion',
  async (operation) => {
    const composition = await service.create(createInput);
    const historical =
      operation === 'reschedule' ? await createCta(composition.id, past) : null;
    const connection = await pool.connect();
    let deletion: Promise<unknown> | undefined;
    try {
      await connection.query('BEGIN');
      if (historical) {
        await connection.query(
          'UPDATE "Cta" SET "scheduledAt"=$1 WHERE id=$2',
          [future, historical.id],
        );
      } else {
        await connection.query(
          'INSERT INTO "Cta" (id,"compositionId","organizerDiscordId",name,"scheduledAt") VALUES ($1,$2,$3,$4,$5)',
          [randomUUID(), composition.id, organizerDiscordId, 'Test', future],
        );
      }
      deletion = repository
        .remove(composition.id, () => cutoff)
        .catch((error: unknown) => error);
      await waitForLock('SELECT "id", "deletedAt" FROM "Composition"');
      await connection.query('COMMIT');
      expect(await deletion).toMatchObject({ code: 'COMPOSITION_IN_USE' });
      expect(
        await client.composition.findUnique({ where: { id: composition.id } }),
      ).toMatchObject({ deletedAt: null });
    } finally {
      await connection.query('ROLLBACK');
      await deletion;
      connection.release();
    }
  },
);

it.each(['insert', 'reschedule'])(
  'R25/R42/R43 serializes deletion before CTA %s and rejects CTA write',
  async (operation) => {
    const composition = await service.create(createInput);
    const historical =
      operation === 'reschedule' ? await createCta(composition.id, past) : null;
    const connection = await pool.connect();
    const advisoryKey = 804093;
    let deletion: Promise<void> | undefined;
    let ctaWriting: Promise<unknown> | undefined;
    try {
      await connection.query('SELECT pg_advisory_lock($1)', [advisoryKey]);
      await pool.query(`
      CREATE FUNCTION hold_composition_delete() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN IF NEW."deletedAt" IS NOT NULL THEN PERFORM pg_advisory_xact_lock(${advisoryKey}); END IF; RETURN NEW; END $$;
      CREATE TRIGGER hold_composition_delete BEFORE UPDATE ON "Composition" FOR EACH ROW EXECUTE FUNCTION hold_composition_delete();
    `);
      let signalLock: () => void = () => {};
      const locked = new Promise<void>((resolve) => {
        signalLock = resolve;
      });
      deletion = repository.remove(composition.id, () => {
        signalLock();
        return cutoff;
      });
      await locked;
      ctaWriting = (
        historical
          ? pool.query('UPDATE "Cta" SET "scheduledAt"=$1 WHERE id=$2', [
              future,
              historical.id,
            ])
          : pool.query(
              'INSERT INTO "Cta" (id,"compositionId","organizerDiscordId",name,"scheduledAt") VALUES ($1,$2,$3,$4,$5)',
              [
                randomUUID(),
                composition.id,
                organizerDiscordId,
                'Test',
                future,
              ],
            )
      ).catch((error: unknown) => error);
      await waitForLock(
        historical ? 'UPDATE "Cta" SET "scheduledAt"' : 'INSERT INTO "Cta"',
      );
      await connection.query('SELECT pg_advisory_unlock($1)', [advisoryKey]);
      await deletion;
      expect(await ctaWriting).toMatchObject({
        code: '23514',
        constraint: 'Cta_composition_available',
      });
      expect(
        await client.composition.findUnique({ where: { id: composition.id } }),
      ).toMatchObject({ deletedAt: cutoff });
      if (historical)
        expect(
          await client.cta.findUnique({ where: { id: historical.id } }),
        ).toEqual(historical);
    } finally {
      await connection.query('SELECT pg_advisory_unlock($1)', [advisoryKey]);
      try {
        await deletion;
        await ctaWriting;
      } finally {
        await pool.query(
          'DROP TRIGGER IF EXISTS hold_composition_delete ON "Composition"; DROP FUNCTION IF EXISTS hold_composition_delete()',
        );
        connection.release();
      }
    }
  },
);
