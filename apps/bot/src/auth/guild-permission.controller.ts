import {
  Body,
  Controller,
  Get,
  Inject,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { PermissionSettings } from '@flaming-darkness/contracts';
import {
  GuildAdminGuard,
  GuildMemberGuard,
  WebOriginGuard,
} from './auth.guards.js';
import { requestMember, type AuthenticatedRequest } from './auth-http.js';
import { GuildPermissionService } from './guild-permission.service.js';

@Controller('api/guild/permissions')
export class GuildPermissionController {
  constructor(
    @Inject(GuildPermissionService)
    private readonly permissions: GuildPermissionService,
  ) {}

  @Get()
  @UseGuards(GuildMemberGuard, GuildAdminGuard)
  get(): Promise<PermissionSettings> {
    return this.permissions.get();
  }

  @Put()
  @UseGuards(WebOriginGuard, GuildMemberGuard, GuildAdminGuard)
  update(
    @Body() body: unknown,
    @Req() request: AuthenticatedRequest,
  ): Promise<PermissionSettings> {
    return this.permissions.update(body, requestMember(request).discordId);
  }
}
