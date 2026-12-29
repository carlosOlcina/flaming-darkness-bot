import type {
  NormalizedCatalog,
  SourceFile,
} from "@flaming-darkness/albion-sdk/game-data";

export interface CliResult {
  message: string;
  exitCode: number;
}

export interface ImportReport {
  status: "imported" | "unchanged";
  revision: string;
  files: readonly Pick<SourceFile, "path" | "sha256">[];
  counts: {
    availableItems: number;
    retiredItems: number;
    availableSkills: number;
    retiredSkills: number;
    categories: number;
    slots: number;
    translations: number;
    associations: number;
  };
  diagnostics: Record<string, number>;
}

export type PersistenceErrorCode =
  "REVISION_CONFLICT" | "IMPORT_BUSY" | "PERSISTENCE_ERROR";

export class PersistenceError extends Error {
  constructor(
    public readonly code: PersistenceErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "PersistenceError";
  }
}

export interface CatalogConnection {
  persist(
    catalog: NormalizedCatalog,
    expectedCurrentRevision: string | null,
  ): Promise<ImportReport>;
  exportAssets(): Promise<AssetManifest>;
  close(): Promise<void>;
}

export interface AssetManifest {
  schemaVersion: 1;
  catalogSource: string;
  catalogRevision: string;
  items: string[];
  skills: string[];
}
