import { Inject, Injectable } from '@nestjs/common';
import type { GuildRole } from '@flaming-darkness/contracts';
import { isDiscordGuildId } from '../discord/discord.config.js';
import { AUTH_CONFIG, type AuthConfig } from './auth.config.js';
import { AuthError } from './auth-error.js';
import { pkceChallenge } from './auth-token.js';

const DISCORD_ORIGIN = 'https://discord.com';
const API = DISCORD_ORIGIN + '/api/v10';
const REQUEST_TIMEOUT = 10_000;

export type DiscordIdentity = {
  discordId: string;
  username: string;
  displayName: string;
  avatarHash: string | null;
};
export type VerifiedGuildMember = DiscordIdentity & {
  guildId: string;
  roleIds: readonly string[];
};
export const mockProfiles = [
  'admin',
  'member',
  'outsider',
  'denied',
  'unavailable',
  'invalid-response',
] as const;
export type MockProfile = (typeof mockProfiles)[number];

export abstract class DiscordAuthGateway {
  abstract authorizationUrl(
    state: string,
    verifier: string,
    profile?: MockProfile,
  ): string;
  abstract exchangeCode(
    code: string,
    verifier: string,
  ): Promise<DiscordIdentity>;
  abstract getMember(discordId: string): Promise<VerifiedGuildMember | null>;
  abstract getGuildRoles(): Promise<readonly GuildRole[]>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function optionalText(value: unknown): value is string | null | undefined {
  return value === undefined || value === null || isText(value);
}

function parseIdentity(payload: unknown): DiscordIdentity | null {
  if (
    !isRecord(payload) ||
    !isDiscordGuildId(payload.id) ||
    !isText(payload.username) ||
    !optionalText(payload.global_name) ||
    !optionalText(payload.avatar)
  ) {
    return null;
  }
  return {
    discordId: payload.id,
    username: payload.username,
    displayName: payload.global_name ?? payload.username,
    avatarHash: payload.avatar ?? null,
  };
}

async function callDiscord(
  url: string,
  options: RequestInit,
  error: 'OAUTH_EXCHANGE_FAILED' | 'DISCORD_UNAVAILABLE',
): Promise<{ status: number; body: unknown }> {
  try {
    const response = await fetch(url, {
      ...options,
      redirect: 'error',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT),
      cache: 'no-store',
    });
    const body: unknown = await response.json();
    return { status: response.status, body };
  } catch {
    throw new AuthError(error);
  }
}

@Injectable()
export class RealDiscordAuthGateway implements DiscordAuthGateway {
  constructor(
    @Inject(AUTH_CONFIG)
    private readonly config: Extract<AuthConfig, { mode: 'real' }>,
  ) {}

  authorizationUrl(state: string, verifier: string): string {
    const url = new URL(DISCORD_ORIGIN + '/oauth2/authorize');
    url.search = new URLSearchParams({
      response_type: 'code',
      client_id: this.config.clientId,
      redirect_uri: this.callbackUrl,
      scope: 'identify',
      state,
      code_challenge_method: 'S256',
      code_challenge: pkceChallenge(verifier),
    }).toString();
    return url.toString();
  }

