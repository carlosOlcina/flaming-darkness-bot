import { describe, expect, it } from "vitest";
import { assetKey, type AssetKind } from "../src/render/index.js";
import vectors from "./fixtures/asset-key-cases.json";

describe("asset key contract", () => {
  it("R10/R11 matches the shared key vectors exactly", () => {
    for (const { kind, id, key } of vectors) {
      if (key) expect(assetKey(kind as AssetKind, id)).toBe(key);
      else expect(() => assetKey(kind as AssetKind, id)).toThrow(TypeError);
    }
    expect(new Set(vectors.flatMap(({ key }) => (key ? [key] : []))).size).toBe(
      vectors.filter(({ key }) => key).length,
    );
  });
  it("R3 rejects malformed Unicode and overlong identities", () => {
    expect(() => assetKey("item", "\ud800")).toThrow(TypeError);
    expect(() => assetKey("item", "é".repeat(128))).toThrow(TypeError);
    expect(() => assetKey("item", "A".repeat(255))).not.toThrow();
    expect(() => assetKey("bad" as AssetKind, "a")).toThrow(TypeError);
  });
});
