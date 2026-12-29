import { SOURCE, isRevision } from "@flaming-darkness/albion-sdk/game-data";
import { assetKey, type AssetKind } from "@flaming-darkness/albion-sdk/render";
import { Prisma, type PrismaClient } from "@flaming-darkness/database";
import { currentRevision } from "./catalog-revision.js";
import { PersistenceError, type AssetManifest } from "./types.js";

const MAX_MANIFEST_BYTES = 16 * 1024 * 1024;

function sortedIds(
  kind: AssetKind,
  entries: { uniqueName: string }[],
): string[] {
  const ids = entries.map(({ uniqueName }) => {
    assetKey(kind, uniqueName);
    return uniqueName;
  });
  return ids.sort((left, right) =>
    Buffer.compare(Buffer.from(left), Buffer.from(right)),
  );
}

export async function exportAssetManifest(
  client: PrismaClient,
): Promise<AssetManifest> {
  try {
    return await client.$transaction(
      async (tx) => {
        const revision = await currentRevision(tx, SOURCE);
        if (!revision || !isRevision(revision))
          throw new Error("Missing revision");
        const [items, skills] = await Promise.all([
          tx.albionItem.findMany({
            where: { isAvailable: true },
            select: { uniqueName: true },
          }),
          tx.albionSkill.findMany({
            where: { isAvailable: true },
            select: { uniqueName: true },
          }),
        ]);
        if (items.length === 0) throw new Error("Empty catalog");
        const manifest: AssetManifest = {
          schemaVersion: 1,
          catalogSource: SOURCE,
          catalogRevision: revision,
          items: sortedIds("item", items),
          skills: sortedIds("skill", skills),
        };
        if (
          Buffer.byteLength(JSON.stringify(manifest) + "\n") >
          MAX_MANIFEST_BYTES
        ) {
          throw new Error("Manifest is too large");
        }
        return manifest;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  } catch {
    throw new PersistenceError(
      "PERSISTENCE_ERROR",
      "Unable to export a consistent catalog",
    );
  }
}
