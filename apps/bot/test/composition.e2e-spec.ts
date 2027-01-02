import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request, { type Response } from 'supertest';
import type { App } from 'supertest/types.js';
import type {
  CompositionDetails,
  CreateComposition,
} from '@flaming-darkness/contracts';
import { AuthModule } from '../src/auth/auth.module.js';
import { AuthRepository } from '../src/auth/auth.repository.js';
import { DiscordAuthGateway } from '../src/auth/discord-auth.gateway.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { CompositionModule } from '../src/composition/composition.module.js';
import { CompositionRepository } from '../src/composition/composition.repository.js';
import { CompositionError } from '../src/composition/composition-error.js';
import { AuthRepositoryDouble } from './auth-repository-double.js';
import { hashToken } from '../src/auth/auth-token.js';

const config = {
  mode: 'mock' as const,
  guildId: '123456789012345678',
  adminRoleId: '123456789012345679',
  webOrigin: 'https://web.test',
  secureCookies: true,
};
const route = '/api/guild/compositions';
const input = {
  name: '  Raid ',
  parties: [
    { roles: [{ name: 'Tank', capacity: 2 }] },
    { name: 'Flank', roles: [{ name: 'DPS', capacity: 1 }] },
  ],
};
const id = 'a0000000-0000-0000-0000-000000000001';

function cookie(response: Response, name: string): string {
  const header: unknown = response.headers['set-cookie'];
  return Array.isArray(header)
    ? (header
        .filter((value): value is string => typeof value === 'string')
        .find((value) => value.startsWith(name + '='))
        ?.split(';')[0] ?? '')
    : '';
}

function composition(input: CreateComposition): CompositionDetails {
  return {
    id,
    name: input.name,
    createdAt: '2027-01-01T00:00:00.000Z',
    parties: input.parties.map((party, index) => ({
      id: randomUUID(),
      name: party.name ?? `Party ${index + 1}`,
      position: index + 1,
      roles: party.roles.map((role, roleIndex) => ({
        id: randomUUID(),
        name: role.name,
        position: roleIndex + 1,
        capacity: role.capacity,
        slots: Array.from({ length: role.capacity }, (_, slotIndex) => ({
          id: randomUUID(),
          position: slotIndex + 1,
        })),
      })),
    })),
  };
}

function repositoryDouble() {
  const rows = new Map<string, CompositionDetails>();
  const lookup = (id: string) => {
    const row = rows.get(id);
    if (!row) throw new CompositionError('COMPOSITION_NOT_FOUND');
    return row;
  };
  return {
    create: vi.fn(async (input: CreateComposition) => {
      const row = composition(input);
      rows.set(row.id, row);
      return row;
    }),
    list: vi.fn(async () => [...rows.values()]),
    get: vi.fn(async (id: string) => lookup(id)),
    rename: vi.fn(async (id: string, name: string) => {
      const row = { ...lookup(id), name };
      rows.set(id, row);
      return row;
    }),
    remove: vi.fn(async (id: string, _now: () => Date) => {
      lookup(id);
      rows.delete(id);
    }),
  } satisfies CompositionRepository;
}

