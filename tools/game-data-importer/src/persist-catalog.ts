import {
  CatalogError,
  type NormalizedCatalog,
  type CatalogItemSkill,
  type LocalizedName,
  SOURCE_PATHS,
} from "@flaming-darkness/albion-sdk/game-data";
import { Prisma, type PrismaClient } from "@flaming-darkness/database";
import { type ImportReport, PersistenceError } from "./types.js";

const BATCH_SIZE = 500;
const LOCK_KEY = 1649375051;
const TRANSACTION_TIMEOUT_MS = 15 * 60 * 1000;
const CONNECTION_WAIT_MS = 10_000;

type Transaction = Prisma.TransactionClient;
type Key = readonly [string, string] | readonly [string, string, string];

function* batches<T>(rows: readonly T[]): Generator<T[]> {
  for (let index = 0; index < rows.length; index += BATCH_SIZE) {
    yield rows.slice(index, index + BATCH_SIZE);
  }
}

async function writeRows(
  tx: Transaction,
  rows: Prisma.Sql[],
  prefix: Prisma.Sql,
  suffix: Prisma.Sql,
) {
  for (const batch of batches(rows)) {
    await tx.$executeRaw(
      Prisma.sql`${prefix} VALUES ${Prisma.join(batch)} ${suffix}`,
    );
  }
}

function persistenceFailure(message: string): never {
  throw new PersistenceError("PERSISTENCE_ERROR", message);
}

function revisionConflict(message: string): never {
  throw new PersistenceError("REVISION_CONFLICT", message);
}

function completeFiles(files: readonly { sourceFile: string }[]): boolean {
  return (
    files.length === SOURCE_PATHS.length &&
    SOURCE_PATHS.every((path) => files.some((file) => file.sourceFile === path))
  );
}

async function currentRevision(
  tx: Transaction,
  source: string,
): Promise<string | null> {
  const releases = await tx.albionCatalogRelease.findMany();
  const items = await tx.albionItem.findMany({
    where: { isAvailable: true },
    distinct: ["lastSeenReleaseId"],
    select: { lastSeenReleaseId: true },
  });
  const skills = await tx.albionSkill.findMany({
    where: { isAvailable: true },
    distinct: ["lastSeenReleaseId"],
    select: { lastSeenReleaseId: true },
  });

  if (releases.some((release) => release.source !== source)) {
    persistenceFailure("Catalog contains a different source");
  }
  if (!releases.length && !items.length && !skills.length) {
    const otherRows = await Promise.all([
      tx.albionItem.count(),
      tx.albionSkill.count(),
      tx.albionCategory.count(),
      tx.equipmentSlot.count(),
    ]);
    if (otherRows.some(Boolean)) persistenceFailure("Catalog is not empty");
    return null;
  }
  if (items.length !== 1 || skills.length > 1) {
    persistenceFailure("Catalog has inconsistent active revisions");
  }
  const itemRelease = releases.find(
    (release) => release.id === items[0].lastSeenReleaseId,
  );
  if (!itemRelease || itemRelease.sourceFile !== "formatted/items.json") {
    persistenceFailure("Catalog has inconsistent provenance");
  }
  if (skills.length === 1) {
    const skillRelease = releases.find(
      (release) => release.id === skills[0].lastSeenReleaseId,
    );
    if (
      !skillRelease ||
      skillRelease.sourceFile !== "spells.json" ||
      itemRelease.sourceRevision !== skillRelease.sourceRevision
    ) {
      persistenceFailure("Catalog has inconsistent provenance");
    }
  }
  const revision = itemRelease.sourceRevision;
  if (
    !completeFiles(
      releases.filter((release) => release.sourceRevision === revision),
    )
  ) {
    persistenceFailure("Catalog has incomplete current revision");
  }
  return revision;
}

