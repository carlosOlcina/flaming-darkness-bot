import { describe, expect, it } from "vitest";
import { normalizeCatalog, sha256 } from "../src/game-data/index.js";
import {
  fixtureDocuments,
  fixtureSnapshot,
  revisionA,
} from "./fixtures/catalog.js";

describe("catalog normalization", () => {
  it("R7 preserves variant IDs and explicit tier, enchantment and equipment fields", () => {
    const result = normalizeCatalog(fixtureSnapshot());
    expect(result.items.map((item) => item.uniqueName)).toEqual([
      "T4_TEST_SWORD",
      "T4_TEST_SWORD@1",
    ]);
    expect(result.items[0]).toMatchObject({
      tier: 4,
      enchantmentLevel: 0,
      categoryCode: "weapons/sword",
      slotCode: "mainhand",
    });
    expect(result.items[1]).toMatchObject({ tier: 4, enchantmentLevel: 1 });
    expect(
      result.items.some((item) => item.uniqueName === "UNCLASSIFIED"),
    ).toBe(false);
    const input = fixtureDocuments();
    input["items.json"].items.weapon["@tier"] = "9";
    expect(() => normalizeCatalog(fixtureSnapshot(revisionA, input))).toThrow(
      "items.json",
    );
  });

  it("R8 preserves complete category paths and distinct parent identities", () => {
    const result = normalizeCatalog(fixtureSnapshot());
    expect(
      result.categories.map(({ code, parentCode }) => ({ code, parentCode })),
    ).toEqual([
      { code: "other", parentCode: null },
      { code: "other/sword", parentCode: "other" },
      { code: "weapons", parentCode: null },
      { code: "weapons/sword", parentCode: "weapons" },
    ]);
    expect(result.slots).toEqual(["mainhand"]);
  });

  it("R9 normalizes the exact union of explicitly linked equippable spells", () => {
    const result = normalizeCatalog(fixtureSnapshot());
    expect(result.skills.map((skill) => skill.uniqueName)).toEqual([
      "ACTIVE",
      "CONSUME",
      "PASSIVE",
    ]);
    const docs = fixtureDocuments();
    const extraSlots = [
      "offhand",
      "head",
      "armor",
      "shoes",
      "cape",
      "bag",
      "mount",
      "potion",
      "food",
      "future_slot",
    ];
    const equipment = extraSlots.map((slot) => ({
      "@uniquename": "TEST_" + slot,
      "@slottype": slot,
      craftingspelllist: {
        craftspell: [
          { "@uniquename": "ACTIVE", "@slots": "1" },
          { "@uniquename": "TOGGLE", "@slots": "2" },
        ],
      },
    }));
    docs["formatted/items.json"].push(
      ...equipment.map((item) => ({
        UniqueName: item["@uniquename"],
        LocalizedNames: null,
      })),
    );
    Object.assign(docs["items.json"].items, { equipmentitem: equipment });
    const catalog = normalizeCatalog(fixtureSnapshot(revisionA, docs));
    expect(catalog.slots).toEqual(["mainhand", ...extraSlots].sort());
    expect(catalog.skills.map((skill) => skill.uniqueName)).toEqual([
      "ACTIVE",
      "CONSUME",
      "PASSIVE",
      "TOGGLE",
    ]);
    for (const slot of extraSlots) {
      expect(
        catalog.items.find((item) => item.slotCode === slot)?.skills,
      ).toEqual([
        { skillUniqueName: "ACTIVE", group: "active:1", sortOrder: 0 },
        { skillUniqueName: "TOGGLE", group: "active:2", sortOrder: 1 },
      ]);
    }
    expect(new Set(catalog.skills.map((skill) => skill.uniqueName))).toEqual(
      new Set(
        catalog.items.flatMap((item) =>
          item.skills.map((skill) => skill.skillUniqueName),
        ),
      ),
    );
    expect(
      catalog.items.find((item) => item.uniqueName === "UNCLASSIFIED"),
    ).toBeUndefined();
    const contradictory = fixtureDocuments();
    contradictory["spells.json"].spells.togglespell["@uniquename"] = "UNUSED";
    expect(() =>
      normalizeCatalog(fixtureSnapshot(revisionA, contradictory)),
    ).toThrow("Contradictory skill definition");
  });

  it("R10 resolves localized names by exact key and supplied locale", () => {
    const result = normalizeCatalog(fixtureSnapshot());
    expect(result.items[0].names).toEqual([
      { locale: "EN-US", name: "Sword" },
      { locale: "ES-ES", name: "Espada" },
    ]);
    expect(
      result.categories.find((category) => category.code === "weapons")?.names,
    ).toEqual([{ locale: "EN-US", name: "Weapons" }]);
    expect(result.skills[0].names).toEqual([
      { locale: "EN-US", name: "Active" },
      { locale: "ES-ES", name: "Activa" },
    ]);
    expect(
      result.skills.flatMap((skill) => skill.names.map((name) => name.name)),
    ).not.toContain("NPC spell");
    expect(result.skills.map((skill) => skill.uniqueName)).not.toContain(
      "NPC_CONSUME",
    );
    expect(result.skills.map((skill) => skill.uniqueName)).not.toContain(
      "UNUSED",
    );
    const docs = fixtureDocuments();
    docs["localization.json"].tmx.body.tu.push({
      "@tuid": "@SPELLS_ACTIVE_NAME",
      tuv: { "@xml:lang": "EN-US", seg: "Other" },
    });
    const conflict = normalizeCatalog(fixtureSnapshot(revisionA, docs));
    expect(conflict.skills[0].names).toEqual([
      { locale: "ES-ES", name: "Activa" },
    ]);
    expect(conflict.diagnostics).toContainEqual(
      expect.objectContaining({ code: "AMBIGUOUS_NAME" }),
    );
  });

  it("R11 groups and orders explicit per-variant associations", () => {
    const result = normalizeCatalog(fixtureSnapshot());
    expect(result.items[0].skills).toEqual([
      { skillUniqueName: "ACTIVE", group: "active:1", sortOrder: 0 },
      { skillUniqueName: "ACTIVE", group: "active:2", sortOrder: 0 },
      { skillUniqueName: "ACTIVE", group: "active:3", sortOrder: 1 },
      { skillUniqueName: "CONSUME", group: "consume", sortOrder: null },
      { skillUniqueName: "PASSIVE", group: "passive", sortOrder: 2 },
    ]);
    expect(result.items[1].skills).toEqual(result.items[0].skills);
    expect(result.items[1].slotCode).toBe("mainhand");
    expect(
      result.items.some((item) => item.uniqueName === "UNCLASSIFIED"),
    ).toBe(false);
    const docs = fixtureDocuments();
    Object.assign(docs["items.json"].items.weapon.enchantments.enchantment, {
      "@slottype": "head",
      craftingspelllist: {
        craftspell: { "@uniquename": "TOGGLE", "@slots": "3" },
      },
    });
    const catalog = normalizeCatalog(fixtureSnapshot(revisionA, docs));
    const variant = catalog.items[1];
    expect(variant.slotCode).toBe("head");
    expect(variant.skills).toEqual([
      { skillUniqueName: "CONSUME", group: "consume", sortOrder: null },
      { skillUniqueName: "TOGGLE", group: "active:3", sortOrder: 0 },
    ]);
    expect(catalog.skills.map((skill) => skill.uniqueName)).toContain("TOGGLE");
  });

  it("R9/R11 permits zero selected skills with a complete raw spell index", () => {
    const docs = fixtureDocuments();
    const weapon = docs["items.json"].items.weapon;
    weapon.craftingspelllist.craftspell = [];
    Reflect.deleteProperty(weapon, "@consumespell");
    const catalog = normalizeCatalog(fixtureSnapshot(revisionA, docs));
    expect(catalog.skills).toEqual([]);
    expect(catalog.items.map((item) => item.skills)).toEqual([[], []]);
    expect(catalog.items).toHaveLength(2);
    docs["spells.json"].spells.activespell = [];
    docs["spells.json"].spells.passivespell = [];
    Reflect.deleteProperty(docs["spells.json"].spells, "togglespell");
    expect(() => normalizeCatalog(fixtureSnapshot(revisionA, docs))).toThrow(
      "Empty skill definitions",
    );
  });

  it("R6 rejects nonempty raw catalogs with no equippable objects", () => {
    const docs = fixtureDocuments();
    Reflect.deleteProperty(docs["items.json"].items.weapon, "@slottype");
    expect(() => normalizeCatalog(fixtureSnapshot(revisionA, docs))).toThrow(
      "No equippable objects",
    );
  });

  it("R12 excludes unclassified items and skips unresolved optional links", () => {
    const docs = fixtureDocuments();
    docs["items.json"].items.weapon["@shopsubcategory1"] = "not-in-source";
    const result = normalizeCatalog(fixtureSnapshot(revisionA, docs));
    expect(result.items[0].categoryCode).toBeNull();
    expect(
      result.items.some((item) => item.uniqueName === "UNCLASSIFIED"),
    ).toBe(false);
    expect(
      result.items[0].skills.map((skill) => skill.skillUniqueName),
    ).not.toContain("MISSING");
    expect(result.diagnostics).toContainEqual(
      expect.objectContaining({
        code: "UNRESOLVED_CATEGORY",
        entity: "T4_TEST_SWORD",
        path: "items.json",
      }),
    );
    expect(result.diagnostics).toContainEqual(
      expect.objectContaining({
        code: "UNRESOLVED_SKILL",
        entity: "T4_TEST_SWORD:MISSING",
        path: "items.json",
      }),
    );
  });

  it("R6 rejects inconsistent hashes, missing files, bad JSON, invalid shapes and duplicate IDs", () => {
    const snapshot = fixtureSnapshot();
    expect(() =>
      normalizeCatalog({ ...snapshot, files: snapshot.files.slice(1) }),
    ).toThrow("Missing source file");
    expect(() =>
      normalizeCatalog({
        ...snapshot,
        files: [...snapshot.files, snapshot.files[0]],
      }),
    ).toThrow("repeated source path");
    expect(() =>
      normalizeCatalog({
        ...snapshot,
        files: [
          { ...snapshot.files[0], sha256: "wrong" },
          ...snapshot.files.slice(1),
        ],
      }),
    ).toThrow("Invalid source hash");
    const bytes = new TextEncoder().encode("{");
    expect(() =>
      normalizeCatalog({
        ...snapshot,
        files: [
          { ...snapshot.files[0], bytes, sha256: sha256(bytes) },
          ...snapshot.files.slice(1),
        ],
      }),
    ).toThrow("Invalid UTF-8 or JSON");
    const docs = fixtureDocuments();
    docs["formatted/items.json"].push(docs["formatted/items.json"][0]);
    expect(() => normalizeCatalog(fixtureSnapshot(revisionA, docs))).toThrow(
      "Duplicate item",
    );
    const empty = fixtureDocuments();
    empty["formatted/items.json"] = [];
    expect(() => normalizeCatalog(fixtureSnapshot(revisionA, empty))).toThrow(
      "formatted/items.json",
    );
  });
});
