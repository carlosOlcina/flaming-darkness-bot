import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["test/**/*.integration.ts"],
    testTimeout: 45_000,
    hookTimeout: 45_000,
  },
});
