import { describe, expect, it, vi } from "vitest";
import {
  CatalogError,
  normalizeCatalog,
  REFERENCE_REVISION,
} from "@flaming-darkness/albion-sdk/game-data";
import { run, type CliDependencies } from "../src/cli.js";
import { type ImportReport, PersistenceError } from "../src/types.js";
import {
  fixtureSnapshot,
  revisionA,
  revisionB,
} from "../../../packages/albion-sdk/test/fixtures/catalog.js";

const args = ["import", "--revision", revisionA];
const snapshot = fixtureSnapshot();
const catalog = normalizeCatalog(snapshot);
const report: ImportReport = {
  status: "imported",
  revision: revisionA,
  files: catalog.files,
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
  diagnostics: {},
};

function dependencies() {
  const persist = vi.fn(async () => report);
  const manifest = {
    schemaVersion: 1 as const,
    catalogSource: catalog.source,
    catalogRevision: revisionA,
    items: ["TEST"],
    skills: [],
  };
  const exportAssets = vi.fn(async () => manifest);
  const close = vi.fn(async () => undefined);
  const test = {
    databaseUrl: vi.fn(() => "postgresql://test:secret@localhost/example"),
    verifyRevisionOrder: vi.fn(async () => undefined),
    downloadCatalog: vi.fn(async () => snapshot),
    normalizeCatalog: vi.fn(() => catalog),
    connect: vi.fn(() => ({ persist, exportAssets, close })),
  } satisfies CliDependencies;
  return { test, persist, close, exportAssets, manifest };
}

describe("game-data-importer CLI", () => {
  it("asset R1/R2 exports only from the database, closes the client and sanitizes errors", async () => {
    const { test, close, exportAssets, manifest } = dependencies();
    expect(await run(["export-assets"], test)).toEqual({
      exitCode: 0,
      message: JSON.stringify(manifest),
    });
    expect(test.downloadCatalog).not.toHaveBeenCalled();
    expect(close).toHaveBeenCalledOnce();
    exportAssets.mockRejectedValueOnce(new Error("secret"));
    const failure = await run(["export-assets"], test);
    expect(failure.exitCode).toBe(5);
    expect(failure.message).not.toContain("secret");
    expect(JSON.parse(failure.message).status).toBe("error");
    expect(close).toHaveBeenCalledTimes(2);
    expect(
      (await run(["export-assets", "--revision", revisionA], test)).exitCode,
    ).toBe(1);
    expect(test.connect).toHaveBeenCalledTimes(2);
  });
  it("R2 displays equivalent default and explicit help without I/O", async () => {
    const { test } = dependencies();
    const result = await run([], test);
    expect(result).toEqual({
      message: expect.stringContaining("static Albion game data"),
      exitCode: 0,
    });
    for (const flag of ["-h", "--help"])
      expect(await run([flag], test)).toEqual(result);
    expect(result.message).toContain("--expected-current");
    expect(test.databaseUrl).not.toHaveBeenCalled();
    expect(test.downloadCatalog).not.toHaveBeenCalled();
    expect(test.connect).not.toHaveBeenCalled();
  });

  it("R1 runs explicit revision independently and forwards expected revision", async () => {
    const { test, persist, close } = dependencies();
    const result = await run(args, test);
    expect(JSON.parse(result.message)).toEqual(report);
    expect(result.exitCode).toBe(0);
    expect(test.verifyRevisionOrder).toHaveBeenCalledExactlyOnceWith(
      REFERENCE_REVISION,
      revisionA,
    );
    expect(test.downloadCatalog).toHaveBeenCalledExactlyOnceWith(revisionA);
    expect(persist).toHaveBeenCalledExactlyOnceWith(catalog, null);
    expect(close).toHaveBeenCalledOnce();

    await run([...args, "--expected-current", revisionB], test);
    expect(test.verifyRevisionOrder).toHaveBeenLastCalledWith(
      revisionB,
      revisionA,
    );
    expect(persist).toHaveBeenLastCalledWith(catalog, revisionB);
  });

  it("R21 rejects malformed arguments and emits structured errors", async () => {
    const { test } = dependencies();
    for (const invalid of [
      ["import"],
      ["import", "--revision", "main"],
      [...args, "--revision", revisionB],
      [...args, "--bad", revisionB],
      [...args, "--expected-current"],
      ["unknown"],
    ]) {
      const result = await run(invalid, test);
      expect(result.exitCode).toBe(1);
      expect(JSON.parse(result.message)).toMatchObject({
        status: "error",
        code: "INVALID_ARGUMENTS",
      });
    }
    expect(test.downloadCatalog).not.toHaveBeenCalled();
    expect(test.connect).not.toHaveBeenCalled();
  });

  it("R22 validates DATABASE_URL before download and closes initialized clients", async () => {
    const { test, close, persist } = dependencies();
    for (const value of ["", "invalid"]) {
      test.databaseUrl.mockReturnValueOnce(value);
      const result = await run(args, test);
      expect(result.exitCode).toBe(1);
      expect(JSON.parse(result.message).code).toBe("INVALID_CONFIGURATION");
    }
    expect(test.downloadCatalog).not.toHaveBeenCalled();
    expect(test.connect).not.toHaveBeenCalled();
    persist.mockRejectedValueOnce(
      new Error("postgresql://test:secret@localhost/example"),
    );
    const error = await run(args, test);
    expect(error.exitCode).toBe(5);
    expect(JSON.parse(error.message).code).toBe("PERSISTENCE_ERROR");
    expect(error.message).not.toContain("secret");
    expect(close).toHaveBeenCalledOnce();

    const successful = await run(args, test);
    expect(successful.exitCode).toBe(0);
    expect(close).toHaveBeenCalledTimes(2);
  });

  it("R4/R6/R15/R21 maps source, invalid data and revision conflict errors without persistence", async () => {
    const { test, persist, close } = dependencies();
    test.verifyRevisionOrder.mockRejectedValueOnce(
      new CatalogError("REVISION_CONFLICT", "Behind"),
    );
    test.downloadCatalog.mockRejectedValueOnce(
      new CatalogError("SOURCE_ERROR", "Offline"),
    );
    test.normalizeCatalog.mockImplementationOnce(() => {
      throw new CatalogError("INVALID_SNAPSHOT", "Malformed items.json");
    });
    for (const [exitCode, code] of [
      [4, "REVISION_CONFLICT"],
      [2, "SOURCE_ERROR"],
      [3, "INVALID_SNAPSHOT"],
    ]) {
      const result = await run(args, test);
      expect(result.exitCode).toBe(exitCode);
      expect(JSON.parse(result.message)).toMatchObject({
        status: "error",
        revision: revisionA,
        code,
      });
    }
    expect(test.connect).not.toHaveBeenCalled();
    persist.mockRejectedValueOnce(
      new PersistenceError("REVISION_CONFLICT", "Different hash"),
    );
    const result = await run(args, test);
    expect(result.exitCode).toBe(4);
    expect(JSON.parse(result.message).code).toBe("REVISION_CONFLICT");
    expect(close).toHaveBeenCalledOnce();
  });
});
