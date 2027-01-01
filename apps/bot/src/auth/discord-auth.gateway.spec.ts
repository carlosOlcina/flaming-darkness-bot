import {
  RealDiscordAuthGateway,
  MockDiscordAuthGateway,
} from './discord-auth.gateway.js';
import { pkceChallenge } from './auth-token.js';

const config = {
  mode: 'real' as const,
  guildId: '123',
  adminRoleId: '124',
  webOrigin: 'https://web.test',
  secureCookies: true,
  botToken: 'secret-bot',
  clientId: '125',
  clientSecret: 'secret-client',
};
const identity = {
  id: '126',
  username: 'name',
  global_name: 'Name',
  avatar: null,
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status });
}

describe('Discord HTTP boundary', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('R3/R5/R32 authorizes with only identify and PKCE, exchanges code with confidential authentication', async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(
        json({
          access_token: 'provider-access',
          refresh_token: 'provider-refresh',
          token_type: 'Bearer',
        }),
      )
      .mockResolvedValueOnce(json(identity));
    vi.stubGlobal('fetch', fetch);
    const gateway = new RealDiscordAuthGateway(config);
    const url = new URL(gateway.authorizationUrl('state', 'verifier'));
    expect(url.origin + url.pathname).toBe(
      'https://discord.com/oauth2/authorize',
    );
    expect(Object.fromEntries(url.searchParams)).toEqual({
      response_type: 'code',
      client_id: '125',
      redirect_uri: 'https://web.test/api/auth/discord/callback',
      scope: 'identify',
      state: 'state',
      code_challenge_method: 'S256',
      code_challenge: pkceChallenge('verifier'),
    });
    expect(await gateway.exchangeCode('code', 'verifier')).toEqual({
      discordId: '126',
      username: 'name',
      displayName: 'Name',
      avatarHash: null,
    });
    expect(fetch).toHaveBeenNthCalledWith(
      1,
      'https://discord.com/api/v10/oauth2/token',
      expect.objectContaining({
        headers: {
          Authorization:
            'Basic ' + Buffer.from('125:secret-client').toString('base64'),
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          grant_type: 'authorization_code',
          code: 'code',
          redirect_uri: 'https://web.test/api/auth/discord/callback',
          code_verifier: 'verifier',
        }),
        method: 'POST',
        redirect: 'error',
      }),
    );
    expect(fetch).toHaveBeenNthCalledWith(
      2,
      'https://discord.com/api/v10/users/@me',
      expect.objectContaining({
        headers: { Authorization: 'Bearer provider-access' },
      }),
    );
  });

  it('R8/R19/R20/R23/R25 distinguishes absent members from invalid roles, identity, network and Discord errors', async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(
        json({ user: identity, roles: ['124'], nick: 'Guild Nick' }),
      )
      .mockResolvedValueOnce(json({ code: 10007 }, 404))
      .mockResolvedValueOnce(json({ code: 50001 }, 404))
      .mockResolvedValueOnce(json({ user: identity, roles: ['x'] }))
      .mockRejectedValueOnce(new Error('secret-bot'))
      .mockResolvedValueOnce(json([{ id: '124', name: 'Maestro' }]))
      .mockResolvedValueOnce(json([{ id: 'bad' }]))
      .mockResolvedValueOnce(json({ access_token: '', token_type: 'bearer' }));
    vi.stubGlobal('fetch', fetch);
    const gateway = new RealDiscordAuthGateway(config);
    expect(await gateway.getMember('126')).toMatchObject({
      guildId: '123',
      roleIds: ['124'],
      displayName: 'Guild Nick',
    });
    expect(fetch).toHaveBeenNthCalledWith(
      1,
      'https://discord.com/api/v10/guilds/123/members/126',
      expect.objectContaining({ headers: { Authorization: 'Bot secret-bot' } }),
    );
    expect(await gateway.getMember('126')).toBeNull();
    for (let count = 0; count < 3; count++) {
      await expect(gateway.getMember('126')).rejects.toMatchObject({
        code: 'DISCORD_UNAVAILABLE',
      });
    }
    expect(await gateway.getGuildRoles()).toEqual([
      { id: '124', name: 'Maestro' },
    ]);
    await expect(gateway.getGuildRoles()).rejects.toMatchObject({
      code: 'DISCORD_UNAVAILABLE',
    });
    await expect(
      gateway.exchangeCode('code', 'verifier'),
    ).rejects.toMatchObject({ code: 'OAUTH_EXCHANGE_FAILED' });
  });

  it('R29 mock binds codes to the transaction verifier and simulates failures without network', async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockRejectedValue(new Error('Unexpected real network'));
    vi.stubGlobal('fetch', fetch);
    const gateway = new MockDiscordAuthGateway({ ...config, mode: 'mock' });
    const url = new URL(gateway.authorizationUrl('state', 'verifier', 'admin'));
    const code = url.searchParams.get('code') ?? '';
    expect((await gateway.exchangeCode(code, 'verifier')).username).toBe(
      'admin',
    );
    await expect(
      gateway.exchangeCode(code, 'wrong-verifier'),
    ).rejects.toMatchObject({ code: 'OAUTH_EXCHANGE_FAILED' });
    expect(fetch).not.toHaveBeenCalled();
  });
});
