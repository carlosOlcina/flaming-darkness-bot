import { z } from "zod";
import {
  CatalogError,
  isRevision,
  REFERENCE_HASHES,
  REFERENCE_REVISION,
  sha256,
  SOURCE,
  SOURCE_PATHS,
  type SourceSnapshot,
} from "./types.js";

const RAW_ORIGIN = "https://raw.githubusercontent.com";
const API_ORIGIN = "https://api.github.com";
const TIMEOUT_MS = 60_000;
const comparisonSchema = z.object({
  status: z.enum(["ahead", "behind", "diverged", "identical"]),
  base_commit: z.object({ sha: z.string() }),
  merge_base_commit: z.object({ sha: z.string() }),
});

function requireRevision(value: string) {
  if (!isRevision(value)) {
    throw new CatalogError("SOURCE_ERROR", "Invalid Git revision");
  }
}

async function request(
  url: string,
  fetcher: typeof fetch,
  read: (response: Response) => Promise<Uint8Array>,
): Promise<Uint8Array> {
  try {
    const response = await fetcher(url, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
      redirect: "error",
      headers: { Accept: "application/json" },
    });
    if (!response.ok) {
      throw new Error("Unsuccessful HTTP response");
    }
    return await read(response);
  } catch {
    const pathname = new URL(url).pathname;
    throw new CatalogError("SOURCE_ERROR", "Unable to read source " + pathname);
  }
}

function bytes(response: Response) {
  return response.arrayBuffer().then((buffer) => new Uint8Array(buffer));
}

export async function verifyRevisionOrder(
  baseRevision: string,
  revision: string,
  fetcher: typeof fetch = globalThis.fetch,
): Promise<void> {
  requireRevision(baseRevision);
  requireRevision(revision);
  if (baseRevision === revision) return;
  const url =
    API_ORIGIN +
    "/repos/ao-data/ao-bin-dumps/compare/" +
    baseRevision +
    "..." +
    revision;
  const result = await request(url, fetcher, bytes);
  let comparison: z.infer<typeof comparisonSchema>;
  try {
    comparison = comparisonSchema.parse(
      JSON.parse(
        new TextDecoder("utf-8", {
          fatal: true,
        }).decode(result),
      ),
    );
  } catch {
    throw new CatalogError("SOURCE_ERROR", "Invalid Git comparison response");
  }
  if (
    comparison.status !== "ahead" ||
    comparison.base_commit.sha !== baseRevision ||
    comparison.merge_base_commit.sha !== baseRevision
  ) {
    throw new CatalogError(
      "REVISION_CONFLICT",
      "Requested revision does not advance the expected revision",
    );
  }
}

export async function downloadCatalog(
  revision: string,
  fetcher: typeof fetch = globalThis.fetch,
): Promise<SourceSnapshot> {
  requireRevision(revision);
  const files = [];
  for (const path of SOURCE_PATHS) {
    const url = RAW_ORIGIN + "/ao-data/ao-bin-dumps/" + revision + "/" + path;
    const raw = await request(url, fetcher, bytes);
    const hash = sha256(raw);
    if (revision === REFERENCE_REVISION && hash !== REFERENCE_HASHES[path]) {
      throw new CatalogError(
        "INVALID_SNAPSHOT",
        "Unexpected reference hash for " + path,
      );
    }
    files.push({ path, sha256: hash, bytes: raw });
  }
  return { source: SOURCE, revision, files };
}
