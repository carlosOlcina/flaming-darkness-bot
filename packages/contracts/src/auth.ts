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
export const COMPOSITION_CREATE_PERMISSION = "composition.create";
export type AuthenticatedSession = AuthenticatedMember & {
  permissions: readonly string[];
};
export type PermissionDefinition = { id: string; label: string; scope: "user" };

export const roleGrantSchema = z.strictObject({
  roleId: discordSnowflake,
  permissions: z.array(z.string().min(1)),
});
export type RoleGrant = { roleId: string; permissions: readonly string[] };

export const userGrantSchema = z.strictObject({
  discordId: discordSnowflake,
  permissions: z.array(z.literal(COMPOSITION_CREATE_PERMISSION)).length(1),
});
export type UserGrant = {
  discordId: string;
  permissions: readonly (typeof COMPOSITION_CREATE_PERMISSION)[];
};
const userGrantsSchema = z
  .array(userGrantSchema)
  .refine(
    (grants) =>
      new Set(grants.map((grant) => grant.discordId)).size === grants.length,
  );

export const permissionPolicySchema = z.strictObject({
  schemaVersion: z.literal(1),
  roleGrants: z.array(roleGrantSchema),
  userGrants: userGrantsSchema.optional(),
});
export type PermissionPolicy = {
  schemaVersion: 1;
  roleGrants: readonly RoleGrant[];
  userGrants?: readonly UserGrant[];
};

export type PermissionSettings = {
  revision: number;
  adminRoleId: string;
  roles: readonly GuildRole[];
  availablePermissions: readonly PermissionDefinition[];
  policy: PermissionPolicy & { userGrants: readonly UserGrant[] };
  updatedAt: string | null;
  outdatedRoleIds: readonly string[];
};

export const updatePermissionSettingsSchema = z.strictObject({
  revision: z.number().int().min(0).max(2147483646),
  roleGrants: z.array(roleGrantSchema),
  userGrants: userGrantsSchema.optional(),
});
export type UpdatePermissionSettings = z.infer<
  typeof updatePermissionSettingsSchema
>;
