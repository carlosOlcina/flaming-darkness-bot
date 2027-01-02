import { readFileSync } from 'node:fs';
import { Inject, Injectable } from '@nestjs/common';
import {
  permissionPolicySchema,
  updatePermissionSettingsSchema,
  COMPOSITION_CREATE_PERMISSION,
  type AuthenticatedMember,
  type GuildRole,
  type PermissionDefinition,
  type PermissionPolicy,
  type PermissionSettings,
  type UserGrant,
} from '@flaming-darkness/contracts';
import { AUTH_CONFIG, type AuthConfig } from './auth.config.js';
import { AuthError, persistence } from './auth-error.js';
import { AuthRepository, type PermissionRecord } from './auth.repository.js';
import { DiscordAuthGateway } from './discord-auth.gateway.js';

const availablePermissions: readonly PermissionDefinition[] = [
  {
    id: COMPOSITION_CREATE_PERMISSION,
    label: 'Crear composiciones',
    scope: 'user',
  },
];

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
    if (parsed.roleGrants.length !== 0 || parsed.userGrants?.length)
      throw new Error('Invalid default guild permission policy');
    this.defaultPolicy = parsed;
  }

  async get(): Promise<PermissionSettings> {
    const roles = await this.discord.getGuildRoles();
    const record = await this.getPolicy();
    return this.settings(roles, record);
  }

  async update(body: unknown, editor: string): Promise<PermissionSettings> {
    const parsed = updatePermissionSettingsSchema.safeParse(body);
    if (!parsed.success) throw new AuthError('INVALID_PERMISSION_POLICY');
    const roles = await this.discord.getGuildRoles();
    const roleIds = new Set(roles.map(({ id }) => id));
    const { revision, roleGrants } = parsed.data;
    const current = await this.getPolicy();
    if ((current?.revision ?? 0) !== revision)
      throw new AuthError('PERMISSION_REVISION_CONFLICT');
    const currentPolicy = this.parsePolicy(current);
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
    const userGrants = parsed.data.userGrants ?? currentPolicy.userGrants;
    const currentUsers = new Set(
      currentPolicy.userGrants.map((grant) => grant.discordId),
    );
    for (const grant of userGrants) {
      if (currentUsers.has(grant.discordId)) continue;
      const member = await this.discord.getMember(grant.discordId);
      if (
        !member ||
        member.guildId !== this.config.guildId ||
        member.discordId !== grant.discordId
      )
        throw new AuthError('INVALID_PERMISSION_POLICY');
    }
    const policy: PermissionPolicy = {
      schemaVersion: 1,
      roleGrants,
      userGrants,
    };
    const record = await this.repository.savePolicy(
      this.config.guildId,
      revision,
      policy,
      editor,
      new Date(),
    );
    return this.settings(roles, record);
  }

  async effectivePermissions(
    member: AuthenticatedMember,
  ): Promise<readonly string[]> {
    if (member.guildId !== this.config.guildId) return [];
    if (member.isAdmin) return [COMPOSITION_CREATE_PERMISSION];
    const policy = this.parsePolicy(await this.getPolicy());
    return (
      policy.userGrants.find((grant) => grant.discordId === member.discordId)
        ?.permissions ?? []
    );
  }

  private getPolicy(): Promise<PermissionRecord | null> {
    return persistence(() => this.repository.getPolicy(this.config.guildId));
  }

  private parsePolicy(
    record: PermissionRecord | null,
  ): PermissionPolicy & { userGrants: readonly UserGrant[] } {
    const parsed = permissionPolicySchema.safeParse(
      record ? record.policy : this.defaultPolicy,
    );
    if (!parsed.success) throw new AuthError('AUTH_UNAVAILABLE');
    return { ...parsed.data, userGrants: parsed.data.userGrants ?? [] };
  }

  private settings(
    roles: readonly GuildRole[],
    record: PermissionRecord | null,
  ): PermissionSettings {
    const parsed = this.parsePolicy(record);
    const currentIds = new Set(roles.map(({ id }) => id));
    const outdatedRoleIds: string[] = [];
    const policy: PermissionSettings['policy'] = {
      schemaVersion: 1,
      userGrants: parsed.userGrants,
      roleGrants: parsed.roleGrants.flatMap((grant) => {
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