async function checkRevision(
  tx: Transaction,
  catalog: NormalizedCatalog,
  expected: string | null,
): Promise<"imported" | "unchanged"> {
  const current = await currentRevision(tx, catalog.source);
  const registered = await tx.albionCatalogRelease.findMany({
    where: { source: catalog.source, sourceRevision: catalog.revision },
  });
  if (registered.length) {
    if (
      !completeFiles(registered) ||
      registered.some(
        (entry) =>
          !catalog.files.some(
            (file) =>
              file.path === entry.sourceFile && file.sha256 === entry.sha256,
          ),
      )
    ) {
      revisionConflict("Registered revision has different file hashes");
    }
    if (current !== catalog.revision)
      revisionConflict("Requested revision is no longer current");
    return "unchanged";
  }
  if (current !== expected)
    revisionConflict("Current revision does not match expected revision");
  return "imported";
}

async function writeCategories(tx: Transaction, catalog: NormalizedCatalog) {
  const depths = new Map<number, (typeof catalog.categories)[number][]>();
  for (const category of catalog.categories) {
    const depth = category.code.split("/").length;
    const entries = depths.get(depth) ?? [];
    entries.push(category);
    depths.set(depth, entries);
  }
  for (const depth of Array.from(depths.keys()).sort((a, b) => a - b)) {
    const rows = depths
      .get(depth)!
      .map(
        (category) =>
          Prisma.sql`(${category.code}, ${category.parentCode}, ${category.sortOrder})`,
      );
    await writeRows(
      tx,
      rows,
      Prisma.sql`INSERT INTO "AlbionCategory" ("code", "parentCode", "sortOrder")`,
      Prisma.sql`ON CONFLICT ("code") DO UPDATE SET "parentCode"=EXCLUDED."parentCode", "sortOrder"=EXCLUDED."sortOrder"`,
    );
  }
  for (const batch of batches(catalog.slots)) {
    await tx.equipmentSlot.createMany({
      data: batch.map((code) => ({ code })),
      skipDuplicates: true,
    });
  }
}

async function writeEntities(
  tx: Transaction,
  catalog: NormalizedCatalog,
  itemReleaseId: string,
  skillReleaseId: string,
) {
  await writeRows(
    tx,
    catalog.skills.map(
      (skill) =>
        Prisma.sql`(${skill.uniqueName}, true, ${skillReleaseId}::uuid)`,
    ),
    Prisma.sql`INSERT INTO "AlbionSkill" ("uniqueName","isAvailable","lastSeenReleaseId")`,
    Prisma.sql`ON CONFLICT ("uniqueName") DO UPDATE SET "isAvailable"=true, "lastSeenReleaseId"=EXCLUDED."lastSeenReleaseId"`,
  );
  await writeRows(
    tx,
    catalog.items.map(
      (item) =>
        Prisma.sql`(${item.uniqueName}, ${item.categoryCode}, ${item.slotCode}, ${item.tier}, ${item.enchantmentLevel}, true, ${itemReleaseId}::uuid)`,
    ),
    Prisma.sql`INSERT INTO "AlbionItem" ("uniqueName","categoryCode","slotCode","tier","enchantmentLevel","isAvailable","lastSeenReleaseId")`,
    Prisma.sql`ON CONFLICT ("uniqueName") DO UPDATE SET
      "categoryCode"=EXCLUDED."categoryCode", "slotCode"=EXCLUDED."slotCode",
      "tier"=EXCLUDED."tier", "enchantmentLevel"=EXCLUDED."enchantmentLevel",
      "isAvailable"=true, "lastSeenReleaseId"=EXCLUDED."lastSeenReleaseId"`,
  );
}

function keyString(key: Key) {
  return JSON.stringify(key);
}

async function reconcile(
  ids: readonly string[],
  desired: readonly Key[],
  read: (batch: string[]) => Promise<Key[]>,
  remove: (batch: Key[]) => Promise<unknown>,
) {
  const wanted = new Set(desired.map(keyString));
  for (const batch of batches(ids)) {
    const stale = (await read(batch)).filter(
      (key) => !wanted.has(keyString(key)),
    );
    for (const expired of batches(stale)) await remove(expired);
  }
}

type NamedEntity = { id: string; names: readonly LocalizedName[] };

