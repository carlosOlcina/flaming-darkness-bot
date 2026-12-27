import { describe, expect, it, vi } from "vitest";
import {
  downloadCatalog,
  REFERENCE_REVISION,
  SOURCE_PATHS,
  verifyRevisionOrder,
} from "../src/game-data/index.js";
import {
  fixtureDocuments,
  fixtureSnapshot,
  revisionA,
  revisionB,
} from "./fixtures/catalog.js";

describe("catalog source", () => {
  it("R3 downloads exactly four paths from one pinned revision", async () => {
    const documents = fixtureDocuments();
    const fetcher = vi.fn<typeof fetch>(async (url) => {
      const path = String(url).split(
        revisionA + "/",
      )[1] as keyof typeof documents;
      return new Response(JSON.stringify(documents[path]));
    });
    const result = await downloadCatalog(revisionA, fetcher);
    expect(result).toEqual(fixtureSnapshot());
    expect(fetcher.mock.calls.map(([url]) => url)).toEqual(
      SOURCE_PATHS.map(
        (path) =>
          "https://raw.githubusercontent.com/ao-data/ao-bin-dumps/" +
          revisionA +
          "/" +
          path,
      ),
    );
    await expect(downloadCatalog("main", fetcher)).rejects.toMatchObject({
      code: "SOURCE_ERROR",
    });
  });

  it("R4 accepts identical or descendant revisions and rejects other orders", async () => {
    const response = (status: string, base = revisionA, merge = revisionA) =>
      new Response(
        JSON.stringify({
          status,
          base_commit: { sha: base },
          merge_base_commit: { sha: merge },
        }),
      );
    const fetcher = vi.fn<typeof fetch>();
    await verifyRevisionOrder(revisionA, revisionA, fetcher);
    expect(fetcher).not.toHaveBeenCalled();
    fetcher.mockResolvedValueOnce(response("ahead"));
    await verifyRevisionOrder(revisionA, revisionB, fetcher);
    expect(fetcher.mock.calls[0][0]).toBe(
      "https://api.github.com/repos/ao-data/ao-bin-dumps/compare/" +
        revisionA +
        "..." +
        revisionB,
    );
    for (const status of ["behind", "diverged", "identical"]) {
      fetcher.mockResolvedValueOnce(response(status));
      await expect(
        verifyRevisionOrder(revisionA, revisionB, fetcher),
      ).rejects.toMatchObject({ code: "REVISION_CONFLICT" });
    }
    fetcher.mockResolvedValueOnce(response("ahead", revisionA, revisionB));
    await expect(
      verifyRevisionOrder(revisionA, revisionB, fetcher),
    ).rejects.toMatchObject({ code: "REVISION_CONFLICT" });
    fetcher.mockResolvedValueOnce(new Response("{}"));
    await expect(
      verifyRevisionOrder(revisionA, revisionB, fetcher),
    ).rejects.toMatchObject({ code: "SOURCE_ERROR" });
  });

  it("R6 rejects source failure and invalid reference hash", async () => {
    const fetcher = vi.fn<typeof fetch>(
      async () => new Response("{}", { status: 404 }),
    );
    await expect(downloadCatalog(revisionA, fetcher)).rejects.toMatchObject({
      code: "SOURCE_ERROR",
      message: expect.stringContaining("formatted/items.json"),
    });
    fetcher.mockResolvedValueOnce(new Response("{}"));
    await expect(
      downloadCatalog(REFERENCE_REVISION, fetcher),
    ).rejects.toMatchObject({ code: "INVALID_SNAPSHOT" });
  });
});
