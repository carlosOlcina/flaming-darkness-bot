import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { normalizeCatalog } from "@flaming-darkness/albion-sdk/game-data";
import {
  createPrismaAdapter,
  Prisma,
  PrismaClient,
} from "@flaming-darkness/database";
import { requireTestDatabaseUrl } from "@flaming-darkness/database/test-support";
import { persistCatalog } from "../src/persist-catalog.js";
import { exportAssetManifest } from "../src/export-asset-manifest.js";
import {
  fixtureDocuments,
  fixtureSnapshot,
  revisionA,
  revisionB,
} from "../../../packages/albion-sdk/test/fixtures/catalog.js";

const databaseUrl = requireTestDatabaseUrl(process.env.TEST_DATABASE_URL);
const databaseDirectory = fileURLToPath(
  new URL("../../../packages/database/", import.meta.url),
);
const require = createRequire(
  new URL("../../../packages/database/package.json", import.meta.url),
);
const catalogA = normalizeCatalog(fixtureSnapshot());
const revisionC = "c".repeat(40);
const sword = "T4_TEST_SWORD";
const variant = sword + "@1";
const retiredSkill = "PASSIVE";

function updatedCatalog() {
  const docs = fixtureDocuments();
  docs["formatted/items.json"] = [
    {
      UniqueName: sword,
      LocalizedNames: { "EN-US": "New sword", "ES-ES": "Nueva espada" },
    },
    { UniqueName: "NEW_ITEM", LocalizedNames: null },
  ];
  docs["spells.json"].spells.passivespell.push({
    "@uniquename": "NEW_PASSIVE",
  });
  docs["items.json"].items.shopcategories.shopcategory = docs[
    "items.json"
  ].items.shopcategories.shopcategory.filter(
    (category) => category["@id"] !== "other",
  );
  Object.assign(docs["items.json"].items, {
    equipmentitem: { "@uniquename": "NEW_ITEM", "@slottype": "head" },
  });
  docs["items.json"].items.weapon["@slottype"] = "offhand";
  docs["items.json"].items.weapon.craftingspelllist.craftspell = [
    { "@uniquename": "ACTIVE", "@slots": "2" },
    { "@uniquename": "NEW_PASSIVE" },
  ];
  return normalizeCatalog(fixtureSnapshot(revisionB, docs));
}
const catalogB = updatedCatalog();

function noLinkedSkills() {
  const docs = fixtureDocuments();
  const weapon = docs["items.json"].items.weapon;
  weapon.craftingspelllist.craftspell = [];
  Reflect.deleteProperty(weapon, "@consumespell");
  return docs;
}

let schemaName: string;
let admin: PrismaClient;
let client: PrismaClient;

function connect(schema?: string) {
  return new PrismaClient({
    adapter: createPrismaAdapter(databaseUrl, schema),
  });
}

function deploy(url: string, extra: string[] = []) {
  return execFileSync(
    process.execPath,
    [require.resolve("prisma/build/index.js"), "migrate", "deploy", ...extra],
    {
      cwd: databaseDirectory,
      env: { ...process.env, DATABASE_URL: url },
      encoding: "utf8",
      timeout: 30_000,
    },
  );
}

beforeEach(async () => {
  schemaName = "catalog_probe_" + randomUUID().replaceAll("-", "");
  admin = connect();
  const url = new URL(databaseUrl);
  url.searchParams.set("schema", schemaName);
  deploy(url.toString());
  client = connect(schemaName);
});

afterEach(async () => {
  try {
    if (client) await client.$disconnect();
    if (admin) {
      // The schema name is generated exclusively by this test fixture.
      await admin.$executeRaw(
        Prisma.sql`DROP SCHEMA IF EXISTS ${Prisma.raw('"' + schemaName + '"')} CASCADE`,
      );
    }
  } finally {
    if (admin) await admin.$disconnect();
  }
});

