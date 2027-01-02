import { readFileSync } from 'node:fs';
import { Inject, Injectable } from '@nestjs/common';
import {
  permissionPolicySchema,
  updatePermissionSettingsSchema,
  type GuildRole,
  type PermissionDefinition,
  type PermissionPolicy,
  type PermissionSettings,
} from '@flaming-darkness/contracts';
import { AUTH_CONFIG, type AuthConfig } from './auth.config.js';
import { AuthError } from './auth-error.js';
import { AuthRepository, type PermissionRecord } from './auth.repository.js';
import { DiscordAuthGateway } from './discord-auth.gateway.js';

const availablePermissions: readonly PermissionDefinition[] = [];

@Injectable()
export class GuildPermissionService {
  private readonly defaultPolicy: PermissionPolicy;

  constructor(
    @Inject(AUTH_CONFIG) private readonly config: AuthConfig,
    @Inject(AuthRepository) private readonly repository: AuthRepository,
    @Inject(DiscordAuthGateway) private readonly discord: DiscordAuthGateway,
  ) {
    const raw: unknown = JSON.parse(
      readFileSync(
        new URL('./default-guild-permissions.json', import.meta.url),
        'utf8',
      ),
    );
    const parsed = permissionPolicySchema.parse(raw);
    if (parsed.roleGrants.length !== 0)
      throw new Error('Invalid default guild permission policy');
    this.defaultPolicy = parsed;
  }

  async get(): Promise<PermissionSettings> {
    const roles = await this.discord.getGuildRoles();
    const record = await this.repository.getPolicy(this.config.guildId);
    return this.settings(roles, record);
  }

  async update(body: unknown, editor: string): Promise<PermissionSettings> {
    const parsed = updatePermissionSettingsSchema.safeParse(body);
    if (!parsed.success) throw new AuthError('INVALID_PERMISSION_POLICY');
    const roles = await this.discord.getGuildRoles();
    const roleIds = new Set(roles.map(({ id }) => id));
    const { revision, roleGrants } = parsed.data;
    const grants = new Set<string>();
    for (const grant of roleGrants) {
      if (
        !roleIds.has(grant.roleId) ||
        this.isFixedRole(grant.roleId) ||
        grants.has(grant.roleId) ||
        grant.permissions.length !== 0
      ) {
        throw new AuthError('INVALID_PERMISSION_POLICY');
      }
      grants.add(grant.roleId);
    }
    const policy: PermissionPolicy = { schemaVersion: 1, roleGrants };
    const record = await this.repository.savePolicy(
      this.config.guildId,
      revision,
      policy,
      editor,
      new Date(),
    );
    return this.settings(roles, record);
  }

  private settings(
    roles: readonly GuildRole[],
    record: PermissionRecord | null,
  ): PermissionSettings {
    const parsed = permissionPolicySchema.safeParse(
      record?.policy ?? this.defaultPolicy,
    );
    if (!parsed.success) throw new AuthError('AUTH_UNAVAILABLE');
    const currentIds = new Set(roles.map(({ id }) => id));
    const outdatedRoleIds: string[] = [];
    const policy: PermissionPolicy = {
      schemaVersion: 1,
      roleGrants: parsed.data.roleGrants.flatMap((grant) => {
        if (!currentIds.has(grant.roleId) || this.isFixedRole(grant.roleId)) {
          outdatedRoleIds.push(grant.roleId);
          return [];
        }
        return [{ roleId: grant.roleId, permissions: [] }];
      }),
    };
    return {
      revision: record?.revision ?? 0,
      adminRoleId: this.config.adminRoleId,
      roles,
      availablePermissions,
      policy,
      updatedAt: record?.updatedAt.toISOString() ?? null,
      outdatedRoleIds,
    };
  }

  private isFixedRole(roleId: string): boolean {
    return roleId === this.config.adminRoleId || roleId === this.config.guildId;
  }
}
