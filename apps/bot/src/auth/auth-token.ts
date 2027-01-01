import { createHash, randomBytes } from 'node:crypto';

export const OAUTH_TTL = 10 * 60 * 1000;
export const ACCESS_TTL = 2 * 60 * 60 * 1000;
export const SESSION_TTL = 30 * 24 * 60 * 60 * 1000;

export type SessionTokens = {
  access: string;
  refresh: string;
  accessExpiresAt: Date;
  expiresAt: Date;
};

export function newToken(): string {
  return randomBytes(32).toString('base64url');
}

export function isToken(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^[A-Za-z0-9_-]{43}$/.test(value) &&
    Buffer.from(value, 'base64url').toString('base64url') === value
  );
}

export function hashToken(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

export function pkceChallenge(verifier: string): string {
  return createHash('sha256').update(verifier).digest('base64url');
}

export function issueTokens(
  now: Date,
  expiresAt = new Date(now.getTime() + SESSION_TTL),
): SessionTokens {
  return {
    access: newToken(),
    refresh: newToken(),
    accessExpiresAt: new Date(
      Math.min(now.getTime() + ACCESS_TTL, expiresAt.getTime()),
    ),
    expiresAt,
  };
}
