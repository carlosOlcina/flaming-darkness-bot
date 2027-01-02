import { z } from "zod";

export const MAX_COMPOSITION_NAME_LENGTH = 100;
export const MAX_COMPOSITION_POSITION = 2147483647;

const nameSchema = z.string().trim().min(1).max(MAX_COMPOSITION_NAME_LENGTH);
const roleSchema = z.strictObject({
  name: nameSchema,
  capacity: z.number().int().min(1).max(MAX_COMPOSITION_POSITION),
});
const partySchema = z.strictObject({
  name: nameSchema.optional(),
  roles: z.array(roleSchema).min(1).max(MAX_COMPOSITION_POSITION),
});

export const createCompositionSchema = z.strictObject({
  name: nameSchema,
  parties: z.array(partySchema).min(1).max(MAX_COMPOSITION_POSITION),
});
export const renameCompositionSchema = z.strictObject({ name: nameSchema });
export const compositionIdSchema = z
  .string()
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);

export type CreateComposition = z.infer<typeof createCompositionSchema>;
export type RenameComposition = z.infer<typeof renameCompositionSchema>;

export type CompositionSlotDetails = {
  id: string;
  position: number;
};

export type CompositionRoleDetails = {
  id: string;
  name: string;
  position: number;
  capacity: number;
  slots: CompositionSlotDetails[];
};

export type CompositionPartyDetails = {
  id: string;
  name: string;
  position: number;
  roles: CompositionRoleDetails[];
};

export type CompositionDetails = {
  id: string;
  name: string;
  createdAt: string;
  parties: CompositionPartyDetails[];
};
