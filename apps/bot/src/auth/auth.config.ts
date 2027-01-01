import {
  DiscordConfigurationError,
  isDiscordGuildId,
  type DiscordConfig,
} from '../discord/discord.config.js';

type AuthConfigBase = {
  readonly guildId: string;
  readonly adminRoleId: string;
  readonly webOrigin: string;
  readonly secureCookies: boolean;
};

export type AuthConfig = AuthConfigBase &
  (
    | { readonly mode: 'mock' }
    | {
        readonly mode: 'real';
        readonly botToken: string;
        readonly clientId: string;
        readonly clientSecret: string;
      }
  );

export const AUTH_CONFIG = Symbol('AUTH_CONFIG');

export function readAuthConfig(
  env: NodeJS.ProcessEnv,
  discord: DiscordConfig,
): AuthConfig {
  const adminRoleId = env.DISCORD_ADMIN_ROLE_ID;
  if (!isDiscordGuildId(adminRoleId) || adminRoleId === discord.guildId) {
    throw new DiscordConfigurationError(
      'DISCORD_ADMIN_ROLE_ID must be a distinct Discord snowflake',
    );
  }
  const webOrigin = env.WEB_ORIGIN;
  const origin = parseOrigin(webOrigin);
  const local = env.NODE_ENV === 'development' || env.NODE_ENV === 'test';
  const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(
    origin.hostname,
  );
  if (
    origin.protocol !== 'https:' &&
    !(origin.protocol === 'http:' && local && loopback)
  ) {
    throw new DiscordConfigurationError(
      'WEB_ORIGIN requires HTTPS outside local development or testing',
    );
  }
  const base = {
    guildId: discord.guildId,
    adminRoleId,
    webOrigin: origin.origin,
    secureCookies: origin.protocol === 'https:',
  };
  if (discord.mode === 'mock') {
    return { ...base, mode: 'mock' };
  }
  const clientId = env.DISCORD_CLIENT_ID;
  const clientSecret = env.DISCORD_CLIENT_SECRET;
  if (!isDiscordGuildId(clientId)) {
    throw new DiscordConfigurationError(
      'DISCORD_CLIENT_ID must be a Discord snowflake',
    );
  }
  if (!clientSecret || /\s/.test(clientSecret)) {
    throw new DiscordConfigurationError(
      'DISCORD_CLIENT_SECRET must be present without whitespace',
    );
  }
  return {
    ...base,
    mode: 'real',
    botToken: discord.token,
    clientId,
    clientSecret,
  };
}

function parseOrigin(value: string | undefined): URL {
  if (value) {
    try {
      const url = new URL(value);
      if (value === url.origin && !url.username && !url.password) {
        return url;
      }
    } catch {
      // Do not disclose raw configuration values.
    }
  }
  throw new DiscordConfigurationError('WEB_ORIGIN must be a canonical origin');
}
