import type { Request, Response, NextFunction, CookieOptions } from 'express';
import type { AuthenticatedMember } from '@flaming-darkness/contracts';
import type { AuthConfig } from './auth.config.js';
import type { SessionTokens } from './auth-token.js';
import type { PresentedTokens } from './auth-session.service.js';
import { AuthError } from './auth-error.js';
import { OAUTH_TTL } from './auth-token.js';

const OAUTH_COOKIE = 'fd_oauth';
const ACCESS_COOKIE = 'fd_access';
const REFRESH_COOKIE = 'fd_refresh';
export type AuthenticatedRequest = Request & { member?: AuthenticatedMember };

function cookieOptions(path: string, config: AuthConfig): CookieOptions {
  return {
    path,
    httpOnly: true,
    sameSite: 'lax',
    secure: config.secureCookies,
  };
}

function readCookie(request: Request, name: string): string | undefined {
  const found: string[] = [];
  for (const part of (request.headers.cookie ?? '').split(';')) {
    const prefix = name + '=';
    const trimmed = part.trim();
    if (trimmed.startsWith(prefix)) found.push(trimmed.slice(prefix.length));
  }
  return found.length === 1 ? found[0] : undefined;
}

export function readOAuthCookie(request: Request): string | undefined {
  return readCookie(request, OAUTH_COOKIE);
}

export function getPresentedTokens(request: Request): PresentedTokens {
  return {
    access: readCookie(request, ACCESS_COOKIE),
    refresh: readCookie(request, REFRESH_COOKIE),
  };
}

export function setOAuthCookie(
  response: Response,
  nonce: string,
  config: AuthConfig,
): void {
  response.cookie(OAUTH_COOKIE, nonce, {
    ...cookieOptions('/api/auth/discord', config),
    maxAge: OAUTH_TTL,
  });
}

export function clearOAuthCookie(response: Response, config: AuthConfig): void {
  response.clearCookie(
    OAUTH_COOKIE,
    cookieOptions('/api/auth/discord', config),
  );
}

export function setSessionCookies(
  response: Response,
  tokens: SessionTokens,
  config: AuthConfig,
): void {
  const now = Date.now();
  response.cookie(ACCESS_COOKIE, tokens.access, {
    ...cookieOptions('/api', config),
    maxAge: Math.max(0, tokens.accessExpiresAt.getTime() - now),
  });
  response.cookie(REFRESH_COOKIE, tokens.refresh, {
    ...cookieOptions('/api/auth', config),
    maxAge: Math.max(0, tokens.expiresAt.getTime() - now),
  });
}

export function clearSessionCookies(
  response: Response,
  config: AuthConfig,
): void {
  response.clearCookie(ACCESS_COOKIE, cookieOptions('/api', config));
  response.clearCookie(REFRESH_COOKIE, cookieOptions('/api/auth', config));
}

export function authHeaders(
  _request: Request,
  response: Response,
  next: NextFunction,
): void {
  response.set({
    'Cache-Control': 'no-store, private',
    'CDN-Cache-Control': 'no-store',
    'Vercel-CDN-Cache-Control': 'no-store',
    'Referrer-Policy': 'no-referrer',
  });
  next();
}

export function requestMember(
  request: AuthenticatedRequest,
): AuthenticatedMember {
  if (!request.member) throw new AuthError('UNAUTHENTICATED');
  return request.member;
}
