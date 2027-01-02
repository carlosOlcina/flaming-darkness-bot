import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import { createServer, request as upstreamRequest } from 'node:http';
import request, { type Response } from 'supertest';
import type { App } from 'supertest/types.js';
import { AuthModule } from '../src/auth/auth.module.js';
import { AuthRepository } from '../src/auth/auth.repository.js';
import { DiscordAuthGateway } from '../src/auth/discord-auth.gateway.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { AuthRepositoryDouble } from './auth-repository-double.js';
import {
  ACCESS_TTL,
  SESSION_TTL,
  hashToken,
  newToken,
} from '../src/auth/auth-token.js';
import { AuthError } from '../src/auth/auth-error.js';

const config = {
  mode: 'mock' as const,
  guildId: '123456789012345678',
  adminRoleId: '123456789012345679',
  webOrigin: 'https://web.test',
  secureCookies: true,
};

function cookies(response: Response): string[] {
  const header: unknown = response.headers['set-cookie'];
  return Array.isArray(header)
    ? header.filter((value): value is string => typeof value === 'string')
    : [];
}

function cookie(response: Response, name: string): string {
  return (
    cookies(response)
      .find((value) => value.startsWith(name + '='))
      ?.split(';')[0] ?? ''
  );
}

function token(value: string): string {
  return value.slice(value.indexOf('=') + 1);
}

function location(response: Response): string {
  return String(response.headers.location);
}

