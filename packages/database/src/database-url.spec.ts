import { requireDatabaseUrl } from "./database-url.js";

describe("requireDatabaseUrl", () => {
  it.each([
    "postgresql://user:password@db.example/app?sslmode=require",
    "postgres://localhost/app",
  ])("preserves a PostgreSQL connection URL", (url) => {
    expect(requireDatabaseUrl(url)).toBe(url);
  });

  it.each([undefined, "", "  "])("rejects missing database URLs", (value) => {
    expect(() => requireDatabaseUrl(value)).toThrow("DATABASE_URL is required");
  });

  it.each([
    "not a URL",
    "mysql://user:secret@localhost/app",
    "postgresql:///app",
    "postgresql://user:secret@localhost/",
    "postgresql://localhost/%zz",
  ])(
    "rejects malformed database URLs without exposing credentials",
    (value) => {
      expect(() => requireDatabaseUrl(value)).toThrow(
        /^DATABASE_URL is invalid$/,
      );
    },
  );
});
