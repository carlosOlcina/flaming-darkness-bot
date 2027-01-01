import { Inject, Injectable } from '@nestjs/common';
import { AUTH_CONFIG, type AuthConfig } from './auth.config.js';
import { AuthError } from './auth-error.js';
import { AuthRepository } from './auth.repository.js';
import {
  DiscordAuthGateway,
  mockProfiles,
  type MockProfile,
} from './discord-auth.gateway.js';
import {
  AuthSessionService,
  type PresentedTokens,
} from './auth-session.service.js';
import {
  OAUTH_TTL,
  hashToken,
  isToken,
  newToken,
  type SessionTokens,
} from './auth-token.js';

@Injectable()
export class OAuthService {
  constructor(
    @Inject(AUTH_CONFIG) private readonly config: AuthConfig,
    @Inject(AuthRepository) private readonly repository: AuthRepository,
    @Inject(DiscordAuthGateway) private readonly discord: DiscordAuthGateway,
    @Inject(AuthSessionService) private readonly sessions: AuthSessionService,
  ) {}

  async begin(profile: unknown): Promise<{ nonce: string; url: string }> {
    const state = newToken();
    const nonce = newToken();
    const verifier = newToken();
    const now = new Date();
    await this.repository.beginOAuth(
      {
        stateHash: hashToken(state),
        browserNonceHash: hashToken(nonce),
        codeVerifier: verifier,
        expiresAt: new Date(now.getTime() + OAUTH_TTL),
      },
      now,
    );
    const selection =
      this.config.mode === 'mock' &&
      mockProfiles.includes(profile as MockProfile)
        ? (profile as MockProfile)
        : undefined;
    return {
      nonce,
      url: this.discord.authorizationUrl(state, verifier, selection),
    };
  }

  async consume(state: unknown, nonce: unknown): Promise<string> {
    if (!isToken(state) || !isToken(nonce))
      throw new AuthError('INVALID_OAUTH_STATE');
    const transaction = await this.repository.consumeOAuth(
      hashToken(state),
      hashToken(nonce),
      new Date(),
    );
    if (!transaction) throw new AuthError('INVALID_OAUTH_STATE');
    return transaction.codeVerifier;
  }

  async complete(
    query: Record<string, unknown>,
    verifier: string,
    previous: PresentedTokens,
  ): Promise<SessionTokens> {
    const { code, error, iss } = query;
    if (this.config.mode === 'real' && iss !== 'https://discord.com')
      throw new AuthError('INVALID_OAUTH_STATE');
    if (typeof error === 'string' && code === undefined && error.length > 0)
      throw new AuthError('DISCORD_DENIED');
    if (typeof code !== 'string' || !code || error !== undefined)
      throw new AuthError('INVALID_OAUTH_STATE');
    const identity = await this.discord.exchangeCode(code, verifier);
    return this.sessions.create(identity.discordId, previous);
  }
}
