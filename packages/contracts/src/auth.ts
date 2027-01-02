import { z } from "zod";

export const discordSnowflake = z
  .string()
  .refine(
    (value) =>
      /^[1-9][0-9]{0,19}$/.test(value) &&
      BigInt(value) <= 18446744073709551615n,
  );

export type AuthenticatedMember = {
  discordId: string;
  username: string;
  displayName: string;
  avatarHash: string | null;
  guildId: string;
  roleIds: readonly string[];
  isAdmin: boolean;
};

export type GuildRole = { id: string; name: string };
export type PermissionDefinition = { id: string; label: string };

export const roleGrantSchema = z.strictObject({
  roleId: discordSnowflake,
  permissions: z.array(z.string().min(1)),
});
export type RoleGrant = { roleId: string; permissions: readonly string[] };

export const permissionPolicySchema = z.strictObject({
  schemaVersion: z.literal(1),
  roleGrants: z.array(roleGrantSchema),
});
export type PermissionPolicy = {
  schemaVersion: 1;
  roleGrants: readonly RoleGrant[];
};

export type PermissionSettings = {
  revision: number;
  adminRoleId: string;
  roles: readonly GuildRole[];
  availablePermissions: readonly PermissionDefinition[];
  policy: PermissionPolicy;
  updatedAt: string | null;
  outdatedRoleIds: readonly string[];
};

export const updatePermissionSettingsSchema = z.strictObject({
  revision: z.number().int().min(0).max(2147483646),
  roleGrants: z.array(roleGrantSchema),
});
export type UpdatePermissionSettings = z.infer<
  typeof updatePermissionSettingsSchema
>;
