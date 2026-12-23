import { PrismaPg } from "@prisma/adapter-pg";
import { requireDatabaseUrl } from "./database-url.js";

const CONNECTION_TIMEOUT_MS = 5000;

export function createPrismaAdapter(value: string | undefined): PrismaPg {
  return new PrismaPg({
    connectionString: requireDatabaseUrl(value),
    connectionTimeoutMillis: CONNECTION_TIMEOUT_MS,
  });
}
