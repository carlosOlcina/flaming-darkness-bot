import { config } from "dotenv";
import { defineConfig } from "prisma/config";
import { fileURLToPath } from "node:url";

export function loadDatabaseEnvironment(path: string): void {
  config({ path, override: false, quiet: true });
}

loadDatabaseEnvironment(
  fileURLToPath(new URL("../../apps/bot/.env", import.meta.url)),
);

export default defineConfig({
  schema: "./prisma/schema.prisma",
  migrations: {
    path: "./prisma/migrations",
  },
  datasource: {
    url: process.env.DATABASE_URL,
  },
});
