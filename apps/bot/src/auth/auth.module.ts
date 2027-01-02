import {
  Module,
  type DynamicModule,
  type MiddlewareConsumer,
  type NestModule,
} from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { AUTH_CONFIG, type AuthConfig } from './auth.config.js';
import { AuthController } from './auth.controller.js';
import { GuildPermissionController } from './guild-permission.controller.js';
import { AuthRepository, PrismaAuthRepository } from './auth.repository.js';
import {
  DiscordAuthGateway,
  MockDiscordAuthGateway,
  RealDiscordAuthGateway,
} from './discord-auth.gateway.js';
import { AuthSessionService } from './auth-session.service.js';
import { OAuthService } from './oauth.service.js';
import { GuildAuthorizationService } from './guild-authorization.service.js';
import { GuildPermissionService } from './guild-permission.service.js';
import {
  GuildAdminGuard,
  CompositionCreateGuard,
  GuildMemberGuard,
  WebOriginGuard,
} from './auth.guards.js';
import { authHeaders } from './auth-http.js';

@Module({})
export class AuthModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer
      .apply(authHeaders)
      .forRoutes(AuthController, GuildPermissionController);
  }

  static register(config: AuthConfig): DynamicModule {
    return {
      module: AuthModule,
      imports: [PrismaModule],
      controllers: [AuthController, GuildPermissionController],
      providers: [
        { provide: AUTH_CONFIG, useValue: config },
        { provide: AuthRepository, useClass: PrismaAuthRepository },
        {
          provide: DiscordAuthGateway,
          useClass:
            config.mode === 'mock'
              ? MockDiscordAuthGateway
              : RealDiscordAuthGateway,
        },
        AuthSessionService,
        OAuthService,
        GuildAuthorizationService,
        GuildPermissionService,
        GuildMemberGuard,
        GuildAdminGuard,
        CompositionCreateGuard,
        WebOriginGuard,
      ],
      exports: [
        AUTH_CONFIG,
        AuthSessionService,
        GuildPermissionService,
        GuildAuthorizationService,
        GuildMemberGuard,
        GuildAdminGuard,
        CompositionCreateGuard,
        WebOriginGuard,
      ],
    };
  }
}
