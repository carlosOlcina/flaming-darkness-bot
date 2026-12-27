import { createHash } from "node:crypto";

export const SOURCE = "https://github.com/ao-data/ao-bin-dumps";
export const REFERENCE_REVISION = "d277a5cf8a76535f1dccadbf35b36350ae2665aa";
export const REFERENCE_HASHES = {
  "formatted/items.json":
    "06f2b8845f2a72683feb5c7c7229a2c7a6a57eefa71ba7af80d3a4d9b320fdcb",
  "items.json":
    "9b6346d1ed5cc9be2dde9af54cb47ade1d94dd9efeaafb099cdf38e5a185b956",
  "spells.json":
    "0ca66d6feb5bf8bee9adfb7b032998e4b1a868d1b1c5f4c3f3a62d5fb229a0ca",
  "localization.json":
    "6be23525d2ebacb4bd817295a5be301351b5433567511e62a99e13d4a94c462d",
} as const;
export type SourceFilePath = keyof typeof REFERENCE_HASHES;
export const SOURCE_PATHS = Object.keys(REFERENCE_HASHES) as SourceFilePath[];

export interface SourceFile {
  path: SourceFilePath;
  sha256: string;
  bytes: Uint8Array;
}

export interface SourceSnapshot {
  source: string;
  revision: string;
  files: readonly SourceFile[];
}

export type SupportedLocale = "EN-US" | "ES-ES";

export interface LocalizedName {
  locale: SupportedLocale;
  name: string;
}

export interface CatalogCategory {
  code: string;
  parentCode: string | null;
  sortOrder: number | null;
  names: readonly LocalizedName[];
}

export interface CatalogSkill {
  uniqueName: string;
  names: readonly LocalizedName[];
}

export interface CatalogItemSkill {
  skillUniqueName: string;
  group: "active:1" | "active:2" | "active:3" | "passive" | "consume";
  sortOrder: number | null;
}

export interface CatalogItem {
  uniqueName: string;
  categoryCode: string | null;
  slotCode: string;
  tier: number | null;
  enchantmentLevel: number | null;
  names: readonly LocalizedName[];
  skills: readonly CatalogItemSkill[];
}

export interface CatalogDiagnostic {
  code: string;
  entity: string;
  path: SourceFilePath;
  count: number;
}

export interface NormalizedCatalog {
  source: string;
  revision: string;
  files: readonly Pick<SourceFile, "path" | "sha256">[];
  categories: readonly CatalogCategory[];
  slots: readonly string[];
  items: readonly CatalogItem[];
  skills: readonly CatalogSkill[];
  diagnostics: readonly CatalogDiagnostic[];
}

export type CatalogErrorCode =
  "INVALID_SNAPSHOT" | "SOURCE_ERROR" | "REVISION_CONFLICT";

export class CatalogError extends Error {
  constructor(
    public readonly code: CatalogErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "CatalogError";
  }
}

export function isRevision(value: string) {
  return /^[a-f0-9]{40}$/.test(value);
}

export function sha256(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}
