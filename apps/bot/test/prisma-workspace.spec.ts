import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { botDirectory, runPrisma } from './prisma-cli.js';

const schema = readFileSync(join(botDirectory, 'prisma/schema.prisma'), 'utf8');
const packageJson: unknown = JSON.parse(
  readFileSync(join(botDirectory, 'package.json'), 'utf8'),
);

const require = createRequire(import.meta.url);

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
  it('passes DATABASE_URL only to the backend development task in strict Turbo mode', () => {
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
        passThroughEnv: ['DATABASE_URL'],
      },
      environmentVariables: {
        passthrough: [expect.stringMatching(/^DATABASE_URL=/)],
      },
    });
    const webTask = plan.tasks.find((task) => task.taskId === 'web#dev');
    expect(webTask).toMatchObject({
      resolvedTaskDefinition: { cache: false, persistent: true },
    });
    expect(JSON.stringify(webTask?.environmentVariables)).not.toContain(
      'DATABASE_URL',
    );
    expect(
      JSON.stringify(plan.globalCacheInputs.environmentVariables),
    ).not.toContain('DATABASE_URL');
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

  it('configures PostgreSQL and a versionable migrations directory with no business models', () => {
    expect(runPrisma(['validate'])).toContain('is valid');
    expect(schema).toMatch(/provider\s*=\s*"postgresql"/);
    expect(schema).not.toMatch(/^model\s/m);
    expect(
      readFileSync(join(botDirectory, 'prisma.config.ts'), 'utf8'),
    ).toContain("path: './prisma/migrations'");
    expect(existsSync(join(botDirectory, 'prisma/migrations/.gitkeep'))).toBe(
      true,
    );
  }, 30000);

  it('exposes the Prisma migrate dev command', () => {
    expect(packageJson).toMatchObject({
      scripts: {
        'prisma:migrate:dev': 'prisma migrate dev',
        'prisma:migrate:deploy': 'prisma migrate deploy',
        'prisma:migrate:status': 'prisma migrate status',
      },
    });
    expect(runPrisma(['migrate', 'dev', '--help'])).toContain('--name');
  }, 30000);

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
