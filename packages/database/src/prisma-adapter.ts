import { PrismaPg } from "@prisma/adapter-pg";
import { requireDatabaseUrl } from "./database-url.js";

const CONNECTION_TIMEOUT_MS = 5000;

export function createPrismaAdapter(
  value: string | undefined,
  schema?: string,
): PrismaPg {
  const connectionString = requireDatabaseUrl(value);
  if (schema === undefined) {
    return new PrismaPg({
      connectionString,
      connectionTimeoutMillis: CONNECTION_TIMEOUT_MS,
    });
  }
  if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(schema)) {
    throw new Error("Invalid PostgreSQL schema");
  }
  const url = new URL(connectionString);
  const options = url.searchParams.get("options");
  url.searchParams.set(
    "options",
    [options, '-c search_path="' + schema + '"'].filter(Boolean).join(" "),
  );
  return new PrismaPg(
    {
      connectionString: url.toString(),
      connectionTimeoutMillis: CONNECTION_TIMEOUT_MS,
    },
    { schema },
  );
}
