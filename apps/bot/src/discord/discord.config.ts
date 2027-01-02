const MAX_SNOWFLAKE = 18446744073709551615n;

export type DiscordConfig =
  | { readonly mode: 'real'; readonly guildId: string; readonly token: string }
  | { readonly mode: 'mock'; readonly guildId: string };

export const DISCORD_CONFIG: unique symbol = Symbol('DISCORD_CONFIG');

export class DiscordConfigurationError extends Error {}

export function isDiscordGuildId(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value === value.trim() &&
    /^[1-9][0-9]{0,19}$/.test(value) &&
    BigInt(value) <= MAX_SNOWFLAKE
  );
}

export function readDiscordConfig(env: NodeJS.ProcessEnv): DiscordConfig {
  const mode = env.DISCORD_MODE ?? 'real';
  if (mode !== 'real' && mode !== 'mock') {
    throw new DiscordConfigurationError('DISCORD_MODE must be real or mock');
  }

  const guildId = env.DISCORD_GUILD_ID;
  if (!isDiscordGuildId(guildId)) {
    throw new DiscordConfigurationError(
      'DISCORD_GUILD_ID must be a positive Discord snowflake',
    );
  }

  if (mode === 'mock') {
    if (env.NODE_ENV !== 'development' && env.NODE_ENV !== 'test') {
      throw new DiscordConfigurationError(
        'DISCORD_MODE=mock requires NODE_ENV=development or test',
      );
    }
    return { mode, guildId };
  }

  const token = env.DISCORD_BOT_TOKEN;
  if (!token || /\s/.test(token)) {
    throw new DiscordConfigurationError(
      'DISCORD_BOT_TOKEN must be present without whitespace',
    );
  }
  return { mode, guildId, token };
}
