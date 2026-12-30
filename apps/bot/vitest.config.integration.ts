import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    root: './',
    include: ['test/prisma.integration.ts', 'test/guild-domain.integration.ts'],
    testTimeout: 120000,
  },
});