describe('composition management HTTP routes', () => {
  let app: INestApplication<App>;
  let store: AuthRepositoryDouble;
  let repository: ReturnType<typeof repositoryDouble>;
  let gateway: DiscordAuthGateway;
  let net: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    store = new AuthRepositoryDouble();
    repository = repositoryDouble();
    net = vi.fn().mockRejectedValue(new Error('Unexpected real network'));
    vi.stubGlobal('fetch', net);
    const module = await Test.createTestingModule({
      imports: [CompositionModule.register(AuthModule.register(config))],
    })
      .overrideProvider(PrismaService)
      .useValue({})
      .overrideProvider(AuthRepository)
      .useValue(store)
      .overrideProvider(CompositionRepository)
      .useValue(repository)
      .compile();
    app = module.createNestApplication();
    gateway = module.get(DiscordAuthGateway);
    await app.init();
  });

  afterEach(async () => {
    expect(net).not.toHaveBeenCalled();
    await app.close();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  function agent() {
    return request(app.getHttpServer());
  }

  async function login(profile: 'admin' | 'member') {
    const begin = await agent()
      .get('/api/auth/discord/login?profile=' + profile)
      .expect(302);
    const callback = new URL(String(begin.headers.location));
    const response = await agent()
      .get(callback.pathname + callback.search)
      .set('Cookie', cookie(begin, 'fd_oauth'))
      .expect(302);
    return cookie(response, 'fd_access');
  }

  function post(access: string) {
    return agent()
      .post(route)
      .set('Cookie', access)
      .set('Origin', config.webOrigin);
  }
  function patch(access: string, compositionId = id) {
    return agent()
      .patch(route + '/' + compositionId)
      .set('Cookie', access)
      .set('Origin', config.webOrigin);
  }
  function remove(access: string, compositionId = id) {
    return agent()
      .delete(route + '/' + compositionId)
      .set('Cookie', access)
      .set('Origin', config.webOrigin);
  }
  function policy(access: string, revision: number, userGrants: object[]) {
    return agent()
      .put('/api/guild/permissions')
      .set('Cookie', access)
      .set('Origin', config.webOrigin)
      .send({ revision, roleGrants: [], userGrants });
  }

  function assertHeaders(response: Response) {
    expect(response.headers).toMatchObject({
      'cache-control': 'no-store, private',
      'cdn-cache-control': 'no-store',
      'vercel-cdn-cache-control': 'no-store',
      'referrer-policy': 'no-referrer',
    });
  }

  it('R1/R2/R3/R4/R5/R29 protects all routes before accessing persistence', async () => {
    const access = await login('member');
    const allRoutes = [
      () => agent().get(route),
      () => agent().get(route + '/' + id),
      () => agent().post(route).set('Origin', config.webOrigin).send(input),
      () =>
        agent()
          .patch(route + '/' + id)
          .set('Origin', config.webOrigin)
          .send({ name: 'Renamed' }),
      () =>
        agent()
          .delete(route + '/' + id)
          .set('Origin', config.webOrigin),
    ];
    for (const call of allRoutes) assertHeaders(await call().expect(401));
    const memberCheck = vi.spyOn(gateway, 'getMember');
    for (const call of allRoutes) {
      const departed = await login('member');
      memberCheck.mockResolvedValueOnce(null);
      await call().set('Cookie', departed).expect(403, {
        statusCode: 403,
        code: 'GUILD_MEMBERSHIP_REQUIRED',
      });
    }
    memberCheck.mockRestore();
    await post(access).send(input).expect(403, {
      statusCode: 403,
      code: 'COMPOSITION_CREATE_PERMISSION_REQUIRED',
    });
    await patch(access).send({ name: 'Renamed' }).expect(403);
    await remove(access).expect(403);
    const admin = await login('admin');
    for (const origin of [
      undefined,
      'https://other.test',
      'https://web.test, https://web.test',
    ]) {
      const calls = [
        agent().post(route).set('Cookie', admin).send(input),
        agent()
          .patch(route + '/' + id)
          .set('Cookie', admin)
          .send({ name: 'Renamed' }),
        agent()
          .delete(route + '/' + id)
          .set('Cookie', admin),
      ];
      for (const call of calls) {
        if (origin) call.set('Origin', origin);
        assertHeaders(
          await call.expect(403, { statusCode: 403, code: 'INVALID_ORIGIN' }),
        );
      }
    }
    const session = await store.findAccess(
      hashToken(access.slice(access.indexOf('=') + 1)),
    );
    if (!session) throw new Error('Missing test session');
    await store.revoke(session.id, new Date());
    for (const call of allRoutes)
      await call().set('Cookie', access).expect(401);
    for (const operation of Object.values(repository))
      expect(operation).not.toHaveBeenCalled();
  });

  it('R5–R10/R18–R22/R27/R41 creates, queries, renames and removes via the public contract', async () => {
    const admin = await login('admin');
    const member = await login('member');
    expect(
      (await agent().get(route).set('Cookie', member).expect(200)).body,
    ).toEqual([]);
    const created = await post(admin).send(input).expect(201);
    assertHeaders(created);
    expect(created.body).toMatchObject({
      id,
      name: 'Raid',
      parties: [
        {
          name: 'Party 1',
          position: 1,
          roles: [
            {
              name: 'Tank',
              position: 1,
              capacity: 2,
              slots: [{ position: 1 }, { position: 2 }],
            },
          ],
        },
        {
          name: 'Flank',
          position: 2,
          roles: [
            { name: 'DPS', position: 1, capacity: 1, slots: [{ position: 1 }] },
          ],
        },
      ],
    });
    expect(
      (await agent().get(route).set('Cookie', member).expect(200)).body,
    ).toEqual([created.body]);
    expect(
      (
        await agent()
          .get(route + '/' + id)
          .set('Cookie', member)
          .expect(200)
      ).body,
    ).toEqual(created.body);
    const renamed = await patch(admin).send({ name: ' New name ' }).expect(200);
    expect(renamed.body).toEqual({ ...created.body, name: 'New name' });
    await patch(admin).send({ name: 'Changed', parties: [] }).expect(400);
    expect(
      (
        await agent()
          .get(route + '/' + id)
          .set('Cookie', member)
          .expect(200)
      ).body,
    ).toEqual(renamed.body);
    const deleted = await remove(admin).expect(204);
    expect(deleted.text).toBe('');
    assertHeaders(deleted);
    expect(
      (await agent().get(route).set('Cookie', member).expect(200)).body,
    ).toEqual([]);
    await agent()
      .get(route + '/' + id)
      .set('Cookie', member)
      .expect(404);
    await remove(admin).expect(404);
  });

  it('R11–R15/R23/R26–R28 validates inputs and maps expected and unexpected repository errors', async () => {
    const admin = await login('admin');
    for (const body of [
      { ...input, parties: [] },
      { ...input, parties: [{ roles: [] }] },
      { ...input, parties: [{ roles: [{ name: 'Tank', capacity: 0 }] }] },
      {
        ...input,
        parties: [{ roles: [{ name: 'Tank', capacity: 2147483648 }] }],
      },
      { ...input, name: ' ' },
      { ...input, name: 'a'.repeat(101) },
      { ...input, id },
    ])
      await post(admin)
        .send(body)
        .expect(400, { statusCode: 400, code: 'INVALID_COMPOSITION' });
    expect(repository.create).not.toHaveBeenCalled();
    await agent()
      .get(route + '/invalid')
      .set('Cookie', admin)
      .expect(400, { statusCode: 400, code: 'INVALID_COMPOSITION_ID' });
    await patch(admin, 'invalid').send({ name: 'New' }).expect(400);
    await remove(admin, 'invalid').expect(400);
    await agent()
      .get(route + '/' + id)
      .set('Cookie', admin)
      .expect(404, { statusCode: 404, code: 'COMPOSITION_NOT_FOUND' });
    await patch(admin).send({ name: 'New' }).expect(404);
    await remove(admin).expect(404);
    repository.remove.mockRejectedValueOnce(
      new CompositionError('COMPOSITION_IN_USE'),
    );
    await remove(admin).expect(409, {
      statusCode: 409,
      code: 'COMPOSITION_IN_USE',
    });
    repository.create.mockRejectedValueOnce(
      new Error('private database details'),
    );
    const error = await post(admin)
      .send(input)
      .expect(503, { statusCode: 503, code: 'COMPOSITION_UNAVAILABLE' });
    expect(error.text).not.toContain('private database details');
  });

  it('R6/R29–R32/R37/R38/R45/R46 grants creation only, immediately applies revocation and fails closed', async () => {
    const admin = await login('admin');
    const member = await login('member');
    const grant = {
      discordId: '700000000000000002',
      permissions: ['composition.create'],
    };
    await post(member).send(input).expect(403);
    await policy(member, 0, [grant]).expect(403);
    await policy(admin, 0, [grant]).expect(200);
    expect(
      (await agent().get('/api/auth/me').set('Cookie', member).expect(200))
        .body,
    ).toMatchObject({ permissions: ['composition.create'] });
    await post(member).send(input).expect(201);
    await patch(member).send({ name: 'Changed' }).expect(403);
    await remove(member).expect(403);
    await policy(admin, 1, []).expect(200);
    expect(
      (await agent().get('/api/auth/me').set('Cookie', member).expect(200))
        .body,
    ).toMatchObject({ permissions: [] });
    await post(member).send(input).expect(403);
    vi.spyOn(store, 'getPolicy').mockRejectedValueOnce(
      new Error('private policy error'),
    );
    await post(member)
      .send(input)
      .expect(503, { statusCode: 503, code: 'AUTH_UNAVAILABLE' });
    expect(repository.create).toHaveBeenCalledTimes(1);
    expect(repository.rename).not.toHaveBeenCalled();
    expect(repository.remove).not.toHaveBeenCalled();
  });
});
