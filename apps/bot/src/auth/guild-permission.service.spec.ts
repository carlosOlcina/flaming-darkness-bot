import { GuildPermissionService } from './guild-permission.service.js';
import { AuthRepositoryDouble } from '../../test/auth-repository-double.js';
import { MockDiscordAuthGateway } from './discord-auth.gateway.js';
import type { AuthenticatedMember } from '@flaming-darkness/contracts';

const config = {
  mode: 'mock' as const,
  guildId: '123456789012345678',
  adminRoleId: '123456789012345679',
  webOrigin: 'https://web.test',
  secureCookies: true,
};
const member: AuthenticatedMember = {
  discordId: '700000000000000002',
  username: 'member',
  displayName: 'Member',
  avatarHash: null,
  guildId: config.guildId,
  roleIds: [],
  isAdmin: false,
};
const userGrant = {
  discordId: member.discordId,
  permissions: ['composition.create'],
};

describe('individual guild permissions', () => {
  let repository: AuthRepositoryDouble;
  let discord: MockDiscordAuthGateway;
  let service: GuildPermissionService;

  beforeEach(() => {
    repository = new AuthRepositoryDouble();
    discord = new MockDiscordAuthGateway(config);
    service = new GuildPermissionService(config, repository, discord);
  });

  it('R30/R31/R35/R36/R37/R38/R45 normalizes historical policy and preserves or revokes explicit grants', async () => {
    repository.policies.set(config.guildId, {
      revision: 1,
      policy: { schemaVersion: 1, roleGrants: [] },
      updatedAt: new Date(),
    });
    expect((await service.get()).policy.userGrants).toEqual([]);
    expect(await service.effectivePermissions(member)).toEqual([]);
    const result = await service.update(
      { revision: 1, roleGrants: [], userGrants: [userGrant] },
      'admin',
    );
    expect(result.policy.userGrants).toEqual([userGrant]);
    expect(result.availablePermissions).toEqual([
      { id: 'composition.create', label: 'Crear composiciones', scope: 'user' },
    ]);
    expect(await service.effectivePermissions(member)).toEqual([
      'composition.create',
    ]);
    const lookup = vi.spyOn(discord, 'getMember');
    expect(
      (await service.update({ revision: 2, roleGrants: [] }, 'admin')).policy
        .userGrants,
    ).toEqual([userGrant]);
    expect(lookup).not.toHaveBeenCalled();
    expect(
      (
        await service.update(
          { revision: 3, roleGrants: [], userGrants: [] },
          'admin',
        )
      ).policy.userGrants,
    ).toEqual([]);
    expect(await service.effectivePermissions(member)).toEqual([]);
    expect(
      await service.effectivePermissions({ ...member, isAdmin: true }),
    ).toEqual(['composition.create']);
  });

  it('R33/R34/R39 rejects invalid, duplicate, external and role grants and stale writes', async () => {
    const base = { revision: 0, roleGrants: [] };
    for (const userGrants of [
      [userGrant, userGrant],
      [{ ...userGrant, discordId: 'no' }],
      [{ ...userGrant, discordId: '700000000000000003' }],
      [{ ...userGrant, permissions: [] }],
      [{ ...userGrant, permissions: ['unknown'] }],
    ])
      await expect(
        service.update({ ...base, userGrants }, 'admin'),
      ).rejects.toMatchObject({ code: 'INVALID_PERMISSION_POLICY' });
    await expect(
      service.update(
        {
          ...base,
          roleGrants: [
            {
              roleId: '700000000000000005',
              permissions: ['composition.create'],
            },
          ],
        },
        'admin',
      ),
    ).rejects.toMatchObject({ code: 'INVALID_PERMISSION_POLICY' });
    expect(repository.policies.size).toBe(0);
    const outcomes = await Promise.allSettled([
      service.update({ ...base, userGrants: [userGrant] }, 'admin'),
      service.update({ ...base, userGrants: [] }, 'admin'),
    ]);
    expect(
      outcomes.filter((result) => result.status === 'fulfilled'),
    ).toHaveLength(1);
    expect(
      outcomes.find((result) => result.status === 'rejected'),
    ).toMatchObject({ reason: { code: 'PERMISSION_REVISION_CONFLICT' } });
  });

  it('R33/R46 handles Discord and storage failures without granting access', async () => {
    await expect(
      service.update(
        {
          revision: 0,
          roleGrants: [],
          userGrants: [{ ...userGrant, discordId: '700000000000000004' }],
        },
        'admin',
      ),
    ).rejects.toMatchObject({ code: 'DISCORD_UNAVAILABLE' });
    vi.spyOn(repository, 'getPolicy').mockRejectedValueOnce(
      new Error('secret'),
    );
    await expect(service.effectivePermissions(member)).rejects.toMatchObject({
      code: 'AUTH_UNAVAILABLE',
    });
    repository.policies.set(config.guildId, {
      revision: 1,
      policy: {
        schemaVersion: 1,
        roleGrants: [],
        userGrants: [{ ...userGrant, permissions: ['unknown'] }],
      },
      updatedAt: new Date(),
    });
    await expect(service.effectivePermissions(member)).rejects.toMatchObject({
      code: 'AUTH_UNAVAILABLE',
    });
    expect(
      await service.effectivePermissions({ ...member, isAdmin: true }),
    ).toEqual(['composition.create']);
  });
});
