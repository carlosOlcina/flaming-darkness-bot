import {
  CatalogError,
  downloadCatalog,
  isRevision,
  normalizeCatalog,
  REFERENCE_REVISION,
  verifyRevisionOrder,
} from "@flaming-darkness/albion-sdk/game-data";
import {
  createPrismaAdapter,
  PrismaClient,
  requireDatabaseUrl,
} from "@flaming-darkness/database";
import { persistCatalog } from "./persist-catalog.js";
import { exportAssetManifest } from "./export-asset-manifest.js";
import {
  type CatalogConnection,
  type CliResult,
  PersistenceError,
} from "./types.js";

const HELP = [
  "Usage: game-data-importer [--help]",
  "Import static Albion game data independently of the backend.",
  "  import --revision <sha> [--expected-current <sha>]",
  "  export-assets",
  "  DATABASE_URL must identify a migrated PostgreSQL database.",
].join("\n");

type Arguments = {
  revision: string;
  expectedCurrentRevision: string | null;
};

export interface CliDependencies {
  databaseUrl(): string | undefined;
  verifyRevisionOrder: typeof verifyRevisionOrder;
  downloadCatalog: typeof downloadCatalog;
  normalizeCatalog: typeof normalizeCatalog;
  connect(databaseUrl: string): CatalogConnection;
}

const productionDependencies: CliDependencies = {
  databaseUrl: () => process.env.DATABASE_URL,
  verifyRevisionOrder,
  downloadCatalog,
  normalizeCatalog,
  connect(databaseUrl) {
    const client = new PrismaClient({
      adapter: createPrismaAdapter(
        databaseUrl,
        new URL(databaseUrl).searchParams.get("schema") ?? "public",
      ),
    });
    return {
      persist: (catalog, expected) => persistCatalog(client, catalog, expected),
      exportAssets: () => exportAssetManifest(client),
      close: () => client.$disconnect(),
    };
  },
};

function parseArguments(args: readonly string[]): Arguments {
  if (args[0] !== "import") throw new Error("Expected import command");
  const values = new Map<string, string>();
  for (let index = 1; index < args.length; index += 2) {
    const key = args[index];
    const value = args[index + 1];
    if (
      !["--revision", "--expected-current"].includes(key) ||
      values.has(key) ||
      !value ||
      !isRevision(value)
    ) {
      throw new Error("Invalid import option or revision");
    }
    values.set(key, value);
  }
  const revision = values.get("--revision");
  if (!revision) throw new Error("Missing required --revision");
  return {
    revision,
    expectedCurrentRevision: values.get("--expected-current") ?? null,
  };
}

function failure(
  code: string,
  exitCode: number,
  message: string,
  revision?: string,
): CliResult {
  return {
    message: JSON.stringify({ status: "error", code, revision, message }),
    exitCode,
  };
}

function catalogFailure(error: unknown, revision: string): CliResult {
  if (error instanceof CatalogError) {
    const exitCode =
      error.code === "SOURCE_ERROR"
        ? 2
        : error.code === "INVALID_SNAPSHOT"
          ? 3
          : 4;
    return failure(error.code, exitCode, error.message, revision);
  }
  return failure(
    "SOURCE_ERROR",
    2,
    "Catalog source processing failed",
    revision,
  );
}

export async function run(
  args: readonly string[],
  dependencies: CliDependencies = productionDependencies,
): Promise<CliResult> {
  if (
    !args.length ||
    (args.length === 1 && ["--help", "-h"].includes(args[0]))
  ) {
    return { message: HELP, exitCode: 0 };
  }

  const exportAssets = args[0] === "export-assets";
  let parsed: Arguments | undefined;
  try {
    if (exportAssets) {
      if (args.length !== 1) throw new Error("Invalid export option");
    } else {
      parsed = parseArguments(args);
    }
  } catch (error) {
    return failure("INVALID_ARGUMENTS", 1, (error as Error).message);
  }
  const revision = parsed?.revision;
  let databaseUrl: string;
  try {
    databaseUrl = requireDatabaseUrl(dependencies.databaseUrl());
    const schema = new URL(databaseUrl).searchParams.get("schema");
    if (schema !== null && !/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(schema))
      throw new Error("Invalid schema");
  } catch {
    return failure(
      "INVALID_CONFIGURATION",
      1,
      "DATABASE_URL must identify a PostgreSQL database",
      revision,
    );
  }

  let catalog;
  if (parsed) {
    try {
      await dependencies.verifyRevisionOrder(
        parsed.expectedCurrentRevision ?? REFERENCE_REVISION,
        parsed.revision,
      );
      catalog = dependencies.normalizeCatalog(
        await dependencies.downloadCatalog(parsed.revision),
      );
    } catch (error) {
      return catalogFailure(error, parsed.revision);
    }
  }

  let connection: CatalogConnection | undefined;
  let result: CliResult;
  try {
    connection = dependencies.connect(databaseUrl);
    const report =
      parsed && catalog
        ? await connection.persist(catalog, parsed.expectedCurrentRevision)
        : await connection.exportAssets();
    result = { message: JSON.stringify(report), exitCode: 0 };
  } catch (error) {
    if (
      error instanceof PersistenceError &&
      error.code !== "PERSISTENCE_ERROR"
    ) {
      result = failure(error.code, 4, error.message, revision);
    } else {
      result = failure(
        "PERSISTENCE_ERROR",
        5,
        "Catalog database operation failed",
        revision,
      );
    }
  } finally {
    if (connection) {
      try {
        await connection.close();
      } catch {
        result = failure(
          "PERSISTENCE_ERROR",
          5,
          "Unable to close catalog database connection",
          revision,
        );
      }
    }
  }
  return result;
}
