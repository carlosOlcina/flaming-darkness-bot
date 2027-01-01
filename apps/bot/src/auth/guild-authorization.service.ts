import { Inject, Injectable } from '@nestjs/common';
import { AUTH_CONFIG, type AuthConfig } from './auth.config.js';
import { AuthError } from './auth-error.js';

@Injectable()
export class GuildAuthorizationService {
  constructor(@Inject(AUTH_CONFIG) private readonly config: AuthConfig) {}

  evaluate(guildId: string, roleIds: readonly string[]): boolean {
    if (guildId !== this.config.guildId)
      throw new AuthError('GUILD_MEMBERSHIP_REQUIRED');
    return roleIds.includes(this.config.adminRoleId);
  }
}
