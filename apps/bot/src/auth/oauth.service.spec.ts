import { OAuthService } from './oauth.service.js';
import { AuthSessionService } from './auth-session.service.js';
import { GuildAuthorizationService } from './guild-authorization.service.js';
import { RealDiscordAuthGateway } from './discord-auth.gateway.js';
import { AuthRepositoryDouble } from '../../test/auth-repository-double.js';
import { newToken } from './auth-token.js';
import { AuthError } from './auth-error.js';

const config = {
  mode: 'real' as const,
  guildId: '123',
  adminRoleId: '124',
  webOrigin: 'https://web.test',
  secureCookies: true,
  botToken: 'bot-secret',
  clientSecret: 'client-secret',
  clientId: '125',
};

describe('Real OAuth transaction orchestration', () => {
  const repository = new AuthRepositoryDouble();
  const gateway = new RealDiscordAuthGateway(config);
  const auth = new GuildAuthorizationService(config);
  const sessions = new AuthSessionService(repository, gateway, auth);
  const oauth = new OAuthService(config, repository, gateway, sessions);

  afterEach(() => vi.restoreAllMocks());

  it('R3/R4/R29 rejects duplicate and foreign issuer, ignores mock profile, accepts issuer and exchanges once', async () => {
    const exchange = vi.spyOn(gateway, 'exchangeCode').mockResolvedValue({
      discordId: '126',
      username: 'name',
      displayName: 'Name',
      avatarHash: null,
    });
    vi.spyOn(gateway, 'getMember').mockResolvedValue({
      discordId: '126',
      username: 'name',
      displayName: 'Name',
      avatarHash: null,
      guildId: '123',
      roleIds: [],
    });
    const { url, nonce } = await oauth.begin('admin');
    const authorization = new URL(url);
    expect(authorization.origin).toBe('https://discord.com');
    expect(authorization.searchParams.has('profile')).toBe(false);
    const verifier = await oauth.consume(
      authorization.searchParams.get('state'),
      nonce,
    );
    for (const issuer of [
      undefined,
      'https://evil.test',
      ['https://discord.com', 'https://discord.com'],
    ]) {
      await expect(
        oauth.complete({ code: 'code', iss: issuer }, verifier, {}),
      ).rejects.toMatchObject({ code: 'INVALID_OAUTH_STATE' });
    }
    await expect(
      oauth.complete(
        { code: ['code', 'code'], iss: 'https://discord.com' },
        verifier,
        {},
      ),
    ).rejects.toMatchObject({ code: 'INVALID_OAUTH_STATE' });
    expect(exchange).not.toHaveBeenCalled();
    const response = await oauth.complete(
      { code: 'valid-code', iss: 'https://discord.com' },
      verifier,
      {},
    );
    expect(exchange).toHaveBeenCalledExactlyOnceWith('valid-code', verifier);
    expect(response.access).toHaveLength(43);
    await expect(
      oauth.consume(authorization.searchParams.get('state'), nonce),
    ).rejects.toMatchObject({ code: 'INVALID_OAUTH_STATE' });
    await expect(oauth.consume(newToken(), nonce)).rejects.toMatchObject({
      code: 'INVALID_OAUTH_STATE',
    });
  });

  it('R20 grants administration only for the configured guild role ID', () => {
    expect(auth.evaluate('123', ['124'])).toBe(true);
    expect(auth.evaluate('123', ['8'])).toBe(false);
    expect(auth.evaluate('123', [])).toBe(false);
    expect(() => auth.evaluate('456', ['124'])).toThrow(AuthError);
  });
});