async function allRows(database = client) {
  return {
    releases: await database.albionCatalogRelease.findMany({
      orderBy: [{ sourceRevision: "asc" }, { sourceFile: "asc" }],
    }),
    categories: await database.albionCategory.findMany({
      orderBy: { code: "asc" },
    }),
    slots: await database.equipmentSlot.findMany({ orderBy: { code: "asc" } }),
    items: await database.albionItem.findMany({
      orderBy: { uniqueName: "asc" },
    }),
    skills: await database.albionSkill.findMany({
      orderBy: { uniqueName: "asc" },
    }),
    categoryTranslations: await database.albionCategoryTranslation.findMany({
      orderBy: [{ categoryCode: "asc" }, { locale: "asc" }],
    }),
    itemTranslations: await database.albionItemTranslation.findMany({
      orderBy: [{ itemUniqueName: "asc" }, { locale: "asc" }],
    }),
    skillTranslations: await database.albionSkillTranslation.findMany({
      orderBy: [{ skillUniqueName: "asc" }, { locale: "asc" }],
    }),
    associations: await database.albionItemSkill.findMany({
      orderBy: [
        { itemUniqueName: "asc" },
        { skillUniqueName: "asc" },
        { group: "asc" },
      ],
    }),
  };
}

function expectActiveSkillUnion(data: Awaited<ReturnType<typeof allRows>>) {
  const availableItems = new Set(
    data.items
      .filter((item) => item.isAvailable && item.slotCode !== null)
      .map((item) => item.uniqueName),
  );
  const selectedSkills = new Set(
    data.associations
      .filter((row) => availableItems.has(row.itemUniqueName))
      .map((row) => row.skillUniqueName),
  );
  expect(
    new Set(
      data.skills
        .filter((skill) => skill.isAvailable)
        .map((skill) => skill.uniqueName),
    ),
  ).toEqual(selectedSkills);
}

