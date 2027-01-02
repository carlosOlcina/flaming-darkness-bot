import { Inject, Injectable } from '@nestjs/common';
import { Prisma, type PrismaClient } from '@flaming-darkness/database';
import type { PermissionPolicy } from '@flaming-darkness/contracts';
import { PrismaService } from '../prisma/prisma.service.js';
import { hashToken, issueTokens, type SessionTokens } from './auth-token.js';
import { AuthError, persistence } from './auth-error.js';

type Transaction = Prisma.TransactionClient;

export type SessionRecord = {
  id: string;
  discordId: string;
  accessExpiresAt: Date;
  expiresAt: Date;
  revokedAt: Date | null;
};
export type RefreshRecord = { session: SessionRecord; consumedAt: Date | null };
export type OAuthRecord = {
  stateHash: string;
  browserNonceHash: string;
  codeVerifier: string;
  expiresAt: Date;
};

export type TokenHashes = { access?: string; refresh?: string };
export type PermissionRecord = {
  revision: number;
  policy: unknown;
  updatedAt: Date;
};

export abstract class AuthRepository {
  abstract beginOAuth(transaction: OAuthRecord, now: Date): Promise<void>;
  abstract consumeOAuth(
    stateHash: string,
    browserNonceHash: string,
    now: Date,
  ): Promise<OAuthRecord | null>;
  abstract createSession(
    discordId: string,
    tokens: SessionTokens,
    now: Date,
    previous: TokenHashes,
  ): Promise<void>;
  abstract findAccess(accessHash: string): Promise<SessionRecord | null>;
  abstract findRefresh(refreshHash: string): Promise<RefreshRecord | null>;
  abstract rotate(
    refreshHash: string,
    now: Date,
  ): Promise<SessionTokens | null>;
  abstract revoke(id: string, now: Date): Promise<void>;
  abstract logout(hashes: TokenHashes, now: Date): Promise<void>;
  abstract getPolicy(guildId: string): Promise<PermissionRecord | null>;
  abstract savePolicy(
    guildId: string,
    revision: number,
    policy: PermissionPolicy,
    editor: string,
    now: Date,
  ): Promise<PermissionRecord>;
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
export class PrismaAuthRepository implements AuthRepository {
  constructor(@Inject(PrismaService) private readonly db: PrismaClient) {}

  async beginOAuth(transaction: OAuthRecord, now: Date): Promise<void> {
    await persistence(async () => {
      await this.db.$transaction(async (tx) => {
        const expired = await tx.oAuthTransaction.findMany({
          where: { expiresAt: { lte: now } },
          select: { stateHash: true },
          take: 100,
        });
        await tx.oAuthTransaction.deleteMany({
          where: {
            stateHash: { in: expired.map(({ stateHash }) => stateHash) },
          },
        });
        await tx.oAuthTransaction.create({ data: transaction });
      });
    });
  }

  async consumeOAuth(
    stateHash: string,
    browserNonceHash: string,
    now: Date,
  ): Promise<OAuthRecord | null> {
    return persistence(async () => {
      const rows = await this.db.$queryRaw<OAuthRecord[]>`
        DELETE FROM "OAuthTransaction"
        WHERE "stateHash" = ${stateHash} AND "browserNonceHash" = ${browserNonceHash} AND "expiresAt" > ${now}
        RETURNING *
      `;
      return rows[0] ?? null;
    });
  }

  async createSession(
    discordId: string,
    tokens: SessionTokens,
    now: Date,
    previous: TokenHashes,
  ): Promise<void> {
    await persistence(async () => {
      await this.db.$transaction(async (tx) => {
        const expired = await tx.authSession.findMany({
          where: { expiresAt: { lte: now } },
          select: { id: true },
          take: 100,
        });
        await tx.authSession.deleteMany({
          where: { id: { in: expired.map(({ id }) => id) } },
        });
        await tx.discordUser.upsert({
          where: { discordId },
          create: { discordId },
          update: {},
        });
        await this.revokeByHashes(tx, previous, now);
        await tx.authSession.create({
          data: {
            discordId,
            createdAt: now,
            expiresAt: tokens.expiresAt,
            accessExpiresAt: tokens.accessExpiresAt,
            accessHash: hashToken(tokens.access),
            refreshTokens: {
              create: { tokenHash: hashToken(tokens.refresh), issuedAt: now },
            },
          },
        });
      });
    });
  }

  async findAccess(accessHash: string): Promise<SessionRecord | null> {
    return persistence(() =>
      this.db.authSession.findUnique({ where: { accessHash } }),
    );
  }

