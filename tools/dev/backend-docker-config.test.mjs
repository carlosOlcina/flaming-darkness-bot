import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const root = new URL("../../", import.meta.url);
const read = (path) =>
  readFileSync(new URL(path, root), "utf8").replace(/\r\n/g, "\n");
const manifest = (path) => JSON.parse(read(path));
const dockerfile = read("apps/bot/Dockerfile");
const entrypoint = read("apps/bot/scripts/docker-entrypoint.sh");
const ignore = read(".dockerignore");
const project = manifest("package.json");
const database = manifest("packages/database/package.json");
const contracts = manifest("packages/contracts/package.json");
const bot = manifest("apps/bot/package.json");
const lockfile = read("pnpm-lock.yaml");

test("R1: uses exact base image and locked project dependencies", () => {
  assert.match(
    dockerfile,
    /^FROM node:24\.\d+\.\d+-bookworm-slim@sha256:[a-f0-9]{64} AS base$/m,
  );
  assert.ok(
    dockerfile.includes(`npm install --global ${project.packageManager}`),
  );
  assert.match(
    dockerfile,
    /COPY package\.json pnpm-lock\.yaml pnpm-workspace\.yaml \.npmrc/,
  );
  assert.match(dockerfile, /pnpm --filter bot\.\.\. install --frozen-lockfile/);
  assert.match(
    dockerfile,
    /pnpm --filter bot\.\.\. install --prod --frozen-lockfile/,
  );
  assert.match(dockerfile, /RUN pnpm --filter bot build/);
});

test("R2, R3: runtime copies only its required compiled workspace and production dependencies", () => {
  assert.equal(bot.dependencies[database.name], "workspace:*");
  assert.equal(bot.dependencies[contracts.name], "workspace:*");
  assert.equal(database.dependencies.prisma, "7.10.1");
  assert.equal(database.devDependencies.prisma, undefined);
  const importer =
    lockfile.split("  packages/database:\n")[1]?.split("\n  packages/")[0] ??
    "";
  const production = importer.split("    devDependencies:")[0];
  assert.match(production, /prisma:\s+specifier: 7\.10\.1\s+version: 7\.10\.1/);

  const runtime = dockerfile.split("FROM base AS runtime")[1];
  assert.ok(runtime);
  const copied = runtime
    .split(/\r?\n/)
    .filter((line) => line.startsWith("COPY "));
  const paths = [
    "node_modules ./node_modules",
    "apps/bot/node_modules ./apps/bot/node_modules",
    "packages/database/node_modules ./packages/database/node_modules",
    "packages/contracts/node_modules ./packages/contracts/node_modules",
    "apps/bot/package.json ./apps/bot/package.json",
    "apps/bot/dist ./apps/bot/dist",
    "packages/database/package.json ./packages/database/package.json",
    "packages/database/dist ./packages/database/dist",
    "packages/contracts/package.json ./packages/contracts/package.json",
    "packages/contracts/dist ./packages/contracts/dist",
    "packages/database/prisma.config.ts ./packages/database/prisma.config.ts",
    "packages/database/prisma ./packages/database/prisma",
    "apps/bot/scripts/docker-entrypoint.sh /usr/local/bin/backend-entrypoint",
  ];
  assert.equal(copied.length, paths.length);
  for (const path of paths)
    assert.ok(
      copied.some((line) => line.endsWith(path)),
      path,
    );
  assert.doesNotMatch(
    runtime,
    /apps\/web|tools\/|COPY \. |COPY --from=build \/workspace\s/,
  );
  assert.match(dockerfile, /rebuild @prisma\/engines prisma/);
  assert.match(
    dockerfile,
    /^COPY packages\/contracts\/package\.json packages\/contracts\/package\.json$/m,
  );
  assert.match(
    dockerfile,
    /^COPY packages\/contracts\/ packages\/contracts\/$/m,
  );
});

test("R4, R5: Docker context excludes local environment and generated artifacts", () => {
  const patterns = new Set(ignore.split(/\r?\n/));
  for (const pattern of [
    ".env",
    ".env.*",
    "**/.env",
    "**/.env.*",
    "**/*.local",
    ".aws",
    "**/.aws",
    "**/.ssh",
    "**/.netrc",
    "**/*.pem",
    "**/*.key",
    "**/*.p12",
    "**/*.pfx",
    ".git",
    "**/.git",
    "**/node_modules",
    "**/dist",
    "**/dist-ssr",
    "**/*.tsbuildinfo",
    "**/.turbo",
    "**/.cache",
    "**/coverage",
    "**/*.log",
    "packages/database/src/generated/prisma",
    "tools/asset-importer/target",
    "**/catalog-assets.json",
  ])
    assert.ok(patterns.has(pattern), `Missing exclusion: ${pattern}`);
  assert.doesNotMatch(ignore, /^!/m);
  assert.doesNotMatch(
    dockerfile,
    /\b(?:DATABASE_URL|TEST_DATABASE_URL|DISCORD_CLIENT_SECRET|DISCORD_BOT_TOKEN|DISCORD_CLIENT_ID|DISCORD_ADMIN_ROLE_ID|WEB_ORIGIN|ASSET_S3_SECRET_ACCESS_KEY)\b/,
  );
});

test("discord-bot-foundation R14, R17, R18: runtime defaults to production without a Discord token", () => {
  assert.match(dockerfile, /^ENV NODE_ENV=production$/m);
  assert.doesNotMatch(dockerfile, /\bDISCORD_BOT_TOKEN\b/);
  assert.match(read("apps/bot/.env.example"), /^DISCORD_BOT_TOKEN=$/m);
  assert.match(read("apps/bot/README.md"), /--env DISCORD_BOT_TOKEN/);
});

