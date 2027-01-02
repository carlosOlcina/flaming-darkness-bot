import { execFileSync } from 'node:child_process';
import {
  existsSync,
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { botDirectory, databaseDirectory, runPrisma } from './prisma-cli.js';

const schema = readFileSync(
  join(databaseDirectory, 'prisma/schema.prisma'),
  'utf8',
);
const packageJson: unknown = JSON.parse(
  readFileSync(join(botDirectory, 'package.json'), 'utf8'),
);

const require = createRequire(import.meta.url);

function runBotGenerate(workspaceRoot: string, args: string[]): string {
  const pnpm = process.env.npm_execpath;
  if (!pnpm) throw new Error('Tests require pnpm');
  const isScript = /\.[cm]?js$/i.test(pnpm);
  return execFileSync(
    isScript ? process.execPath : pnpm,
    [
      ...(isScript ? [pnpm] : []),
      '--filter',
      'bot',
      'prisma:generate',
      ...args,
    ],
    {
      cwd: workspaceRoot,
      env: { ...process.env, DATABASE_URL: '' },
      encoding: 'utf8',
      timeout: 45_000,
    },
  );
}

interface TurboDevPlan {
  envMode: string;
  globalCacheInputs: { environmentVariables: unknown };
  tasks: {
    taskId: string;
    environmentVariables: unknown;
    resolvedTaskDefinition: unknown;
  }[];
}

describe('Prisma workspace', () => {
  it('R19 and discord-oauth-access-control R31, R32 forward private configuration only to bot development', () => {
    const workspaceRoot = join(botDirectory, '../..');
    const workspacePackage: unknown = JSON.parse(
      readFileSync(join(workspaceRoot, 'package.json'), 'utf8'),
    );
    expect(workspacePackage).toMatchObject({
      scripts: { dev: 'turbo run dev' },
    });
    const output = execFileSync(
      process.execPath,
      [require.resolve('turbo'), 'run', 'dev', '--dry=json'],
      {
        cwd: workspaceRoot,
        env: {
          ...process.env,
          DATABASE_URL: 'postgresql://test:test@localhost/example',
          NODE_ENV: 'development',
          DISCORD_MODE: 'mock',
          DISCORD_GUILD_ID: '123456789012345678',
          DISCORD_ADMIN_ROLE_ID: '123456789012345679',
          DISCORD_BOT_TOKEN: 'synthetic-turbo-token',
          DISCORD_CLIENT_ID: '123456789012345680',
          DISCORD_CLIENT_SECRET: 'synthetic-turbo-oauth-secret',
          WEB_ORIGIN: 'http://127.0.0.1:5173',
        },
        encoding: 'utf8',
        timeout: 30000,
      },
    );
    const plan = JSON.parse(output) as TurboDevPlan;
    expect(plan.envMode).toBe('strict');
    expect(plan.tasks.find((task) => task.taskId === 'bot#dev')).toMatchObject({
      resolvedTaskDefinition: {
        cache: false,
        persistent: true,
        passThroughEnv: expect.arrayContaining([
          'DATABASE_URL',
          'DISCORD_MODE',
          'DISCORD_GUILD_ID',
          'DISCORD_ADMIN_ROLE_ID',
          'DISCORD_BOT_TOKEN',
          'DISCORD_CLIENT_ID',
          'DISCORD_CLIENT_SECRET',
          'WEB_ORIGIN',
          'NODE_ENV',
        ]),
      },
      environmentVariables: {
        passthrough: expect.arrayContaining([
          expect.stringMatching(/^DATABASE_URL=/),
          expect.stringMatching(/^DISCORD_MODE=/),
          expect.stringMatching(/^DISCORD_GUILD_ID=/),
          expect.stringMatching(/^DISCORD_ADMIN_ROLE_ID=/),
          expect.stringMatching(/^DISCORD_BOT_TOKEN=/),
          expect.stringMatching(/^DISCORD_CLIENT_ID=/),
          expect.stringMatching(/^DISCORD_CLIENT_SECRET=/),
          expect.stringMatching(/^WEB_ORIGIN=/),
          expect.stringMatching(/^NODE_ENV=/),
        ]),
      },
    });
    const webTask = plan.tasks.find((task) => task.taskId === 'web#dev');
    expect(webTask).toMatchObject({
      resolvedTaskDefinition: { cache: false, persistent: true },
    });
    for (const name of [
      'DATABASE_URL',
      'DISCORD_MODE',
      'DISCORD_GUILD_ID',
      'DISCORD_ADMIN_ROLE_ID',
      'DISCORD_BOT_TOKEN',
      'DISCORD_CLIENT_ID',
      'DISCORD_CLIENT_SECRET',
      'WEB_ORIGIN',
    ]) {
      for (const task of plan.tasks.filter(
        (item) => item.taskId !== 'bot#dev',
      )) {
        expect(JSON.stringify(task.environmentVariables)).not.toContain(name);
      }
      expect(
        JSON.stringify(plan.globalCacheInputs.environmentVariables),
      ).not.toContain(name);
    }
    expect(output).not.toContain('synthetic-turbo-token');
    expect(output).not.toContain('synthetic-turbo-oauth-secret');
  }, 30000);

  it('generates the client without database credentials', () => {
    const directory = mkdtempSync(join(tmpdir(), 'prisma-generate-'));
    try {
      const schemaPath = join(directory, 'schema.prisma');
      writeFileSync(
        schemaPath,
        schema.replace('../src/generated/prisma', './generated'),
      );
      expect(runPrisma(['generate', '--schema', schemaPath])).toContain(
        'Generated Prisma Client',
      );
      const client = readFileSync(
        join(directory, 'generated/client.ts'),
        'utf8',
      );
      expect(client).toContain('export const PrismaClient');
      expect(client).toContain('import.meta.url');
      expect(client).toContain('./internal/class.js');
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  }, 30000);

  it('configures PostgreSQL and the versioned Albion catalog models (R2, R3, R4, R8)', () => {
    expect(runPrisma(['validate'])).toContain('is valid');
    expect(schema).toMatch(/provider\s*=\s*"postgresql"/);
    expect(
      schema
        .match(/^model \w+/gm)
        ?.filter((model) => /^model (Albion|EquipmentSlot)/.test(model)),
    ).toEqual([
      'model AlbionCatalogRelease',
      'model AlbionCategory',
      'model AlbionCategoryTranslation',
      'model EquipmentSlot',
      'model AlbionItem',
      'model AlbionItemTranslation',
      'model AlbionSkill',
      'model AlbionSkillTranslation',
      'model AlbionItemSkill',
    ]);
    expect(existsSync(join(botDirectory, 'prisma'))).toBe(false);
    expect(
      JSON.parse(readFileSync(join(databaseDirectory, 'package.json'), 'utf8')),
    ).toMatchObject({
      dependencies: {
        '@prisma/client': '7.10.1',
        '@prisma/adapter-pg': '7.10.1',
      },
    });
    expect(
      readFileSync(join(databaseDirectory, 'prisma.config.ts'), 'utf8'),
    ).toMatch(/path:\s*['"]\.\/prisma\/migrations['"]/);
    expect(
      existsSync(
        join(
          databaseDirectory,
          'prisma/migrations/20261223000000_albion_catalog/migration.sql',
        ),
      ),
    ).toBe(true);
  }, 30000);

  it('exposes the Prisma migrate dev command', () => {
    expect(packageJson).toMatchObject({
      scripts: {
        'prisma:migrate:dev':
          'pnpm --filter @flaming-darkness/database prisma:migrate:dev',
        'prisma:migrate:deploy':
          'pnpm --filter @flaming-darkness/database prisma:migrate:deploy',
        'prisma:migrate:status':
          'pnpm --filter @flaming-darkness/database prisma:migrate:status',
        'prisma:generate':
          'pnpm --filter @flaming-darkness/database prisma:generate',
        'prisma:validate':
          'pnpm --filter @flaming-darkness/database prisma:validate',
      },
    });
    expect(runPrisma(['migrate', 'dev', '--help'])).toContain('--name');
  }, 30000);

  it('forwards --help to Prisma without generating or compiling', () => {
    const help = runBotGenerate(join(botDirectory, '../..'), ['--help']);
    expect(help).toContain('--schema');
    expect(help).toContain('--generator');
    expect(help).not.toContain('Generated Prisma Client');
    expect(help).not.toContain('tsc: The TypeScript Compiler');
  }, 50_000);

  it('forwards generation flags and compiles a fresh client in an isolated workspace', () => {
    const directory = mkdtempSync(
      join(databaseDirectory, 'node_modules/.prisma-wrapper-'),
    );
    try {
      const fixtureDatabase = join(directory, 'packages/database');
      const fixtureBot = join(directory, 'apps/bot');
      mkdirSync(fixtureDatabase, { recursive: true });
      mkdirSync(fixtureBot, { recursive: true });
      copyFileSync(
        join(botDirectory, 'package.json'),
        join(fixtureBot, 'package.json'),
      );
      writeFileSync(
        join(directory, 'package.json'),
        JSON.stringify({ name: 'prisma-wrapper-fixture', private: true }),
      );
      writeFileSync(
        join(directory, 'pnpm-workspace.yaml'),
        'packages:\n  - apps/*\n  - packages/*\n',
      );

      for (const path of [
        'package.json',
        'tsconfig.json',
        'prisma.config.ts',
        'prisma/schema.prisma',
        'scripts/generate.mjs',
        'src/index.ts',
        'src/database-url.ts',
        'src/prisma-adapter.ts',
      ]) {
        const destination = join(fixtureDatabase, path);
        mkdirSync(dirname(destination), { recursive: true });
        copyFileSync(join(databaseDirectory, path), destination);
      }
      const output = runBotGenerate(directory, [
        '--schema',
        'prisma/schema.prisma',
        '--generator',
        'client',
      ]);
      expect(output).toContain('Generated Prisma Client');
      expect(
        readFileSync(join(fixtureDatabase, 'dist/index.js'), 'utf8'),
      ).toContain('PrismaClient');
      expect(
        readFileSync(join(fixtureDatabase, 'dist/index.d.ts'), 'utf8'),
      ).toContain('createPrismaAdapter');
      expect(
        existsSync(join(fixtureDatabase, 'dist/generated/prisma/client.js')),
      ).toBe(true);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  }, 50_000);

  it('exports the compiled client and adapter from its public package', async () => {
    const database = await import('@flaming-darkness/database');
    expect(typeof database.PrismaClient).toBe('function');
    expect(typeof database.createPrismaAdapter).toBe('function');
    expect(database.Prisma).toBeDefined();
    expect(database.requireDatabaseUrl('postgresql://localhost/app')).toBe(
      'postgresql://localhost/app',
    );
  });

  it('loads an isolated env file without overriding the process environment', () => {
    const directory = mkdtempSync(join(tmpdir(), 'database-env-'));
    try {
      const fixture = join(directory, '.env');
      writeFileSync(fixture, 'DATABASE_URL=postgresql://localhost/fixture\n');
      const script = [
        "import { loadDatabaseEnvironment } from './prisma.config.ts';",
        'delete process.env.DATABASE_URL;',
        'loadDatabaseEnvironment(process.argv[1]);',
        'console.log(process.env.DATABASE_URL);',
        "process.env.DATABASE_URL = 'postgresql://localhost/exported';",
        'loadDatabaseEnvironment(process.argv[1]);',
        'console.log(process.env.DATABASE_URL);',
      ].join('\n');
      const output = execFileSync(
        process.execPath,
        [
          '--experimental-strip-types',
          '--input-type=module',
          '-e',
          script,
          fixture,
        ],
        {
          cwd: databaseDirectory,
          encoding: 'utf8',
          timeout: 30_000,
        },
      );
      expect(output.trim().split(/\r?\n/)).toEqual([
        'postgresql://localhost/fixture',
        'postgresql://localhost/exported',
      ]);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  }, 35_000);

  it('prepares database and contracts directly and reuses their Turbo build outputs', () => {
    const directory = mkdtempSync(join(tmpdir(), 'database-prepare-'));
    try {
      const fixture = join(directory, 'pnpm.mjs');
      writeFileSync(
        fixture,
        'console.log(JSON.stringify(process.argv.slice(2)))',
      );
      const runner = join(botDirectory, 'scripts/prepare-database.mjs');
      const directEnv: NodeJS.ProcessEnv = Object.fromEntries(
        Object.entries(process.env).filter(
          ([key]) => !/^(npm_execpath|turbo_hash)$/i.test(key),
        ),
      );
      directEnv.npm_execpath = fixture;
      const direct = execFileSync(process.execPath, [runner], {
        env: directEnv,
        encoding: 'utf8',
      });
      expect(
        direct
          .trim()
          .split(/\r?\n/)
          .map((line) => JSON.parse(line) as string[]),
      ).toEqual([
        ['--filter', '@flaming-darkness/database', 'build'],
        ['--filter', '@flaming-darkness/contracts', 'build'],
      ]);
      const turbo = execFileSync(process.execPath, [runner], {
        env: { ...directEnv, TURBO_HASH: 'test-hash' },
        encoding: 'utf8',
      });
      expect(turbo).toBe('');
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it('provides private database environment placeholders', () => {
    const envExample = readFileSync(join(botDirectory, '.env.example'), 'utf8');
    expect(envExample).toMatch(/^DATABASE_URL=\s*$/m);
    expect(envExample).toMatch(/^TEST_DATABASE_URL=\s*$/m);
    const gitignore = readFileSync(
      join(botDirectory, '../../.gitignore'),
      'utf8',
    );
    expect(gitignore).toMatch(/^\.env$/m);
    expect(gitignore).toMatch(/^\.env\.\*$/m);
    expect(gitignore).toMatch(/^!\.env\.example$/m);
  });
});