describe("catalog PostgreSQL integration", () => {
  it("asset R1/R18 exports exact available identities from a consistent current revision", async () => {
    await persistCatalog(client, catalogA, null);
    const first = await exportAssetManifest(client);
    expect(first).toEqual({
      schemaVersion: 1,
      catalogSource: catalogA.source,
      catalogRevision: revisionA,
      items: catalogA.items.map(({ uniqueName }) => uniqueName).sort(),
      skills: catalogA.skills.map(({ uniqueName }) => uniqueName).sort(),
    });
    const [concurrent] = await Promise.all([
      exportAssetManifest(client),
      persistCatalog(client, catalogB, revisionA),
    ]);
    const second = await exportAssetManifest(client);
    expect(second.catalogRevision).toBe(revisionB);
    expect(second.items).toEqual(
      catalogB.items.map(({ uniqueName }) => uniqueName).sort(),
    );
    expect(second.skills).toEqual(
      catalogB.skills.map(({ uniqueName }) => uniqueName).sort(),
    );
    expect(second.items).not.toContain(variant);
    expect(second.skills).not.toContain(retiredSkill);
    expect([first, second]).toContainEqual(concurrent);
  });

  it("asset R2 rejects empty and inconsistent provenance, accepts an empty skill list", async () => {
    await expect(exportAssetManifest(client)).rejects.toThrow(
      "consistent catalog",
    );
    const catalog = normalizeCatalog(
      fixtureSnapshot(revisionA, noLinkedSkills()),
    );
    await persistCatalog(client, catalog, null);
    expect((await exportAssetManifest(client)).skills).toEqual([]);
    await client.albionCatalogRelease.deleteMany({
      where: { sourceFile: "localization.json" },
    });
    await expect(exportAssetManifest(client)).rejects.toThrow(
      "consistent catalog",
    );
  });
  it("R5/R9/R10/R11/R13 imports a normalized snapshot on an empty migrated schema with exact provenance", async () => {
    const report = await persistCatalog(client, catalogA, null);
    expect(report).toMatchObject({
      status: "imported",
      revision: revisionA,
      counts: {
        availableItems: 2,
        retiredItems: 0,
        availableSkills: 3,
        retiredSkills: 0,
        categories: 4,
        slots: 1,
        translations: 9,
        associations: 10,
      },
    });
    const data = await allRows();
    expect(data.releases).toHaveLength(4);
    for (const file of catalogA.files) {
      expect(data.releases).toContainEqual(
        expect.objectContaining({
          source: catalogA.source,
          sourceRevision: revisionA,
          sourceFile: file.path,
          sha256: file.sha256,
        }),
      );
    }
    const itemRelease = data.releases.find(
      (row) => row.sourceFile === "formatted/items.json",
    )!;
    const skillRelease = data.releases.find(
      (row) => row.sourceFile === "spells.json",
    )!;
    expect(data.items).toEqual(
      catalogA.items.map(({ names: _names, skills: _skills, ...item }) => ({
        ...item,
        isAvailable: true,
        lastSeenReleaseId: itemRelease.id,
      })),
    );
    expect(data.skills).toEqual(
      catalogA.skills.map((skill) => ({
        uniqueName: skill.uniqueName,
        isAvailable: true,
        lastSeenReleaseId: skillRelease.id,
      })),
    );
    expect(data.categories).toEqual(
      catalogA.categories.map(({ names: _names, ...category }) => category),
    );
    expect(data.slots).toEqual(catalogA.slots.map((code) => ({ code })));
    expect(data.categoryTranslations).toEqual(
      catalogA.categories.flatMap(({ code, names }) =>
        names.map((name) => ({ ...name, categoryCode: code })),
      ),
    );
    expect(data.itemTranslations).toEqual(
      catalogA.items.flatMap(({ uniqueName, names }) =>
        names.map((name) => ({ ...name, itemUniqueName: uniqueName })),
      ),
    );
    expect(data.skillTranslations).toEqual(
      catalogA.skills.flatMap(({ uniqueName, names }) =>
        names.map((name) => ({ ...name, skillUniqueName: uniqueName })),
      ),
    );
    expect(data.associations).toEqual(
      catalogA.items.flatMap(({ uniqueName, skills }) =>
        skills.map((skill) => ({ ...skill, itemUniqueName: uniqueName })),
      ),
    );
    expectActiveSkillUnion(data);
    expect(data.skills.map((skill) => skill.uniqueName)).toEqual([
      "ACTIVE",
      "CONSUME",
      "PASSIVE",
    ]);
    expect(data.skillTranslations.map((row) => row.name)).not.toContain(
      "NPC spell",
    );
    expect(data.skillTranslations.map((row) => row.name)).not.toContain(
      "Unused spell",
    );
    expect(
      data.associations.some((row) => row.itemUniqueName === "UNCLASSIFIED"),
    ).toBe(false);
  });

  it("R14 retries identical current revision without modifying any stored row", async () => {
    const original = await persistCatalog(client, catalogA, null);
    const before = await allRows();
    const retry = await persistCatalog(client, catalogA, null);
    expect(retry).toEqual({ ...original, status: "unchanged" });
    expect(await allRows()).toEqual(before);
  });

  it("R6/R7/R10/R17 retires slotless candidates, reconciles allowed locales and rejects an empty selection", async () => {
    await persistCatalog(client, catalogA, null);
    await client.albionItemTranslation.createMany({
      data: [
        { itemUniqueName: sword, locale: "FR-FR", name: "Legacy" },
        { itemUniqueName: variant, locale: "FR-FR", name: "Legacy variant" },
      ],
    });
    await client.albionCategoryTranslation.create({
      data: { categoryCode: "weapons", locale: "FR-FR", name: "Legacy" },
    });
    await client.albionSkillTranslation.create({
      data: { skillUniqueName: "ACTIVE", locale: "FR-FR", name: "Legacy" },
    });
    const emptyDocs = fixtureDocuments();
    Reflect.deleteProperty(emptyDocs["items.json"].items.weapon, "@slottype");
    const before = await allRows();
    expect(() =>
      normalizeCatalog(fixtureSnapshot(revisionB, emptyDocs)),
    ).toThrow("No equippable objects");
    await expect(
      persistCatalog(client, { ...catalogB, items: [] }, revisionA),
    ).rejects.toMatchObject({ code: "INVALID_SNAPSHOT" });
    expect(await allRows()).toEqual(before);
    Object.assign(emptyDocs["items.json"].items, {
      equipmentitem: { "@uniquename": "KEEP", "@slottype": "head" },
    });
    emptyDocs["formatted/items.json"].push({
      UniqueName: "KEEP",
      LocalizedNames: null,
    });
    const withoutSlots = normalizeCatalog(
      fixtureSnapshot(revisionB, emptyDocs),
    );
    await persistCatalog(client, withoutSlots, revisionA);
    const retired = await allRows();
    expect(
      retired.items
        .filter((item) => item.isAvailable)
        .map((item) => item.uniqueName),
    ).toEqual(["KEEP"]);
    expect(retired.items.find((item) => item.uniqueName === sword)).toEqual({
      ...before.items.find((item) => item.uniqueName === sword),
      isAvailable: false,
    });
    expect(retired.itemTranslations).toEqual(before.itemTranslations);
    expect(
      retired.categoryTranslations.some((row) => row.locale === "FR-FR"),
    ).toBe(false);
    expect(
      retired.skillTranslations.some((row) => row.locale === "FR-FR"),
    ).toBe(true);
    await persistCatalog(
      client,
      normalizeCatalog(fixtureSnapshot(revisionC)),
      revisionB,
    );
    const restored = await allRows();
    expect(
      restored.items.find((item) => item.uniqueName === sword)?.isAvailable,
    ).toBe(true);
    expect(
      restored.items.find((item) => item.uniqueName === variant)?.isAvailable,
    ).toBe(true);
    expect(
      [
        ...restored.itemTranslations,
        ...restored.categoryTranslations,
        ...restored.skillTranslations,
      ].every((row) => ["EN-US", "ES-ES"].includes(row.locale)),
    ).toBe(true);
  });

  it("R4/R15 rejects changed bytes under registered revision and old or unexpected revision", async () => {
    await persistCatalog(client, catalogA, null);
    const before = await allRows();
    const changed = { ...catalogB, revision: revisionA };
    await expect(persistCatalog(client, changed, null)).rejects.toMatchObject({
      code: "REVISION_CONFLICT",
    });
    await expect(
      persistCatalog(client, catalogB, "d".repeat(40)),
    ).rejects.toMatchObject({ code: "REVISION_CONFLICT" });
    expect(await allRows()).toEqual(before);
    await persistCatalog(client, catalogB, revisionA);
    const updated = await allRows();
    await expect(
      persistCatalog(client, catalogA, revisionB),
    ).rejects.toMatchObject({ code: "REVISION_CONFLICT" });
    expect(await allRows()).toEqual(updated);
  });

  it("R16/R17 reconciles changed names and relationships, retires and reactivates identities", async () => {
    await persistCatalog(client, catalogA, null);
    const initial = await allRows();
    const updated = await persistCatalog(client, catalogB, revisionA);
    expect(updated).toMatchObject({
      counts: {
        availableItems: 2,
        retiredItems: 1,
        availableSkills: 3,
        retiredSkills: 1,
      },
    });
    const data = await allRows();
    expect(data.items.find((row) => row.uniqueName === sword)).toMatchObject({
      slotCode: "offhand",
      isAvailable: true,
    });
    expect(data.items.find((row) => row.uniqueName === variant)).toEqual({
      ...initial.items.find((row) => row.uniqueName === variant),
      isAvailable: false,
    });
    expect(data.skills.find((row) => row.uniqueName === retiredSkill)).toEqual({
      ...initial.skills.find((row) => row.uniqueName === retiredSkill),
      isAvailable: false,
    });
    expectActiveSkillUnion(data);
    expect(
      data.skillTranslations.find(
        (row) => row.skillUniqueName === retiredSkill,
      ),
    ).toEqual(
      initial.skillTranslations.find(
        (row) => row.skillUniqueName === retiredSkill,
      ),
    );
    expect(
      data.itemTranslations.filter((row) => row.itemUniqueName === sword),
    ).toEqual([
      { itemUniqueName: sword, locale: "EN-US", name: "New sword" },
      { itemUniqueName: sword, locale: "ES-ES", name: "Nueva espada" },
    ]);
    expect(
      data.associations.filter((row) => row.itemUniqueName === sword),
    ).toEqual([
      {
        itemUniqueName: sword,
        skillUniqueName: "ACTIVE",
        group: "active:2",
        sortOrder: 0,
      },
      {
        itemUniqueName: sword,
        skillUniqueName: "CONSUME",
        group: "consume",
        sortOrder: null,
      },
      {
        itemUniqueName: sword,
        skillUniqueName: "NEW_PASSIVE",
        group: "passive",
        sortOrder: 1,
      },
    ]);
    expect(
      data.associations.filter((row) => row.itemUniqueName === variant),
    ).toEqual(
      initial.associations.filter((row) => row.itemUniqueName === variant),
    );
    expect(
      data.itemTranslations.filter((row) => row.itemUniqueName === variant),
    ).toEqual(
      initial.itemTranslations.filter((row) => row.itemUniqueName === variant),
    );
    const reappeared = normalizeCatalog(fixtureSnapshot(revisionC));
    await persistCatalog(client, reappeared, revisionB);
    const final = await allRows();
    expectActiveSkillUnion(final);
    expect(final.items.find((row) => row.uniqueName === variant)).toMatchObject(
      {
        isAvailable: true,
        lastSeenReleaseId: final.releases.find(
          (row) =>
            row.sourceRevision === revisionC &&
            row.sourceFile === "formatted/items.json",
        )?.id,
      },
    );
    expect(
      final.skills.find((row) => row.uniqueName === retiredSkill)?.isAvailable,
    ).toBe(true);
    expect(
      final.items.find((row) => row.uniqueName === "NEW_ITEM")?.isAvailable,
    ).toBe(false);
  });

  it("R14/R17/R21 permits an empty selected skill set on first import, retry and subsequent update", async () => {
    const empty = normalizeCatalog(
      fixtureSnapshot(revisionA, noLinkedSkills()),
    );
    const first = await persistCatalog(client, empty, null);
    expect(first.counts).toMatchObject({
      availableItems: 2,
      retiredItems: 0,
      availableSkills: 0,
      retiredSkills: 0,
      associations: 0,
    });
    const before = await allRows();
    expect(before.skills).toEqual([]);
    expect(before.skillTranslations).toEqual([]);
    expect(before.associations).toEqual([]);
    expect(before.releases.map((row) => row.sourceFile).sort()).toEqual([
      "formatted/items.json",
      "items.json",
      "localization.json",
      "spells.json",
    ]);
    expect(await persistCatalog(client, empty, null)).toEqual({
      ...first,
      status: "unchanged",
    });
    expect(await allRows()).toEqual(before);
    const update = await persistCatalog(
      client,
      normalizeCatalog(fixtureSnapshot(revisionB)),
      revisionA,
    );
    expect(update.counts).toMatchObject({
      availableSkills: 3,
      retiredSkills: 0,
    });
    expectActiveSkillUnion(await allRows());
  });

  it("R17/R21 retires and reactivates a spell by its last equippable link while its definition remains", async () => {
    await persistCatalog(client, catalogA, null);
    const partialDocs = fixtureDocuments();
    const weapon = partialDocs["items.json"].items.weapon;
    weapon.craftingspelllist.craftspell =
      weapon.craftingspelllist.craftspell.filter(
        (link) => link["@uniquename"] !== retiredSkill,
      );
    Object.assign(weapon.enchantments.enchantment, {
      craftingspelllist: { craftspell: { "@uniquename": retiredSkill } },
    });
    const partial = normalizeCatalog(fixtureSnapshot(revisionB, partialDocs));
    const partialReport = await persistCatalog(client, partial, revisionA);
    expect(partialReport.counts).toMatchObject({
      availableSkills: 3,
      retiredSkills: 0,
    });
    const partiallyLinked = await allRows();
    expect(
      partiallyLinked.associations.filter(
        (row) => row.skillUniqueName === retiredSkill,
      ),
    ).toEqual([
      {
        itemUniqueName: variant,
        skillUniqueName: retiredSkill,
        group: "passive",
        sortOrder: 0,
      },
    ]);
    const previousSkill = partiallyLinked.skills.find(
      (row) => row.uniqueName === retiredSkill,
    )!;
    expect(previousSkill.isAvailable).toBe(true);

    const zero = normalizeCatalog(fixtureSnapshot(revisionC, noLinkedSkills()));
    const zeroReport = await persistCatalog(client, zero, revisionB);
    expect(zeroReport.counts).toMatchObject({
      availableItems: 2,
      availableSkills: 0,
      retiredSkills: 3,
      associations: 0,
    });
    const retired = await allRows();
    expectActiveSkillUnion(retired);
    expect(retired.associations).toEqual([]);
    expect(
      retired.skills.find((row) => row.uniqueName === retiredSkill),
    ).toEqual({
      ...previousSkill,
      isAvailable: false,
    });
    expect(retired.skillTranslations).toEqual(
      partiallyLinked.skillTranslations,
    );
    expect(await persistCatalog(client, zero, revisionC)).toEqual({
      ...zeroReport,
      status: "unchanged",
    });
    expect(await allRows()).toEqual(retired);

    const revisionD = "d".repeat(40);
    const restored = await persistCatalog(
      client,
      normalizeCatalog(fixtureSnapshot(revisionD)),
      revisionC,
    );
    expect(restored.counts).toMatchObject({
      availableSkills: 3,
      retiredSkills: 0,
    });
    const final = await allRows();
    expectActiveSkillUnion(final);
    expect(final.skills.find((row) => row.uniqueName === retiredSkill)).toEqual(
      {
        ...previousSkill,
        isAvailable: true,
        lastSeenReleaseId: final.releases.find(
          (row) =>
            row.sourceFile === "spells.json" &&
            row.sourceRevision === revisionD,
        )?.id,
      },
    );
  });

  it("R18 preserves restrictive external references and unrelated rows", async () => {
    await persistCatalog(client, catalogA, null);
    await client.$executeRaw`CREATE TABLE "GuildProbe" ("id" integer PRIMARY KEY, "item" text REFERENCES "AlbionItem"("uniqueName") ON DELETE RESTRICT, "skill" text REFERENCES "AlbionSkill"("uniqueName") ON DELETE RESTRICT)`;
    await client.$executeRaw`INSERT INTO "GuildProbe" VALUES (1,${variant},${retiredSkill})`;
    const before = await client.$queryRaw`SELECT * FROM "GuildProbe"`;
    const initial = await allRows();
    await persistCatalog(client, catalogB, revisionA);
    expect(await client.$queryRaw`SELECT * FROM "GuildProbe"`).toEqual(before);
    const data = await allRows();
    expect(data.slots).toEqual(expect.arrayContaining(initial.slots));
    expect(data.categories).toEqual(expect.arrayContaining(initial.categories));
    expect(data.releases).toEqual(expect.arrayContaining(initial.releases));
    expect(
      data.items.find((row) => row.uniqueName === variant)?.isAvailable,
    ).toBe(false);
  });

  it("R19 rolls back first import and update after a late PostgreSQL write error", async () => {
    const empty = await allRows();
    await client.$executeRaw`ALTER TABLE "AlbionItemSkill" ADD CONSTRAINT "test_late_failure" CHECK ("group" <> 'active:3')`;
    await expect(persistCatalog(client, catalogA, null)).rejects.toMatchObject({
      code: "PERSISTENCE_ERROR",
    });
    expect(await allRows()).toEqual(empty);
    await client.$executeRaw`ALTER TABLE "AlbionItemSkill" DROP CONSTRAINT "test_late_failure"`;
    await persistCatalog(client, catalogA, null);
    const initial = await allRows();
    await client.$executeRaw`ALTER TABLE "AlbionItemSkill" ADD CONSTRAINT "test_late_failure" CHECK ("skillUniqueName" <> 'NEW_PASSIVE')`;
    await expect(
      persistCatalog(client, catalogB, revisionA),
    ).rejects.toMatchObject({ code: "PERSISTENCE_ERROR" });
    expect(await allRows()).toEqual(initial);
  });

  it("R20 serializes competing imports and rejects stale expected revisions", async () => {
    const competitor = connect(schemaName);
    try {
      await persistCatalog(client, catalogA, null);
      const initial = await allRows();
      await competitor.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT pg_try_advisory_xact_lock(1649375051::bigint)`;
        await expect(
          persistCatalog(client, catalogB, revisionA),
        ).rejects.toMatchObject({ code: "IMPORT_BUSY" });
        expect(await allRows()).toEqual(initial);
      });
      const result = await persistCatalog(client, catalogB, revisionA);
      expect(result.status).toBe("imported");
      expect(
        (await persistCatalog(competitor, catalogB, revisionA)).status,
      ).toBe("unchanged");
      const latest = await allRows();
      await expect(
        persistCatalog(
          competitor,
          normalizeCatalog(fixtureSnapshot(revisionC)),
          revisionA,
        ),
      ).rejects.toMatchObject({ code: "REVISION_CONFLICT" });
      expect(await allRows()).toEqual(latest);
    } finally {
      await competitor.$disconnect();
    }
  });
});

describe("guild migration and catalog isolation", () => {
  it("guild R17/R18: preserves imported catalog rows when deploying the additive migration", async () => {
    const legacySchema = "guild_legacy_" + randomUUID().replaceAll("-", "");
    const directory = mkdtempSync(join(tmpdir(), "guild-migration-"));
    const legacy = connect(legacySchema);
    const url = new URL(databaseUrl);
    url.searchParams.set("schema", legacySchema);
    try {
      const config = join(directory, "prisma.config.ts");
      const migrationDirectory = join(directory, "migrations");
      const historicalName = "20261223000000_albion_catalog";
      mkdirSync(migrationDirectory);
      cpSync(
        join(databaseDirectory, "prisma", "migrations", historicalName),
        join(migrationDirectory, historicalName),
        { recursive: true },
      );
      cpSync(
        join(databaseDirectory, "prisma", "migrations", "migration_lock.toml"),
        join(migrationDirectory, "migration_lock.toml"),
      );
      writeFileSync(
        join(directory, "schema.prisma"),
        'datasource db {\n  provider = "postgresql"\n}\n',
      );
      writeFileSync(
        config,
        'export default { schema: "./schema.prisma", migrations: { path: "./migrations" }, datasource: { url: process.env.DATABASE_URL } };',
      );
      expect(deploy(url.toString(), ["--config", config])).toContain(
        historicalName,
      );
      await persistCatalog(legacy, catalogA, null);
      const before = await allRows(legacy);
      expect(before.items.length).toBeGreaterThan(0);
      const upgrade = deploy(url.toString());
      expect(upgrade).toContain("20261230000000_guild_domain");
      expect(upgrade).toContain("20261231000000_discord_oauth_access_control");
      expect(upgrade).toContain("20270101000000_composition_management_api");
      expect(await allRows(legacy)).toEqual(before);
      expect(deploy(url.toString())).toContain("No pending migrations");
      const history = await legacy.$queryRaw<
        { migration_name: string }[]
      >`SELECT migration_name FROM "_prisma_migrations" WHERE finished_at IS NOT NULL ORDER BY migration_name`;
      expect(history.map((row) => row.migration_name)).toEqual([
        historicalName,
        "20261230000000_guild_domain",
        "20261231000000_discord_oauth_access_control",
        "20270101000000_composition_management_api",
      ]);
    } finally {
      try {
        await legacy.$disconnect();
        await admin.$executeRaw(
          Prisma.sql`DROP SCHEMA IF EXISTS ${Prisma.raw('"' + legacySchema + '"')} CASCADE`,
        );
      } finally {
        rmSync(directory, { recursive: true, force: true });
      }
    }
  });

  it("guild R19: preserves all guild rows through catalog import and revision update", async () => {
    const user = await client.discordUser.create({
      data: { discordId: "12345678901234567890" },
    });
    const template = await client.composition.create({
      data: { name: "Raid" },
    });
    const party = await client.compositionParty.create({
      data: { compositionId: template.id, name: "Party", position: 1 },
    });
    const role = await client.compositionRole.create({
      data: {
        compositionId: template.id,
        partyId: party.id,
        name: "Tank",
        position: 1,
      },
    });
    const slot = await client.compositionSlot.create({
      data: { compositionId: template.id, roleId: role.id, position: 1 },
    });
    const cta = await client.cta.create({
      data: {
        compositionId: template.id,
        organizerDiscordId: user.discordId,
        name: "CTA",
        scheduledAt: new Date("2027-01-01T18:00:00Z"),
      },
    });
    const signup = await client.ctaSignup.create({
      data: {
        ctaId: cta.id,
        compositionId: template.id,
        slotId: slot.id,
        playerDiscordId: user.discordId,
      },
    });
    const guildRows = async () => ({
      users: await client.discordUser.findMany(),
      compositions: await client.composition.findMany(),
      parties: await client.compositionParty.findMany(),
      roles: await client.compositionRole.findMany(),
      slots: await client.compositionSlot.findMany(),
      ctas: await client.cta.findMany(),
      signups: await client.ctaSignup.findMany(),
    });
    const expected = {
      users: [user],
      compositions: [template],
      parties: [party],
      roles: [role],
      slots: [slot],
      ctas: [cta],
      signups: [signup],
    };
    await persistCatalog(client, catalogA, null);
    expect(await guildRows()).toEqual(expected);
    await persistCatalog(client, catalogB, revisionA);
    expect(await guildRows()).toEqual(expected);
    expect(
      await client.albionItem.findUnique({ where: { uniqueName: "NEW_ITEM" } }),
    ).toMatchObject({ isAvailable: true });
    expect(
      await client.albionItem.findUnique({ where: { uniqueName: variant } }),
    ).toMatchObject({ isAvailable: false });
  });
});