test("discord-oauth-access-control R1, R31, R32, R34: OAuth configuration is supplied at runtime without embedding secrets", () => {
  const example = read("apps/bot/.env.example");
  assert.match(example, /^DISCORD_ADMIN_ROLE_ID=123456789012345679$/m);
  assert.match(example, /^DISCORD_CLIENT_ID=$/m);
  assert.match(example, /^DISCORD_CLIENT_SECRET=$/m);
  assert.match(example, /^WEB_ORIGIN=http:\/\/127\.0\.0\.1:5173$/m);
  for (const name of [
    "DISCORD_ADMIN_ROLE_ID",
    "DISCORD_CLIENT_ID",
    "DISCORD_CLIENT_SECRET",
    "WEB_ORIGIN",
  ]) {
    assert.ok(read("apps/bot/README.md").includes(`--env ${name}`));
    assert.ok(read("README.md").includes(`--env ${name}`));
    assert.doesNotMatch(dockerfile, new RegExp(`\\b${name}\\b`));
  }
});

test("R6, R7, R11, R13, R16, R17: waits for successful migrate deploy before executing server", () => {
  assert.match(dockerfile, /^USER node$/m);
  assert.match(dockerfile, /^WORKDIR \/workspace\/apps\/bot$/m);
  assert.match(
    dockerfile,
    /^ENTRYPOINT \["\/usr\/local\/bin\/backend-entrypoint"\]$/m,
  );
  assert.match(dockerfile, /^CMD \["node", "dist\/main\.js"\]$/m);
  assert.match(entrypoint, /^#!\/bin\/sh\r?\nset -eu/m);
  const validate = entrypoint.indexOf(
    "requireDatabaseUrl(process.env.DATABASE_URL)",
  );
  const migrate = entrypoint.indexOf(
    "node node_modules/prisma/build/index.js migrate deploy --config prisma.config.ts",
  );
  const fail = entrypoint.indexOf('exit "$status"');
  const start = entrypoint.indexOf('exec "$@"');
  assert.ok(
    validate >= 0 && validate < migrate && migrate < fail && fail < start,
  );
  assert.match(
    entrypoint,
    /if node node_modules\/prisma\/build\/index\.js migrate deploy --config prisma\.config\.ts; then[\s\S]+else[\s\S]+exit "\$status"\r?\nfi/,
  );
  assert.match(entrypoint, /unset PRISMA_SCHEMA_DISABLE_ADVISORY_LOCK/);
  assert.doesNotMatch(
    entrypoint,
    /importer|migrate reset|migrate dev|migrate deploy[^\n]*&/,
  );
  assert.doesNotMatch(entrypoint, /echo.*DATABASE_URL|printf.*DATABASE_URL/);
});

test("R10: defines an HTTP healthcheck with bounded timeout and retries", () => {
  assert.match(
    dockerfile,
    /HEALTHCHECK --interval=10s --timeout=5s --start-period=10s --retries=3/,
  );
  assert.match(dockerfile, /http:\/\/127\.0\.0\.1:/);
  assert.match(dockerfile, /process\.env\.PORT \|\| 3000/);
  assert.match(dockerfile, /AbortSignal\.timeout\(3000\)/);
  assert.match(dockerfile, /response\.ok \? 0 : 1/);
  assert.match(dockerfile, /catch\(\(\) => process\.exit\(1\)\)/);
  assert.match(dockerfile, /^EXPOSE 3000$/m);
});

test("R14: documents reproducible build, migration, import, startup and validation commands", () => {
  const rootReadme = read("README.md");
  const botReadme = read("apps/bot/README.md");
  const verification = read("docs/verification.md");
  for (const documentation of [rootReadme, botReadme]) {
    assert.match(
      documentation,
      /docker build --target runtime -f apps\/bot\/Dockerfile/,
    );
    assert.match(documentation, /docker run --rm --env DATABASE_URL/);
    assert.match(documentation, /migrate deploy --config prisma\.config\.ts/);
    assert.match(documentation, /migrate status/);
    assert.match(documentation, /game-data-importer/);
    assert.match(documentation, /asset-importer/);
  }
  for (const command of ["bot:docker:check", "bot:docker:smoke"]) {
    assert.ok(rootReadme.includes(command));
    assert.ok(botReadme.includes(command));
    assert.ok(verification.includes(command));
  }
  assert.match(botReadme, /bloqueo consultivo/i);
  assert.match(botReadme, /permiso/i);
  assert.match(botReadme, /reintento/i);
  assert.match(read("apps/bot/.env.example"), /^PORT=3000$/m);
});

test("R15: Docker verification is explicit and not chained to ordinary project commands", () => {
  assert.equal(
    project.scripts["bot:docker:check"],
    "node --test tools/dev/backend-docker-config.test.mjs",
  );
  assert.equal(
    project.scripts["bot:docker:smoke"],
    "node --test tools/dev/backend-docker-smoke.test.mjs",
  );
  for (const command of ["lint", "test", "build", "dev"]) {
    assert.doesNotMatch(project.scripts[command], /docker/);
  }
  assert.doesNotMatch(read("turbo.json"), /bot:docker|backend-docker/);
  assert.doesNotMatch(JSON.stringify(bot.scripts), /bot:docker|backend-docker/);
});
