import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

if (process.env.TURBO_HASH) {
  const output = new URL(
    '../../../packages/database/dist/index.js',
    import.meta.url,
  );
  if (!existsSync(output)) {
    throw new Error('Database build output missing from Turbo task graph');
  }
} else {
  const pnpm = process.env.npm_execpath;
  if (!pnpm) {
    throw new Error('Run database preparation through pnpm');
  }
  const isScript = /\.[cm]?js$/i.test(pnpm);
  const result = spawnSync(
    isScript ? process.execPath : pnpm,
    [
      ...(isScript ? [pnpm] : []),
      '--filter',
      '@flaming-darkness/database',
      'build',
    ],
    {
      stdio: 'inherit',
    },
  );
  if (result.error) {
    throw result.error;
  }
  process.exitCode = result.status ?? 1;
}
