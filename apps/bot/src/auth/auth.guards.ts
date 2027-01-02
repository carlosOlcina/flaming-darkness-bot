import {
  Inject,
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { COMPOSITION_CREATE_PERMISSION } from '@flaming-darkness/contracts';
import { AUTH_CONFIG, type AuthConfig } from './auth.config.js';
import { AuthError } from './auth-error.js';
import { AuthSessionService } from './auth-session.service.js';
import { GuildPermissionService } from './guild-permission.service.js';
import {
  getPresentedTokens,
  requestMember,
  type AuthenticatedRequest,
} from './auth-http.js';

@Injectable()
export class GuildMemberGuard implements CanActivate {
  constructor(
    @Inject(AuthSessionService) private readonly sessions: AuthSessionService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    request.member = await this.sessions.validate(
      getPresentedTokens(request).access,
    );
    return true;
  }
}

@Injectable()
export class GuildAdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!requestMember(request).isAdmin)
      throw new AuthError('ADMIN_ROLE_REQUIRED');
    return true;
  }
}

@Injectable()
export class CompositionCreateGuard implements CanActivate {
  constructor(
    @Inject(GuildPermissionService)
    private readonly permissions: GuildPermissionService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const permissions = await this.permissions.effectivePermissions(
      requestMember(request),
    );
    if (!permissions.includes(COMPOSITION_CREATE_PERMISSION))
      throw new AuthError('COMPOSITION_CREATE_PERMISSION_REQUIRED');
    return true;
  }
}

@Injectable()
export class WebOriginGuard implements CanActivate {
  constructor(@Inject(AUTH_CONFIG) private readonly config: AuthConfig) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const originValues = request.rawHeaders.filter(
      (header, index) => index % 2 === 0 && header.toLowerCase() === 'origin',
    );
    if (
      originValues.length !== 1 ||
      request.headers.origin !== this.config.webOrigin
    )
      throw new AuthError('INVALID_ORIGIN');
    return true;
  }
}
