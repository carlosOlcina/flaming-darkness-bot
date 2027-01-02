import {
  ACCESS_TTL,
  SESSION_TTL,
  hashToken,
  isToken,
  issueTokens,
  newToken,
  pkceChallenge,
} from './auth-token.js';

it('R9/R10/R11 issues independent opaque tokens, hashes and exact session limits', () => {
  const now = new Date('2026-12-31T12:00:00Z');
  const tokens = issueTokens(now);
  expect(isToken(tokens.access)).toBe(true);
  expect(isToken(tokens.refresh)).toBe(true);
  expect(tokens.access).not.toBe(tokens.refresh);
  expect(hashToken(tokens.refresh)).toMatch(/^[a-f0-9]{64}$/);
  expect(hashToken(tokens.refresh)).not.toBe(tokens.refresh);
  expect(tokens.accessExpiresAt.getTime() - now.getTime()).toBe(ACCESS_TTL);
  expect(tokens.expiresAt.getTime() - now.getTime()).toBe(SESSION_TTL);
  const later = new Date(tokens.expiresAt.getTime() - 300);
  expect(issueTokens(later, tokens.expiresAt).accessExpiresAt).toEqual(
    tokens.expiresAt,
  );
  expect(isToken('x'.repeat(43))).toBe(false);
  expect(isToken(undefined)).toBe(false);
  expect(newToken()).not.toBe(newToken());
  expect(pkceChallenge('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk')).toBe(
    'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM',
  );
});
