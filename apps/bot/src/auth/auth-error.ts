import { HttpException } from '@nestjs/common';

export type AuthErrorCode =
  | 'INVALID_OAUTH_STATE'
  | 'DISCORD_DENIED'
  | 'OAUTH_EXCHANGE_FAILED'
  | 'GUILD_MEMBERSHIP_REQUIRED'
  | 'DISCORD_UNAVAILABLE'
  | 'AUTH_UNAVAILABLE'
  | 'UNAUTHENTICATED'
  | 'ADMIN_ROLE_REQUIRED'
  | 'COMPOSITION_CREATE_PERMISSION_REQUIRED'
  | 'INVALID_ORIGIN'
  | 'INVALID_PERMISSION_POLICY'
  | 'PERMISSION_REVISION_CONFLICT';

const statuses: Record<AuthErrorCode, number> = {
  INVALID_OAUTH_STATE: 400,
  DISCORD_DENIED: 403,
  OAUTH_EXCHANGE_FAILED: 503,
  GUILD_MEMBERSHIP_REQUIRED: 403,
  DISCORD_UNAVAILABLE: 503,
  AUTH_UNAVAILABLE: 503,
  UNAUTHENTICATED: 401,
  ADMIN_ROLE_REQUIRED: 403,
  COMPOSITION_CREATE_PERMISSION_REQUIRED: 403,
  INVALID_ORIGIN: 403,
  INVALID_PERMISSION_POLICY: 400,
  PERMISSION_REVISION_CONFLICT: 409,
};

export class AuthError extends HttpException {
  constructor(readonly code: AuthErrorCode) {
    super({ statusCode: statuses[code], code }, statuses[code]);
  }
}

export async function persistence<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    if (error instanceof AuthError) {
      throw error;
    }
    throw new AuthError('AUTH_UNAVAILABLE');
  }
}