describe('HTTP OAuth, sessions and guild authorization (isolated provider and storage)', () => {
  let app: INestApplication<App>;
  let store: AuthRepositoryDouble;
  let gateway: DiscordAuthGateway;
  let net: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    store = new AuthRepositoryDouble();
    net = vi.fn().mockRejectedValue(new Error('Unexpected real network'));
    vi.stubGlobal('fetch', net);
    const module = await Test.createTestingModule({
      imports: [AuthModule.register(config)],
    })
      .overrideProvider(PrismaService)
      .useValue({})
      .overrideProvider(AuthRepository)
      .useValue(store)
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

  function get(path: string) {
    return request(app.getHttpServer()).get(path);
  }

  async function begin(profile = 'member') {
    const response = await get('/api/auth/discord/login?profile=' + profile)
      .set('X-Forwarded-Host', 'untrusted.test')
      .expect(302);
    const callback = new URL(location(response));
    expect(callback.origin).toBe(config.webOrigin);
    return { response, callback, nonce: cookie(response, 'fd_oauth') };
  }

  async function login(profile = 'member', previous: string[] = []) {
    const { callback, nonce } = await begin(profile);
    const response = await get(callback.pathname + callback.search)
      .set('Cookie', [nonce, ...previous])
      .expect(302);
    return {
      response,
      access: cookie(response, 'fd_access'),
      refresh: cookie(response, 'fd_refresh'),
    };
  }

  function refresh(value: string, origin = config.webOrigin) {
    return request(app.getHttpServer())
      .post('/api/auth/refresh')
      .set('Origin', origin)
      .set('Cookie', value);
  }

  function logout(values: string[], origin = config.webOrigin) {
    return request(app.getHttpServer())
      .post('/api/auth/logout')
      .set('Origin', origin)
      .set('Cookie', values);
  }

  function putPolicy(access: string, body: object) {
    return request(app.getHttpServer())
      .put('/api/guild/permissions')
      .set('Origin', config.webOrigin)
      .set('Cookie', access)
      .send(body);
  }

  it('R4/R6/R9/R10/R11/R12/R16/R31/R32 links state to browser and issues scoped cookies with no provider data', async () => {
    const { response, callback, nonce } = await begin();
    expect(cookies(response)[0]).toMatch(
      /Path=\/api\/auth\/discord;.*HttpOnly; Secure; SameSite=Lax/,
    );
    expect(cookies(response)[0]).toMatch(/Max-Age=600/);
    expect(response.headers['cache-control']).toBe('no-store, private');
    expect(response.headers['cdn-cache-control']).toBe('no-store');
    expect(response.headers['vercel-cdn-cache-control']).toBe('no-store');
    expect(response.headers['referrer-policy']).toBe('no-referrer');
    const success = await get(callback.pathname + callback.search)
      .set('Cookie', nonce)
      .expect(302);
    expect(location(success)).toBe(config.webOrigin + '/');
    expect(
      cookies(success).find((value) => value.startsWith('fd_oauth=')),
    ).toContain('Expires=Thu, 01 Jan 1970');
    const access = cookie(success, 'fd_access');
    const refresh = cookie(success, 'fd_refresh');
    expect(
      cookies(success).find((value) => value.startsWith('fd_access=')),
    ).toMatch(/Path=\/api;.*HttpOnly; Secure; SameSite=Lax/);
    expect(
      cookies(success).find((value) => value.startsWith('fd_refresh=')),
    ).toMatch(/Path=\/api\/auth;.*HttpOnly; Secure; SameSite=Lax/);
    expect(cookies(success).join('')).not.toContain('Domain=');
    expect(JSON.stringify([...store.sessions.values()])).not.toContain(
      token(access),
    );
    expect(store.refresh.has(hashToken(token(refresh)))).toBe(true);
    expect(store.oauth.size).toBe(0);
    const member = await get('/api/auth/me').set('Cookie', access).expect(200);
    expect(member.body).toEqual({
      discordId: '700000000000000002',
      username: 'member',
      displayName: 'member',
      avatarHash: null,
      guildId: config.guildId,
      roleIds: ['700000000000000005'],
      isAdmin: false,
      permissions: [],
    });
    expect(JSON.stringify(member.body)).not.toContain(token(access));
    expect(JSON.stringify(member.body)).not.toContain(token(refresh));
    expect(member.headers['cache-control']).toBe('no-store, private');
    expect(
      (await get('/api/auth/me').expect(401)).headers['cache-control'],
    ).toBe('no-store, private');
    expect(
      (
        await get('/api/auth/me')
          .set('Cookie', 'fd_access=' + newToken())
          .expect(401)
      ).body,
    ).toEqual({ statusCode: 401, code: 'UNAUTHENTICATED' });
  });

  it('R12/R31 keeps callback, cookies and no-cache headers through a same-origin HTTP proxy', async () => {
    await app.listen(0, '127.0.0.1');
    const port = Number(new URL(await app.getUrl()).port);
    const proxy = createServer((incoming, outgoing) => {
      const upstream = upstreamRequest(
        {
          host: '127.0.0.1',
          port,
          path: incoming.url,
          method: incoming.method,
          headers: incoming.headers,
        },
        (response) => {
          outgoing.writeHead(response.statusCode ?? 502, response.headers);
          response.pipe(outgoing);
        },
      );
      upstream.on('error', () => outgoing.writeHead(502).end());
      incoming.pipe(upstream);
    });
    const browser = request(proxy);
    const start = await browser
      .get('/api/auth/discord/login?profile=admin')
      .set('Host', 'web.test')
      .expect(302);
    const callback = new URL(location(start));
    expect(callback.origin).toBe(config.webOrigin);
    const result = await browser
      .get(callback.pathname + callback.search)
      .set('Host', 'web.test')
      .set('Cookie', cookie(start, 'fd_oauth'))
      .expect(302);
    expect(location(result)).toBe(config.webOrigin + '/');
    expect(cookies(result).join('')).toContain(
      'HttpOnly; Secure; SameSite=Lax',
    );
    expect(
      (
        await browser
          .get('/api/auth/me')
          .set('Host', 'web.test')
          .set('Cookie', cookie(result, 'fd_access'))
          .expect(200)
      ).body,
    ).toMatchObject({ isAdmin: true });
    expect(result.headers['cache-control']).toBe('no-store, private');
    expect(result.headers['vercel-cdn-cache-control']).toBe('no-store');
  });

  it('R4 rejects missing, mismatched, expired, reused and duplicated states before contacting Discord', async () => {
    const exchange = vi.spyOn(gateway, 'exchangeCode');
    const { callback, nonce } = await begin();
    const path = callback.pathname + callback.search;
    for (const [url, browser] of [
      [path, 'fd_oauth=' + newToken()],
      [path + '&state=' + callback.searchParams.get('state'), nonce],
      [callback.pathname + '?code=code', nonce],
      [path, ''],
    ]) {
      const response = await get(url).set('Cookie', browser).expect(302);
      expect(location(response)).toBe(
        config.webOrigin + '/?authError=INVALID_OAUTH_STATE',
      );
      expect(cookie(response, 'fd_access')).toBe('');
    }
    expect(exchange).not.toHaveBeenCalled();
    await get(path).set('Cookie', nonce).expect(302);
    const replay = await get(path).set('Cookie', nonce).expect(302);
    expect(location(replay)).toContain('INVALID_OAUTH_STATE');
    expect(exchange).toHaveBeenCalledOnce();
    const expired = await begin();
    for (const row of store.oauth.values())
      row.expiresAt = new Date(Date.now() - 1);
    expect(
      location(
        await get(expired.callback.pathname + expired.callback.search)
          .set('Cookie', expired.nonce)
          .expect(302),
      ),
    ).toContain('INVALID_OAUTH_STATE');
    expect(exchange).toHaveBeenCalledOnce();
  });

  it.each([
    ['outsider', 'GUILD_MEMBERSHIP_REQUIRED'],
    ['denied', 'DISCORD_DENIED'],
    ['unavailable', 'DISCORD_UNAVAILABLE'],
    ['invalid-response', 'OAUTH_EXCHANGE_FAILED'],
  ])(
    'R7/R8/R29 mock profile %s returns safe error %s without creating a session',
    async (profile, error) => {
      const result = await login(profile);
      expect(location(result.response)).toBe(
        config.webOrigin + '/?authError=' + error,
      );
      expect(result.access).toBe('');
      expect(store.sessions.size).toBe(0);
      expect(store.oauth.size).toBe(0);
      expect(cookies(result.response).join('')).not.toContain('fd_refresh=');
    },
  );

  it('R13/R14/R15/R17/R18/R22 rotates and revokes sessions, preserving absolute expiry and rejecting CSRF', async () => {
    const first = await login();
    const [session] = store.sessions.values();
    expect(session.expiresAt.getTime() - Date.now()).toBeGreaterThan(
      SESSION_TTL - 10_000,
    );
    expect(session.accessExpiresAt.getTime() - Date.now()).toBeGreaterThan(
      ACCESS_TTL - 10_000,
    );
    const expiresAt = session.expiresAt.getTime();
    await refresh(first.refresh, 'https://foreign.test').expect(403, {
      statusCode: 403,
      code: 'INVALID_ORIGIN',
    });
    await request(app.getHttpServer())
      .post('/api/auth/refresh')
      .set('Cookie', first.refresh)
      .expect(403);
    expect(
      store.refresh.get(hashToken(token(first.refresh)))?.consumedAt,
    ).toBeNull();
    const next = await refresh(first.refresh).expect(204);
    const nextAccess = cookie(next, 'fd_access');
    const nextRefresh = cookie(next, 'fd_refresh');
    expect(nextAccess).not.toBe(first.access);
    expect(nextRefresh).not.toBe(first.refresh);
    expect(session.expiresAt.getTime()).toBe(expiresAt);
    await get('/api/auth/me').set('Cookie', first.access).expect(401);
    await get('/api/auth/me').set('Cookie', nextAccess).expect(200);
    await refresh(first.refresh).expect(401);
    await get('/api/auth/me').set('Cookie', nextAccess).expect(401);
    await refresh(nextRefresh).expect(401);
    const another = await login();
    await logout([another.access, another.refresh], 'null').expect(403);
    await get('/api/auth/me').set('Cookie', another.access).expect(200);
    const ended = await logout([another.access, another.refresh]).expect(204);
    expect(cookies(ended).join('')).toMatch(
      /fd_access=; Path=\/api; Expires=Thu, 01 Jan 1970/,
    );
    expect(cookies(ended).join('')).toMatch(
      /fd_refresh=; Path=\/api\/auth; Expires=Thu, 01 Jan 1970/,
    );
    await logout([another.access, another.refresh]).expect(204);
    await refresh(another.refresh).expect(401);
  });

  it('R6/R15/R19/R20/R21/R23 verifies fresh role and membership, distinguishes transient outage and revokes on guild departure', async () => {
    const admin = await login('admin');
    const member = await login();
    await get('/api/guild/permissions')
      .set('Cookie', member.access)
      .expect(403, { statusCode: 403, code: 'ADMIN_ROLE_REQUIRED' });
    await get('/api/guild/permissions').expect(401);
    expect(
      (await get('/api/auth/me').set('Cookie', admin.access).expect(200)).body,
    ).toMatchObject({ isAdmin: true });
    const role = await gateway.getMember('700000000000000001');
    if (!role) throw new Error('Missing test admin');
    const spy = vi
      .spyOn(gateway, 'getMember')
      .mockResolvedValueOnce({ ...role, roleIds: ['456'] });
    await get('/api/guild/permissions').set('Cookie', admin.access).expect(403);
    spy.mockRejectedValueOnce(new AuthError('DISCORD_UNAVAILABLE'));
    await get('/api/auth/me')
      .set('Cookie', admin.access)
      .expect(503, { statusCode: 503, code: 'DISCORD_UNAVAILABLE' });
    await get('/api/auth/me').set('Cookie', admin.access).expect(200);
    spy.mockResolvedValueOnce(null);
    await refresh(admin.refresh).expect(403, {
      statusCode: 403,
      code: 'GUILD_MEMBERSHIP_REQUIRED',
    });
    await get('/api/auth/me').set('Cookie', admin.access).expect(401);
    const memberSession = await store.findAccess(
      hashToken(token(member.access)),
    );
    if (!memberSession) throw new Error('Missing session');
    memberSession.accessExpiresAt = new Date();
    await get('/api/auth/me').set('Cookie', member.access).expect(401);
    memberSession.expiresAt = new Date();
    await refresh(member.refresh).expect(401);
  });

  it('R24/R25/R26/R27/R28 serves defaults, validates role and revisions atomically, and filters obsolete grants', async () => {
    const admin = await login('admin');
    const member = await login();
    const getSettings = () =>
      get('/api/guild/permissions').set('Cookie', admin.access);
    expect((await getSettings().expect(200)).body).toMatchObject({
      revision: 0,
      adminRoleId: config.adminRoleId,
      availablePermissions: [
        {
          id: 'composition.create',
          label: 'Crear composiciones',
          scope: 'user',
        },
      ],
      policy: { schemaVersion: 1, roleGrants: [], userGrants: [] },
      updatedAt: null,
      outdatedRoleIds: [],
    });
    const memberRole = '700000000000000005';
    const valid = {
      revision: 0,
      roleGrants: [{ roleId: memberRole, permissions: [] }],
    };
    await putPolicy(member.access, valid).expect(403);
    for (const body of [
      { ...valid, adminRoleId: '42' },
      {
        ...valid,
        roleGrants: [{ roleId: config.adminRoleId, permissions: [] }],
      },
      { ...valid, roleGrants: [{ roleId: config.guildId, permissions: [] }] },
      { ...valid, roleGrants: [{ roleId: '42', permissions: [] }] },
      { ...valid, roleGrants: [{ roleId: 'invalid', permissions: [] }] },
      {
        ...valid,
        roleGrants: [{ roleId: memberRole, permissions: ['admin'] }],
      },
      { ...valid, roleGrants: [...valid.roleGrants, ...valid.roleGrants] },
    ]) {
      await putPolicy(admin.access, body).expect(400, {
        statusCode: 400,
        code: 'INVALID_PERMISSION_POLICY',
      });
    }
    expect(store.policies.size).toBe(0);
    expect(
      (await putPolicy(admin.access, valid).expect(200)).body,
    ).toMatchObject({ revision: 1, policy: { roleGrants: valid.roleGrants } });
    await putPolicy(admin.access, valid).expect(409, {
      statusCode: 409,
      code: 'PERMISSION_REVISION_CONFLICT',
    });
    expect((await getSettings().expect(200)).body).toMatchObject({
      revision: 1,
      policy: { roleGrants: valid.roleGrants },
    });
    vi.spyOn(gateway, 'getGuildRoles').mockResolvedValue([
      { id: config.adminRoleId, name: 'Maestro' },
    ]);
    expect((await getSettings().expect(200)).body).toMatchObject({
      policy: { roleGrants: [] },
      outdatedRoleIds: [memberRole],
    });
  });

  it('composition-management-api R30–R39/R45/R46 grants and revokes a member permission without another session', async () => {
    const admin = await login('admin');
    const member = await login();
    const memberId = '700000000000000002';
    const grant = { discordId: memberId, permissions: ['composition.create'] };
    const base = { revision: 1, roleGrants: [] };
    store.policies.set(config.guildId, {
      revision: 1,
      policy: { schemaVersion: 1, roleGrants: [] },
      updatedAt: new Date(),
    });
    const readSettings = () =>
      get('/api/guild/permissions').set('Cookie', admin.access);
    const readMe = () => get('/api/auth/me').set('Cookie', member.access);
    expect((await readSettings().expect(200)).body).toMatchObject({
      policy: { userGrants: [] },
    });
    expect((await readMe().expect(200)).body).toMatchObject({
      permissions: [],
    });
    await get('/api/guild/permissions')
      .set('Cookie', member.access)
      .expect(403);
    await putPolicy(member.access, { ...base, userGrants: [grant] }).expect(
      403,
    );
    for (const userGrants of [
      [grant, grant],
      [{ ...grant, discordId: 'invalid' }],
      [{ ...grant, discordId: '700000000000000003' }],
      [{ ...grant, permissions: [] }],
      [{ ...grant, permissions: ['admin'] }],
    ])
      await putPolicy(admin.access, { ...base, userGrants }).expect(400);
    await putPolicy(admin.access, {
      ...base,
      roleGrants: [
        { roleId: '700000000000000005', permissions: ['composition.create'] },
      ],
    }).expect(400);
    expect((await readSettings().expect(200)).body).toMatchObject({
      revision: 1,
    });
    expect(
      (
        await putPolicy(admin.access, { ...base, userGrants: [grant] }).expect(
          200,
        )
      ).body,
    ).toMatchObject({
      revision: 2,
      policy: { userGrants: [grant] },
    });
    await putPolicy(admin.access, { ...base, userGrants: [] }).expect(409);
    expect((await readMe().expect(200)).body).toMatchObject({
      permissions: ['composition.create'],
    });
    expect(
      (await putPolicy(admin.access, { ...base, revision: 2 }).expect(200))
        .body,
    ).toMatchObject({
      revision: 3,
      policy: { userGrants: [grant] },
    });
    const departed = await login();
    vi.spyOn(gateway, 'getMember').mockResolvedValueOnce(null);
    await get('/api/auth/me').set('Cookie', departed.access).expect(403);
    expect(
      (
        await putPolicy(admin.access, {
          ...base,
          revision: 3,
          userGrants: [],
        }).expect(200)
      ).body,
    ).toMatchObject({
      revision: 4,
      policy: { userGrants: [] },
    });
    expect((await readMe().expect(200)).body).toMatchObject({
      permissions: [],
    });
    expect(
      (await get('/api/auth/me').set('Cookie', admin.access).expect(200)).body,
    ).toMatchObject({ permissions: ['composition.create'] });
    vi.spyOn(store, 'getPolicy').mockRejectedValueOnce(
      new Error('private data'),
    );
    await readMe().expect(503, { statusCode: 503, code: 'AUTH_UNAVAILABLE' });
  });

  it('R17/R32 revokes previous session only after successful replacement and handles persistence faults without leaking data', async () => {
    const first = await login();
    const failed = await login('denied', [first.access, first.refresh]);
    expect(failed.access).toBe('');
    await get('/api/auth/me').set('Cookie', first.access).expect(200);
    const second = await login('admin', [first.access, first.refresh]);
    await get('/api/auth/me').set('Cookie', first.access).expect(401);
    await get('/api/auth/me').set('Cookie', second.access).expect(200);
    vi.spyOn(store, 'createSession').mockRejectedValueOnce(
      new Error('secret persistence sentinel'),
    );
    const result = await login();
    expect(location(result.response)).toBe(
      config.webOrigin + '/?authError=AUTH_UNAVAILABLE',
    );
    expect(result.access).toBe('');
    expect(result.response.text).not.toContain('secret persistence sentinel');
  });
});
