import { SOURCE_PATHS } from "@flaming-darkness/albion-sdk/game-data";
import type { Prisma } from "@flaming-darkness/database";
import { PersistenceError } from "./types.js";

type Transaction = Prisma.TransactionClient;

function persistenceFailure(message: string): never {
  throw new PersistenceError("PERSISTENCE_ERROR", message);
}

export function completeFiles(
  files: readonly { sourceFile: string }[],
): boolean {
  return (
    files.length === SOURCE_PATHS.length &&
    SOURCE_PATHS.every((path) => files.some((file) => file.sourceFile === path))
  );
}

export async function currentRevision(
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
