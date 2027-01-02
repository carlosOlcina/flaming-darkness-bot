import {
  Controller,
  Get,
  Inject,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import type { AuthenticatedSession } from '@flaming-darkness/contracts';
import { AUTH_CONFIG, type AuthConfig } from './auth.config.js';
import { AuthError } from './auth-error.js';
import { OAuthService } from './oauth.service.js';
import { AuthSessionService } from './auth-session.service.js';
import { GuildPermissionService } from './guild-permission.service.js';
import { GuildMemberGuard, WebOriginGuard } from './auth.guards.js';
import {
  clearOAuthCookie,
  clearSessionCookies,
  getPresentedTokens,
  readOAuthCookie,
  requestMember,
  setOAuthCookie,
  setSessionCookies,
  type AuthenticatedRequest,
} from './auth-http.js';

@Controller('api/auth')
export class AuthController {
  constructor(
    @Inject(AUTH_CONFIG) private readonly config: AuthConfig,
    @Inject(OAuthService) private readonly oauth: OAuthService,
    @Inject(AuthSessionService) private readonly sessions: AuthSessionService,
    @Inject(GuildPermissionService)
    private readonly permissions: GuildPermissionService,
  ) {}

  @Get('discord/login')
  async login(
    @Query('profile') profile: unknown,
    @Res() response: Response,
  ): Promise<void> {
    const begin = await this.oauth.begin(profile);
    setOAuthCookie(response, begin.nonce, this.config);
    response.redirect(302, begin.url);
  }

  @Get('discord/callback')
  async callback(
    @Req() request: Request,
    @Res() response: Response,
  ): Promise<void> {
    const redirect = new URL('/', this.config.webOrigin);
    try {
      const verifier = await this.oauth.consume(
        request.query.state,
        readOAuthCookie(request),
      );
      clearOAuthCookie(response, this.config);
      const tokens = await this.oauth.complete(
        request.query,
        verifier,
        getPresentedTokens(request),
      );
      setSessionCookies(response, tokens, this.config);
    } catch (error) {
      redirect.searchParams.set(
        'authError',
        error instanceof AuthError ? error.code : 'AUTH_UNAVAILABLE',
      );
    }
    response.redirect(302, redirect.toString());
  }

  @Get('me')
  @UseGuards(GuildMemberGuard)
  async me(
    @Req() request: AuthenticatedRequest,
  ): Promise<AuthenticatedSession> {
    const member = requestMember(request);
    return {
      ...member,
      permissions: await this.permissions.effectivePermissions(member),
    };
  }

  @Post('refresh')
  @UseGuards(WebOriginGuard)
  async refresh(
    @Req() request: Request,
    @Res() response: Response,
  ): Promise<void> {
    const tokens = await this.sessions.refresh(
      getPresentedTokens(request).refresh,
    );
    setSessionCookies(response, tokens, this.config);
    response.status(204).end();
  }

  @Post('logout')
  @UseGuards(WebOriginGuard)
  async logout(
    @Req() request: Request,
    @Res() response: Response,
  ): Promise<void> {
    await this.sessions.logout(getPresentedTokens(request));
    clearSessionCookies(response, this.config);
    response.status(204).end();
  }
}