async function translations(
  tx: Transaction,
  entities: NamedEntity[],
  table: Prisma.Sql,
  idColumn: Prisma.Sql,
  read: (batch: string[]) => Promise<Key[]>,
  remove: (batch: Key[]) => Promise<unknown>,
) {
  const rows = entities.flatMap(({ id, names }) =>
    names.map(({ locale, name }) => ({ id, locale, name })),
  );
  await writeRows(
    tx,
    rows.map(({ id, locale, name }) => Prisma.sql`(${id},${locale},${name})`),
    Prisma.sql`INSERT INTO ${table} (${idColumn},"locale","name")`,
    Prisma.sql`ON CONFLICT (${idColumn},"locale") DO UPDATE SET "name"=EXCLUDED."name"`,
  );
  await reconcile(
    entities.map((entity) => entity.id),
    rows.map(({ id, locale }) => [id, locale]),
    read,
    remove,
  );
}

async function reconcileRelations(tx: Transaction, catalog: NormalizedCatalog) {
  await translations(
    tx,
    catalog.categories.map((category) => ({
      id: category.code,
      names: category.names,
    })),
    Prisma.sql`"AlbionCategoryTranslation"`,
    Prisma.sql`"categoryCode"`,
    async (ids) =>
      (
        await tx.albionCategoryTranslation.findMany({
          where: { categoryCode: { in: ids } },
          select: { categoryCode: true, locale: true },
        })
      ).map((row) => [row.categoryCode, row.locale]),
    (keys) =>
      tx.albionCategoryTranslation.deleteMany({
        where: {
          OR: keys.map(([categoryCode, locale]) => ({ categoryCode, locale })),
        },
      }),
  );
  await translations(
    tx,
    catalog.skills.map((skill) => ({
      id: skill.uniqueName,
      names: skill.names,
    })),
    Prisma.sql`"AlbionSkillTranslation"`,
    Prisma.sql`"skillUniqueName"`,
    async (ids) =>
      (
        await tx.albionSkillTranslation.findMany({
          where: { skillUniqueName: { in: ids } },
          select: { skillUniqueName: true, locale: true },
        })
      ).map((row) => [row.skillUniqueName, row.locale]),
    (keys) =>
      tx.albionSkillTranslation.deleteMany({
        where: {
          OR: keys.map(([skillUniqueName, locale]) => ({
            skillUniqueName,
            locale,
          })),
        },
      }),
  );
  await translations(
    tx,
    catalog.items.map((item) => ({ id: item.uniqueName, names: item.names })),
    Prisma.sql`"AlbionItemTranslation"`,
    Prisma.sql`"itemUniqueName"`,
    async (ids) =>
      (
        await tx.albionItemTranslation.findMany({
          where: { itemUniqueName: { in: ids } },
          select: { itemUniqueName: true, locale: true },
        })
      ).map((row) => [row.itemUniqueName, row.locale]),
    (keys) =>
      tx.albionItemTranslation.deleteMany({
        where: {
          OR: keys.map(([itemUniqueName, locale]) => ({
            itemUniqueName,
            locale,
          })),
        },
      }),
  );

  const associations = catalog.items.flatMap((item) =>
    item.skills.map((skill: CatalogItemSkill) => ({
      ...skill,
      itemUniqueName: item.uniqueName,
    })),
  );
  await writeRows(
    tx,
    associations.map(
      (entry) =>
        Prisma.sql`(${entry.itemUniqueName},${entry.skillUniqueName},${entry.group},${entry.sortOrder})`,
    ),
    Prisma.sql`INSERT INTO "AlbionItemSkill" ("itemUniqueName","skillUniqueName","group","sortOrder")`,
    Prisma.sql`ON CONFLICT ("itemUniqueName","skillUniqueName","group") DO UPDATE SET "sortOrder"=EXCLUDED."sortOrder"`,
  );
  await reconcile(
    catalog.items.map((item) => item.uniqueName),
    associations.map(({ itemUniqueName, skillUniqueName, group }) => [
      itemUniqueName,
      skillUniqueName,
      group,
    ]),
    async (ids) =>
      (
        await tx.albionItemSkill.findMany({
          where: { itemUniqueName: { in: ids } },
          select: { itemUniqueName: true, skillUniqueName: true, group: true },
        })
      ).map((row) => [row.itemUniqueName, row.skillUniqueName, row.group]),
    (keys) =>
      tx.albionItemSkill.deleteMany({
        where: {
          OR: keys.map(([itemUniqueName, skillUniqueName, group]) => ({
            itemUniqueName,
            skillUniqueName,
            group,
          })),
        },
      }),
  );
}

