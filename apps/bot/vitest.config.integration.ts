import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    root: './',
    include: [
      'test/prisma.integration.ts',
      'test/guild-domain.integration.ts',
      'test/auth.integration.ts',
      'test/composition.integration.ts',
    ],
    testTimeout: 120000,
    hookTimeout: 120000,
    fileParallelism: false,
  },
});
