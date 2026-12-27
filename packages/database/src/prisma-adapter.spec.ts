import { describe, expect, it, vi } from "vitest";
import { PrismaPg } from "@prisma/adapter-pg";
import { createPrismaAdapter } from "./prisma-adapter.js";

vi.mock("@prisma/adapter-pg", () => ({ PrismaPg: vi.fn(class {}) }));

describe("PostgreSQL adapter creation", () => {
  it("passes validated connection configuration to PrismaPg", () => {
    const url = "postgresql://test:test@localhost/example";
    expect(createPrismaAdapter(url)).toBeInstanceOf(PrismaPg);
    expect(PrismaPg).toHaveBeenCalledWith({
      connectionString: url,
      connectionTimeoutMillis: 5000,
    });
  });
  it("rejects invalid input before constructing the adapter", () => {
    vi.clearAllMocks();
    expect(() => createPrismaAdapter(undefined)).toThrow(
      "DATABASE_URL is required",
    );
    expect(() => createPrismaAdapter("invalid")).toThrow(
      "DATABASE_URL is invalid",
    );
    expect(PrismaPg).not.toHaveBeenCalled();
  });
  it("R13/R18 scopes Prisma and raw PostgreSQL writes to the explicit schema", () => {
    const url =
      "postgresql://test:test@localhost/example?options=-c%20statement_timeout%3D1000";
    createPrismaAdapter(url, "catalog_probe");
    const [config, adapterOptions] = vi.mocked(PrismaPg).mock.lastCall!;
    expect(
      new URL(
        (config as { connectionString: string }).connectionString,
      ).searchParams.get("options"),
    ).toBe('-c statement_timeout=1000 -c search_path="catalog_probe"');
    expect(adapterOptions).toEqual({ schema: "catalog_probe" });
    expect(() => createPrismaAdapter(url, "bad;schema")).toThrow(
      "Invalid PostgreSQL schema",
    );
  });
});