async function report(
  tx: Transaction,
  catalog: NormalizedCatalog,
  status: ImportReport["status"],
): Promise<ImportReport> {
  const [availableItems, retiredItems, availableSkills, retiredSkills] =
    await Promise.all([
      tx.albionItem.count({ where: { isAvailable: true } }),
      tx.albionItem.count({ where: { isAvailable: false } }),
      tx.albionSkill.count({ where: { isAvailable: true } }),
      tx.albionSkill.count({ where: { isAvailable: false } }),
    ]);
  const diagnostics: Record<string, number> = {};
  for (const entry of catalog.diagnostics) {
    diagnostics[entry.code] = (diagnostics[entry.code] ?? 0) + entry.count;
  }
  return {
    status,
    revision: catalog.revision,
    files: catalog.files,
    counts: {
      availableItems,
      retiredItems,
      availableSkills,
      retiredSkills,
      categories: catalog.categories.length,
      slots: catalog.slots.length,
      translations: [
        ...catalog.items,
        ...catalog.skills,
        ...catalog.categories,
      ].reduce((count, item) => count + item.names.length, 0),
      associations: catalog.items.reduce(
        (count, item) => count + item.skills.length,
        0,
      ),
    },
    diagnostics,
  };
}

export async function persistCatalog(
  client: PrismaClient,
  catalog: NormalizedCatalog,
  expectedCurrentRevision: string | null,
): Promise<ImportReport> {
  if (!catalog.items.length) {
    throw new CatalogError("INVALID_SNAPSHOT", "No equippable objects");
  }
  try {
    return await client.$transaction(
      async (tx) => {
        const [lock] = await tx.$queryRaw<
          { acquired: boolean }[]
        >`SELECT pg_try_advisory_xact_lock(${LOCK_KEY}::bigint) AS acquired`;
        if (!lock?.acquired)
          throw new PersistenceError(
            "IMPORT_BUSY",
            "Another catalog import is active",
          );
        const status = await checkRevision(
          tx,
          catalog,
          expectedCurrentRevision,
        );
        if (status === "imported") {
          const releases = await tx.albionCatalogRelease.createManyAndReturn({
            data: catalog.files.map((file) => ({
              source: catalog.source,
              sourceRevision: catalog.revision,
              sourceFile: file.path,
              sha256: file.sha256,
            })),
          });
          const itemRelease = releases.find(
            (release) => release.sourceFile === "formatted/items.json",
          );
          const skillRelease = releases.find(
            (release) => release.sourceFile === "spells.json",
          );
          if (!itemRelease || !skillRelease)
            persistenceFailure("Incomplete provenance");
          await writeCategories(tx, catalog);
          await writeEntities(tx, catalog, itemRelease.id, skillRelease.id);
          await reconcileRelations(tx, catalog);
          await tx.albionItem.updateMany({
            where: {
              isAvailable: true,
              lastSeenReleaseId: { not: itemRelease.id },
            },
            data: { isAvailable: false },
          });
          await tx.albionSkill.updateMany({
            where: {
              isAvailable: true,
              lastSeenReleaseId: { not: skillRelease.id },
            },
            data: { isAvailable: false },
          });
        }
        return report(tx, catalog, status);
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
        maxWait: CONNECTION_WAIT_MS,
        timeout: TRANSACTION_TIMEOUT_MS,
      },
    );
  } catch (error) {
    if (error instanceof PersistenceError) throw error;
    persistenceFailure("Catalog transaction failed");
  }
}
