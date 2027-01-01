import { Inject, Injectable } from '@nestjs/common';
import type { AuthenticatedMember } from '@flaming-darkness/contracts';
import { AuthError } from './auth-error.js';
import {
  AuthRepository,
  type SessionRecord,
  type TokenHashes,
} from './auth.repository.js';
import { DiscordAuthGateway } from './discord-auth.gateway.js';
import { GuildAuthorizationService } from './guild-authorization.service.js';
import {
  hashToken,
  isToken,
  issueTokens,
  type SessionTokens,
} from './auth-token.js';

export type PresentedTokens = { access?: string; refresh?: string };

function hashes(tokens: PresentedTokens): TokenHashes {
  return {
    access: isToken(tokens.access) ? hashToken(tokens.access) : undefined,
    refresh: isToken(tokens.refresh) ? hashToken(tokens.refresh) : undefined,
  };
}

function isActive(
  session: SessionRecord | null,
  now: Date,
): session is SessionRecord {
  return (
    session !== null && session.revokedAt === null && session.expiresAt > now
  );
}

@Injectable()
export class AuthSessionService {
  constructor(
    @Inject(AuthRepository) private readonly repository: AuthRepository,
    @Inject(DiscordAuthGateway) private readonly discord: DiscordAuthGateway,
    @Inject(GuildAuthorizationService)
    private readonly authorization: GuildAuthorizationService,
  ) {}

  async create(
    discordId: string,
    previous: PresentedTokens,
  ): Promise<SessionTokens> {
    await this.verifyMember(discordId);
    const now = new Date();
    const tokens = issueTokens(now);
    await this.repository.createSession(
      discordId,
      tokens,
      now,
      hashes(previous),
    );
    return tokens;
  }

  async validate(access: string | undefined): Promise<AuthenticatedMember> {
    if (!isToken(access)) throw new AuthError('UNAUTHENTICATED');
    const session = await this.repository.findAccess(hashToken(access));
    const now = new Date();
    if (!isActive(session, now) || session.accessExpiresAt <= now)
      throw new AuthError('UNAUTHENTICATED');
    return this.verifyMember(session.discordId, session.id);
  }

  async refresh(refresh: string | undefined): Promise<SessionTokens> {
    if (!isToken(refresh)) throw new AuthError('UNAUTHENTICATED');
    const refreshHash = hashToken(refresh);
    const current = await this.repository.findRefresh(refreshHash);
    const now = new Date();
    if (!current || !isActive(current.session, now))
      throw new AuthError('UNAUTHENTICATED');
    if (current.consumedAt !== null) {
      await this.repository.revoke(current.session.id, now);
      throw new AuthError('UNAUTHENTICATED');
    }
    await this.verifyMember(current.session.discordId, current.session.id);
    const tokens = await this.repository.rotate(refreshHash, new Date());
    if (!tokens) throw new AuthError('UNAUTHENTICATED');
    return tokens;
  }

  async logout(tokens: PresentedTokens): Promise<void> {
    await this.repository.logout(hashes(tokens), new Date());
  }

  private async verifyMember(
    discordId: string,
    sessionId?: string,
  ): Promise<AuthenticatedMember> {
    const member = await this.discord.getMember(discordId);
    if (!member) {
      if (sessionId) await this.repository.revoke(sessionId, new Date());
      throw new AuthError('GUILD_MEMBERSHIP_REQUIRED');
    }
    return {
      ...member,
      isAdmin: this.authorization.evaluate(member.guildId, member.roleIds),
    };
  }
}
