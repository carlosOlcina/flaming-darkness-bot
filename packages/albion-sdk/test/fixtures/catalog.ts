import { createHash } from "node:crypto";

export const revisionA = "a".repeat(40);
export const revisionB = "b".repeat(40);

export function fixtureDocuments() {
  return {
    "formatted/items.json": [
      {
        UniqueName: "T4_TEST_SWORD",
        LocalizedNames: {
          "EN-US": "Sword",
          "ES-ES": "Espada",
          "FR-FR": "Épée",
          "en-us": "Unexpected",
        },
      },
      { UniqueName: "T4_TEST_SWORD@1", LocalizedNames: { "EN-US": "Sword +" } },
      {
        UniqueName: "UNCLASSIFIED",
        LocalizedNames: { "EN-US": "Material", "ES-ES": "Material" },
      },
    ],
    "items.json": {
      items: {
        shopcategories: {
          shopcategory: [
            {
              "@id": "weapons",
              "@value": "100",
              shopsubcategory: { "@id": "sword", "@value": "10" },
            },
            {
              "@id": "other",
              "@value": "200",
              shopsubcategory: { "@id": "sword", "@value": "10" },
            },
          ],
        },
        weapon: {
          "@uniquename": "T4_TEST_SWORD",
          "@tier": "4",
          "@slottype": "mainhand",
          "@shopcategory": "weapons",
          "@shopsubcategory1": "sword",
          "@consumespell": "CONSUME",
          craftingspelllist: {
            craftspell: [
              { "@uniquename": "ACTIVE", "@slots": "1,2" },
              { "@uniquename": "ACTIVE", "@slots": "3" },
              { "@uniquename": "PASSIVE" },
              { "@uniquename": "MISSING" },
            ],
          },
          enchantments: { enchantment: { "@enchantmentlevel": "1" } },
        },
        simpleitem: {
          "@uniquename": "UNCLASSIFIED",
          "@consumespell": "NPC_CONSUME",
          craftingspelllist: { craftspell: { "@uniquename": "NPC" } },
        },
      },
    },
    "spells.json": {
      spells: {
        activespell: [
          { "@uniquename": "ACTIVE" },
          { "@uniquename": "CONSUME" },
          { "@uniquename": "NPC" },
          { "@uniquename": "NPC_CONSUME" },
          { "@uniquename": "UNUSED" },
        ],
        passivespell: [{ "@uniquename": "PASSIVE" }],
        togglespell: { "@uniquename": "TOGGLE" },
      },
    },
    "localization.json": {
      tmx: {
        body: {
          tu: [
            {
              "@tuid": "@MARKETPLACEGUI_ROLLOUT_SHOPCATEGORY_WEAPONS",
              tuv: [
                { "@xml:lang": "EN-US", seg: "Weapons" },
                { "@xml:lang": "FR-FR", seg: "Armes" },
              ],
            },
            {
              "@tuid": "@MARKETPLACEGUI_ROLLOUT_SHOPSUBCATEGORY_SWORD",
              tuv: { "@xml:lang": "ES-ES", seg: "Espadas" },
            },
            {
              "@tuid": "@SPELLS_ACTIVE",
              tuv: [
                { "@xml:lang": "EN-US", seg: "Active" },
                { "@xml:lang": "ES-ES", seg: "Activa" },
                { "@xml:lang": "DE-DE", seg: "Aktiv" },
              ],
            },
            {
              "@tuid": "@SPELLS_PASSIVE",
              tuv: { "@xml:lang": "EN-US", seg: "Passive" },
            },
            {
              "@tuid": "@SPELLS_NPC",
              tuv: { "@xml:lang": "EN-US", seg: "NPC spell" },
            },
            {
              "@tuid": "@SPELLS_NPC_CONSUME",
              tuv: { "@xml:lang": "EN-US", seg: "NPC consume" },
            },
            {
              "@tuid": "@SPELLS_UNUSED",
              tuv: { "@xml:lang": "EN-US", seg: "Unused spell" },
            },
          ],
        },
      },
    },
  };
}

export function fixtureSnapshot(
  revision = revisionA,
  docs = fixtureDocuments(),
) {
  return {
    source: "https://github.com/ao-data/ao-bin-dumps",
    revision,
    files: (Object.keys(docs) as (keyof typeof docs)[]).map((path) => {
      const bytes = new TextEncoder().encode(JSON.stringify(docs[path]));
      return {
        path,
        bytes,
        sha256: createHash("sha256").update(bytes).digest("hex"),
      };
    }),
  };
}
