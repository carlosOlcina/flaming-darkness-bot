import { randomUUID } from 'node:crypto';
import type { PermissionPolicy } from '@flaming-darkness/contracts';
import { AuthError } from '../src/auth/auth-error.js';
import type {
  AuthRepository,
  OAuthRecord,
  PermissionRecord,
  RefreshRecord,
  SessionRecord,
  TokenHashes,
} from '../src/auth/auth.repository.js';
import {
  hashToken,
  issueTokens,
  type SessionTokens,
} from '../src/auth/auth-token.js';

type Session = SessionRecord & { accessHash: string };
type Generation = { session: Session; consumedAt: Date | null };

export class AuthRepositoryDouble implements AuthRepository {
  readonly oauth = new Map<string, OAuthRecord>();
  readonly sessions = new Map<string, Session>();
  readonly refresh = new Map<string, Generation>();
  readonly policies = new Map<string, PermissionRecord>();

  async beginOAuth(transaction: OAuthRecord, _now: Date): Promise<void> {
    this.oauth.set(transaction.stateHash, transaction);
  }

  async consumeOAuth(
    stateHash: string,
    browserNonceHash: string,
    now: Date,
  ): Promise<OAuthRecord | null> {
    const transaction = this.oauth.get(stateHash);
    if (
      !transaction ||
      transaction.browserNonceHash !== browserNonceHash ||
      transaction.expiresAt <= now
    )
      return null;
    this.oauth.delete(stateHash);
    return transaction;
  }

  async createSession(
    discordId: string,
    tokens: SessionTokens,
    now: Date,
    previous: TokenHashes,
  ): Promise<void> {
    await this.logout(previous, now);
    const session = {
      id: randomUUID(),
      discordId,
      accessHash: hashToken(tokens.access),
      accessExpiresAt: tokens.accessExpiresAt,
      expiresAt: tokens.expiresAt,
      revokedAt: null,
    };
    this.sessions.set(session.id, session);
    this.refresh.set(hashToken(tokens.refresh), { session, consumedAt: null });
  }

  async findAccess(accessHash: string): Promise<SessionRecord | null> {
    return (
      [...this.sessions.values()].find(
        (session) => session.accessHash === accessHash,
      ) ?? null
    );
  }

  async findRefresh(refreshHash: string): Promise<RefreshRecord | null> {
    return this.refresh.get(refreshHash) ?? null;
  }

  async rotate(refreshHash: string, now: Date): Promise<SessionTokens | null> {
    const generation = this.refresh.get(refreshHash);
    if (
      !generation ||
      generation.session.revokedAt ||
      generation.session.expiresAt <= now
    )
      return null;
    if (generation.consumedAt) {
      generation.session.revokedAt = now;
      return null;
    }
    generation.consumedAt = now;
    const tokens = issueTokens(now, generation.session.expiresAt);
    generation.session.accessHash = hashToken(tokens.access);
    generation.session.accessExpiresAt = tokens.accessExpiresAt;
    this.refresh.set(hashToken(tokens.refresh), {
      session: generation.session,
      consumedAt: null,
    });
    return tokens;
  }

  async revoke(id: string, now: Date): Promise<void> {
    const session = this.sessions.get(id);
    if (session) session.revokedAt ??= now;
  }

  async logout(hashes: TokenHashes, now: Date): Promise<void> {
    const fromAccess = hashes.access
      ? await this.findAccess(hashes.access)
      : null;
    const fromRefresh = hashes.refresh
      ? await this.findRefresh(hashes.refresh)
      : null;
    if (fromAccess) await this.revoke(fromAccess.id, now);
    if (fromRefresh) await this.revoke(fromRefresh.session.id, now);
  }

  async getPolicy(guildId: string): Promise<PermissionRecord | null> {
    return this.policies.get(guildId) ?? null;
  }

  async savePolicy(
    guildId: string,
    revision: number,
    policy: PermissionPolicy,
    _editor: string,
    now: Date,
  ): Promise<PermissionRecord> {
    if ((this.policies.get(guildId)?.revision ?? 0) !== revision)
      throw new AuthError('PERMISSION_REVISION_CONFLICT');
    const record = { revision: revision + 1, policy, updatedAt: now };
    this.policies.set(guildId, record);
    return record;
  }
}
