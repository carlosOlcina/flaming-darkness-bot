import { readAuthConfig } from './auth.config.js';
import { readDiscordConfig } from '../discord/discord.config.js';

const env = {
  NODE_ENV: 'test',
  DISCORD_MODE: 'mock',
  DISCORD_GUILD_ID: '123456789012345678',
  DISCORD_ADMIN_ROLE_ID: '123456789012345679',
  WEB_ORIGIN: 'http://localhost:5173',
};

function read(overrides: NodeJS.ProcessEnv = {}) {
  const values = { ...env, ...overrides };
  return readAuthConfig(values, readDiscordConfig(values));
}

describe('OAuth configuration', () => {
  it('R1/R2/R34 validates mandatory admin and local origin', () => {
    expect(read()).toMatchObject({
      mode: 'mock',
      adminRoleId: env.DISCORD_ADMIN_ROLE_ID,
      webOrigin: env.WEB_ORIGIN,
      secureCookies: false,
    });
    for (const id of [
      undefined,
      '0',
      '01',
      env.DISCORD_GUILD_ID,
      '18446744073709551616',
    ]) {
      expect(() => read({ DISCORD_ADMIN_ROLE_ID: id })).toThrow(
        'DISCORD_ADMIN_ROLE_ID',
      );
    }
  });

  it('R2/R30 refuses insecure origins, invalid URLs, missing client and production mocks', () => {
    for (const origin of [
      undefined,
      'https://web.test/',
      'https://user:pass@web.test',
      'https://web.test?q=1',
      'http://web.test',
    ]) {
      expect(() => read({ WEB_ORIGIN: origin })).toThrow('WEB_ORIGIN');
    }
    const real = {
      NODE_ENV: 'production',
      DISCORD_MODE: 'real',
      DISCORD_BOT_TOKEN: 'synthetic',
      WEB_ORIGIN: 'https://web.test',
    };
    expect(() => read({ NODE_ENV: 'production' })).toThrow('DISCORD_MODE=mock');
    expect(() => read(real)).toThrow('DISCORD_CLIENT_ID');
    expect(() => read({ ...real, DISCORD_CLIENT_ID: '42' })).toThrow(
      'DISCORD_CLIENT_SECRET',
    );
    expect(() =>
      read({ ...real, WEB_ORIGIN: 'http://localhost:5173' }),
    ).toThrow('WEB_ORIGIN');
    expect(
      read({
        ...real,
        DISCORD_CLIENT_ID: '42',
        DISCORD_CLIENT_SECRET: 'secret',
      }),
    ).toMatchObject({ secureCookies: true, mode: 'real' });
  });
});