  async exchangeCode(code: string, verifier: string): Promise<DiscordIdentity> {
    const { clientId, clientSecret } = this.config;
    const credentials = Buffer.from(clientId + ':' + clientSecret).toString(
      'base64',
    );
    const token = await callDiscord(
      API + '/oauth2/token',
      {
        method: 'POST',
        headers: {
          Authorization: 'Basic ' + credentials,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          grant_type: 'authorization_code',
          code,
          redirect_uri: this.callbackUrl,
          code_verifier: verifier,
        }),
      },
      'OAUTH_EXCHANGE_FAILED',
    );
    if (
      token.status !== 200 ||
      !isRecord(token.body) ||
      typeof token.body.access_token !== 'string' ||
      !token.body.access_token ||
      /\s/.test(token.body.access_token) ||
      typeof token.body.token_type !== 'string' ||
      token.body.token_type.toLowerCase() !== 'bearer'
    ) {
      throw new AuthError('OAUTH_EXCHANGE_FAILED');
    }
    const user = await callDiscord(
      API + '/users/@me',
      {
        headers: { Authorization: 'Bearer ' + token.body.access_token },
      },
      'OAUTH_EXCHANGE_FAILED',
    );
    const identity = parseIdentity(user.body);
    if (user.status !== 200 || !identity)
      throw new AuthError('OAUTH_EXCHANGE_FAILED');
    return identity;
  }

  async getMember(discordId: string): Promise<VerifiedGuildMember | null> {
    if (!isDiscordGuildId(discordId))
      throw new AuthError('DISCORD_UNAVAILABLE');
    const response = await this.botRequest('/members/' + discordId);
    if (
      response.status === 404 &&
      isRecord(response.body) &&
      response.body.code === 10007
    )
      return null;
    if (response.status !== 200 || !isRecord(response.body))
      throw new AuthError('DISCORD_UNAVAILABLE');
    const identity = parseIdentity(response.body.user);
    const roles: unknown = response.body.roles;
    const nick = response.body.nick;
    if (
      identity?.discordId !== discordId ||
      !Array.isArray(roles) ||
      !roles.every(isDiscordGuildId) ||
      !optionalText(nick)
    )
      throw new AuthError('DISCORD_UNAVAILABLE');
    return {
      ...identity,
      displayName: nick ?? identity.displayName,
      guildId: this.config.guildId,
      roleIds: roles,
    };
  }

  async getGuildRoles(): Promise<readonly GuildRole[]> {
    const { status, body } = await this.botRequest('/roles');
    if (status !== 200 || !Array.isArray(body))
      throw new AuthError('DISCORD_UNAVAILABLE');
    const roles: GuildRole[] = [];
    for (const role of body as unknown[]) {
      if (!isRecord(role) || !isDiscordGuildId(role.id) || !isText(role.name))
        throw new AuthError('DISCORD_UNAVAILABLE');
      roles.push({ id: role.id, name: role.name });
    }
    if (new Set(roles.map(({ id }) => id)).size !== roles.length)
      throw new AuthError('DISCORD_UNAVAILABLE');
    return roles;
  }

  private get callbackUrl(): string {
    return this.config.webOrigin + '/api/auth/discord/callback';
  }

  private botRequest(path: string) {
    return callDiscord(
      API + '/guilds/' + this.config.guildId + path,
      {
        headers: { Authorization: 'Bot ' + this.config.botToken },
      },
      'DISCORD_UNAVAILABLE',
    );
  }
}

const mockIds: Record<
  Exclude<MockProfile, 'denied' | 'invalid-response'>,
  string
> = {
  admin: '700000000000000001',
  member: '700000000000000002',
  outsider: '700000000000000003',
  unavailable: '700000000000000004',
};

@Injectable()
export class MockDiscordAuthGateway implements DiscordAuthGateway {
  constructor(@Inject(AUTH_CONFIG) private readonly config: AuthConfig) {}

  authorizationUrl(
    state: string,
    verifier: string,
    profile: MockProfile = 'member',
  ): string {
    const url = new URL(this.config.webOrigin + '/api/auth/discord/callback');
    url.searchParams.set('state', state);
    if (profile === 'denied') {
      url.searchParams.set('error', 'access_denied');
    } else {
      url.searchParams.set('code', profile + '.' + pkceChallenge(verifier));
    }
    return url.toString();
  }

  async exchangeCode(code: string, verifier: string): Promise<DiscordIdentity> {
    const [profile, challenge, extra] = code.split('.');
    if (
      extra !== undefined ||
      challenge !== pkceChallenge(verifier) ||
      !Object.hasOwn(mockIds, profile)
    )
      throw new AuthError('OAUTH_EXCHANGE_FAILED');
    const discordId = mockIds[profile as keyof typeof mockIds];
    return {
      discordId,
      username: profile,
      displayName: profile,
      avatarHash: null,
    };
  }

  async getMember(discordId: string): Promise<VerifiedGuildMember | null> {
    if (discordId === mockIds.unavailable)
      throw new AuthError('DISCORD_UNAVAILABLE');
    if (discordId !== mockIds.admin && discordId !== mockIds.member)
      return null;
    const admin = discordId === mockIds.admin;
    const username = admin ? 'admin' : 'member';
    return {
      discordId,
      username,
      displayName: username,
      avatarHash: null,
      guildId: this.config.guildId,
      roleIds: [admin ? this.config.adminRoleId : this.memberRoleId],
    };
  }

  async getGuildRoles(): Promise<readonly GuildRole[]> {
    return [
      { id: this.config.guildId, name: '@everyone' },
      { id: this.config.adminRoleId, name: 'Maestro de gremio' },
      { id: this.memberRoleId, name: 'Member' },
    ];
  }

  private get memberRoleId(): string {
    return [
      '700000000000000005',
      '700000000000000006',
      '700000000000000007',
    ].find(
      (id) => id !== this.config.guildId && id !== this.config.adminRoleId,
    )!;
  }
}
