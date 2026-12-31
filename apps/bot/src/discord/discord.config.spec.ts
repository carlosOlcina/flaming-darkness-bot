import {
  DiscordConfigurationError,
  readDiscordConfig,
} from './discord.config.js';

const guildId = '123456789012345678';
const token = 'synthetic-token';
const realEnv = {
  DISCORD_GUILD_ID: guildId,
  DISCORD_BOT_TOKEN: token,
};

describe('Discord configuration', () => {
  it('R4 R5 resolves guild ID and bot token from the provided environment', () => {
    expect(readDiscordConfig(realEnv)).toEqual({
      mode: 'real',
      guildId,
      token,
    });
    expect(readDiscordConfig({ ...realEnv, DISCORD_MODE: 'real' })).toEqual({
      mode: 'real',
      guildId,
      token,
    });
    expect(
      readDiscordConfig({
        ...realEnv,
        DISCORD_GUILD_ID: '18446744073709551615',
      }).guildId,
    ).toBe('18446744073709551615');
  });

  it.each([
    undefined,
    '',
    '0',
    '01',
    '-1',
    '+1',
    '123 ',
    '123\n',
    'abc',
    '18446744073709551616',
  ])('R6 rejects invalid guild ID %s', (invalid) => {
    expect(() =>
      readDiscordConfig({ ...realEnv, DISCORD_GUILD_ID: invalid }),
    ).toThrow(DiscordConfigurationError);
    expect(() =>
      readDiscordConfig({ ...realEnv, DISCORD_GUILD_ID: invalid }),
    ).toThrow('DISCORD_GUILD_ID');
  });

  it.each([undefined, '', ' ', 'token with spaces', 'token\n'])(
    'R7 requires a valid real-mode token (%s)',
    (invalid) => {
      expect(() =>
        readDiscordConfig({ ...realEnv, DISCORD_BOT_TOKEN: invalid }),
      ).toThrow('DISCORD_BOT_TOKEN');
    },
  );

  it.each(['unknown', '', 'MOCK'])(
    'R8 rejects unsupported integration mode %s',
    (mode) => {
      expect(() =>
        readDiscordConfig({ ...realEnv, DISCORD_MODE: mode }),
      ).toThrow('DISCORD_MODE');
    },
  );

  it.each(['development', 'test'])(
    'R12 R13 R14 resolves token-free mock configuration in %s',
    (NODE_ENV) => {
      expect(
        readDiscordConfig({ ...realEnv, DISCORD_MODE: 'mock', NODE_ENV }),
      ).toEqual({ mode: 'mock', guildId });
      expect(
        readDiscordConfig({
          DISCORD_GUILD_ID: guildId,
          DISCORD_MODE: 'mock',
          NODE_ENV,
        }),
      ).toEqual({ mode: 'mock', guildId });
    },
  );

  it.each([undefined, '', 'production', 'staging'])(
    'R14 rejects mock outside development and test (%s)',
    (NODE_ENV) => {
      expect(() =>
        readDiscordConfig({ ...realEnv, DISCORD_MODE: 'mock', NODE_ENV }),
      ).toThrow('NODE_ENV');
    },
  );

  it('R17 omits token contents from configuration errors', () => {
    const secret = 'synthetic-secret with whitespace';
    const result = () =>
      readDiscordConfig({ ...realEnv, DISCORD_BOT_TOKEN: secret });
    expect(result).toThrow('DISCORD_BOT_TOKEN');
    expect(result).not.toThrow(secret);
  });
});
