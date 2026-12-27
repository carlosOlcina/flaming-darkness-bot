import { z } from "zod";

export const nonEmptyString = z
  .string()
  .refine((value) => value.trim().length > 0);
const stringValue = z.string();
function list<T extends z.ZodType>(schema: T) {
  return z
    .union([z.array(schema), schema])
    .transform((value) =>
      Array.isArray(value) ? value : [value],
    ) as z.ZodType<z.output<T>[]>;
}

function integer(min: number, max: number) {
  return z
    .union([z.number(), z.string().regex(/^\d+$/)])
    .transform(Number)
    .pipe(z.number().int().min(min).max(max));
}

const spellLink = z.object({
  "@uniquename": nonEmptyString,
  "@slots": z
    .union([z.number(), z.string()])
    .transform(String)
    .pipe(z.string().regex(/^[1-3](?:[, ]+[1-3])*$/))
    .optional(),
});
const craftingSpellList = z.object({
  craftspell: list(spellLink).optional(),
});

const attributes = {
  "@tier": integer(1, 8).optional(),
  "@slottype": nonEmptyString.optional(),
  "@shopcategory": nonEmptyString.optional(),
  "@shopsubcategory1": nonEmptyString.optional(),
  "@shopsubcategory2": nonEmptyString.optional(),
  "@shopsubcategory3": nonEmptyString.optional(),
  "@consumespell": nonEmptyString.optional(),
  "@enchantmentlevel": integer(0, 4).optional(),
  craftingspelllist: craftingSpellList.optional(),
};

const enchantment = z.object({
  ...attributes,
  "@enchantmentlevel": integer(0, 4),
});

export const itemDefinition = z.object({
  ...attributes,
  "@uniquename": nonEmptyString,
  enchantments: z.object({ enchantment: list(enchantment) }).optional(),
});
export type ItemDefinition = z.output<typeof itemDefinition>;

type CategoryNode = {
  "@id": string;
  "@value"?: string;
  shopsubcategory?: CategoryNode[];
  shopsubcategory2?: CategoryNode[];
  shopsubcategory3?: CategoryNode[];
};

const categoryNode: z.ZodType<CategoryNode> = z.lazy(() =>
  z.object({
    "@id": nonEmptyString.refine((value) => !value.includes("/")),
    "@value": stringValue.optional(),
    shopsubcategory: list(categoryNode).optional(),
    shopsubcategory2: list(categoryNode).optional(),
    shopsubcategory3: list(categoryNode).optional(),
  }),
);

export const formattedSchema = z
  .array(
    z.object({
      UniqueName: nonEmptyString,
      LocalizedNames: z.record(nonEmptyString, z.string()).nullish(),
    }),
  )
  .min(1);

export const itemsSchema = z.object({
  items: z
    .object({
      shopcategories: z.object({ shopcategory: list(categoryNode) }),
    })
    .catchall(z.unknown()),
});

export const itemFamilySchema = list(itemDefinition);
export const spellSchema = z.object({
  spells: z.object({
    activespell: list(
      z.object({ "@uniquename": nonEmptyString }).passthrough(),
    ).optional(),
    passivespell: list(
      z.object({ "@uniquename": nonEmptyString }).passthrough(),
    ).optional(),
    togglespell: list(
      z.object({ "@uniquename": nonEmptyString }).passthrough(),
    ).optional(),
  }),
});

export const localizationSchema = z.object({
  tmx: z.object({
    body: z.object({
      tu: list(
        z.object({
          "@tuid": nonEmptyString,
          tuv: list(
            z.object({
              "@xml:lang": nonEmptyString,
              seg: z.unknown(),
            }),
          ).optional(),
        }),
      ),
    }),
  }),
});

export type Category = CategoryNode;
