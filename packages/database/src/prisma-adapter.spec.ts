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
});