  async findRefresh(refreshHash: string): Promise<RefreshRecord | null> {
    return persistence(() =>
      this.db.authRefreshToken.findUnique({
        where: { tokenHash: refreshHash },
        include: { session: true },
      }),
    );
  }

  async rotate(refreshHash: string, now: Date): Promise<SessionTokens | null> {
    return persistence(() =>
      this.db.$transaction(async (tx) => {
        const first = await tx.authRefreshToken.findUnique({
          where: { tokenHash: refreshHash },
        });
        if (!first) return null;
        await this.lockSession(tx, first.sessionId);
        const current = await tx.authRefreshToken.findUnique({
          where: { tokenHash: refreshHash },
          include: { session: true },
        });
        if (!current || !isActive(current.session, now)) return null;
        if (current.consumedAt !== null) {
          await this.revokeLocked(tx, current.session.id, now);
          return null;
        }
        const tokens = issueTokens(now, current.session.expiresAt);
        await tx.authRefreshToken.update({
          where: { tokenHash: refreshHash },
          data: { consumedAt: now },
        });
        await tx.authRefreshToken.create({
          data: {
            tokenHash: hashToken(tokens.refresh),
            sessionId: current.session.id,
            issuedAt: now,
          },
        });
        await tx.authSession.update({
          where: { id: current.session.id },
          data: {
            accessHash: hashToken(tokens.access),
            accessExpiresAt: tokens.accessExpiresAt,
          },
        });
        return tokens;
      }),
    );
  }

  async revoke(id: string, now: Date): Promise<void> {
    await persistence(() =>
      this.db.$transaction(async (tx) => {
        await this.lockSession(tx, id);
        await this.revokeLocked(tx, id, now);
      }),
    );
  }

  async logout(hashes: TokenHashes, now: Date): Promise<void> {
    await persistence(() =>
      this.db.$transaction((tx) => this.revokeByHashes(tx, hashes, now)),
    );
  }

  async getPolicy(guildId: string): Promise<PermissionRecord | null> {
    return persistence(() =>
      this.db.guildPermissionConfiguration.findUnique({ where: { guildId } }),
    );
  }

  async savePolicy(
    guildId: string,
    revision: number,
    policy: PermissionPolicy,
    editor: string,
    now: Date,
  ): Promise<PermissionRecord> {
    const data = {
      policy: {
        schemaVersion: policy.schemaVersion,
        roleGrants: policy.roleGrants.map((grant) => ({
          roleId: grant.roleId,
          permissions: [...grant.permissions],
        })),
        userGrants: (policy.userGrants ?? []).map((grant) => ({
          discordId: grant.discordId,
          permissions: [...grant.permissions],
        })),
      },
      updatedByDiscordId: editor,
      updatedAt: now,
    };
    return persistence(async () => {
      if (revision === 0) {
        try {
          return await this.db.guildPermissionConfiguration.create({
            data: { guildId, revision: 1, ...data },
          });
        } catch (error) {
          if (
            error instanceof Prisma.PrismaClientKnownRequestError &&
            error.code === 'P2002'
          ) {
            throw new AuthError('PERMISSION_REVISION_CONFLICT');
          }
          throw error;
        }
      }
      const updated =
        await this.db.guildPermissionConfiguration.updateManyAndReturn({
          where: { guildId, revision },
          data: { ...data, revision: { increment: 1 } },
        });
      if (!updated[0]) throw new AuthError('PERMISSION_REVISION_CONFLICT');
      return updated[0];
    });
  }

  private async lockSession(tx: Transaction, id: string): Promise<void> {
    await tx.$queryRaw`SELECT id FROM "AuthSession" WHERE id = ${id}::uuid FOR UPDATE`;
  }

  private async revokeLocked(
    tx: Transaction,
    id: string,
    now: Date,
  ): Promise<void> {
    await tx.authSession.updateMany({
      where: { id, revokedAt: null },
      data: { revokedAt: now },
    });
  }

  private async revokeByHashes(
    tx: Transaction,
    hashes: TokenHashes,
    now: Date,
  ): Promise<void> {
    const access = hashes.access
      ? await tx.authSession.findUnique({
          where: { accessHash: hashes.access },
          select: { id: true },
        })
      : null;
    const refresh = hashes.refresh
      ? await tx.authRefreshToken.findUnique({
          where: { tokenHash: hashes.refresh },
          select: { sessionId: true },
        })
      : null;
    const ids = [
      ...new Set(
        [access?.id, refresh?.sessionId].filter(
          (id): id is string => id !== undefined,
        ),
      ),
    ].sort();
    for (const id of ids) {
      await this.lockSession(tx, id);
      await this.revokeLocked(tx, id, now);
    }
  }
}
