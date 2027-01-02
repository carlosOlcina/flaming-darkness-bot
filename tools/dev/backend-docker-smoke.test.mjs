import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));
const runId = `backend-smoke-${randomUUID()}`;
const network = runId;
const postgres = `${runId}-postgres`;
const image = `flaming-darkness-bot:${runId}`;
const probeImage = `flaming-darkness-context:${runId}`;
const postgresImage = "postgres:17.12-alpine";
const database = "backend_smoke";
const user = "backend_smoke";
const password = `synthetic-${randomUUID()}`;
const deniedUser = "backend_denied_user";
const deniedPassword = `synthetic-${randomUUID()}`;
const syntheticDiscordToken = `synthetic-bot-token-${randomUUID()}`;
const syntheticOAuthSecret = `synthetic-oauth-secret-${randomUUID()}`;
const discordGuildId = "123456789012345678";
const discordAdminRoleId = "123456789012345679";
const migrations = [
  "20261223000000_albion_catalog",
  "20261230000000_guild_domain",
  "20261231000000_discord_oauth_access_control",
  "20270101000000_composition_management_api",
];
const containers = new Set();
const images = new Set();
const environment = Object.fromEntries(
  Object.entries(process.env).filter(
    ([name]) =>
      !/^(?:DATABASE_URL$|TEST_DATABASE_URL$|DISCORD_|WEB_ORIGIN$|AWS_|ASSET_S3_|DEV_S3_|DEV_POSTGRES_|POSTGRES_|PGPASSWORD$)/i.test(
        name,
      ),
  ),
);

function docker(
  args,
  { timeout = 60_000, allowFailure = false, cwd = root } = {},
) {
  const result = spawnSync("docker", args, {
    cwd,
    env: environment,
    encoding: "utf8",
    timeout,
    maxBuffer: 8 * 1024 * 1024,
  });
  if (result.error)
    throw new Error(
      `Docker ${args[0]} could not execute: ${result.error.code}`,
    );
  if (!allowFailure) {
    assert.equal(
      result.status,
      0,
      `Docker ${args[0]} failed:\n${result.stdout}\n${result.stderr}`,
    );
  }
  return result;
}

function run(name, options, target, args = []) {
  containers.add(name);
  docker(["run", "--detach", "--name", name, ...options, target, ...args]);
}

function inspect(name, format) {
  return docker(["inspect", "--format", format, name]).stdout.trim();
}

function logs(name) {
  const result = docker(["logs", name]);
  return result.stdout + result.stderr;
}

function sql(
  query,
  db = database,
  login = user,
  credential = password,
  allowFailure = false,
) {
  return docker(
    [
      "exec",
      "--env",
      `PGPASSWORD=${credential}`,
      "--env",
      "PGCONNECT_TIMEOUT=3",
      postgres,
      "psql",
      "-w",
      "-h",
      postgres,
      "-U",
      login,
      "-d",
      db,
      "-v",
      "ON_ERROR_STOP=1",
      "-At",
      "-c",
      query,
    ],
    { allowFailure },
  );
}

function query(statement, db = database) {
  return sql(statement, db).stdout.trim();
}

function url(db = database, login = user, credential = password) {
  return `postgresql://${login}:${credential}@${postgres}:5432/${db}`;
}

async function eventually(description, operation, timeout = 45_000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    const result = await operation();
    if (result) return result;
    await delay(500);
  }
  throw new Error(`Timed out waiting for ${description}`);
}

async function freePort() {
  const server = createServer();
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const { port } = server.address();
  await new Promise((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
  return port;
}

async function http(port) {
  try {
    const response = await fetch(`http://127.0.0.1:${port}/`, {
      signal: AbortSignal.timeout(1_000),
    });
    return { status: response.status, body: await response.text() };
  } catch {
    return null;
  }
}

async function serverOptions(
  databaseUrl,
  internalPort = 3000,
  nodeEnv = "test",
  adminRoleId = discordAdminRoleId,
) {
  const port = await freePort();
  const webOrigin =
    nodeEnv === "production"
      ? "https://web.example.invalid"
      : `http://127.0.0.1:${port}`;
  const options = [
    "--network",
    network,
    "--publish",
    `127.0.0.1:${port}:${internalPort}`,
    "--env",
    `NODE_ENV=${nodeEnv}`,
    "--env",
    "DISCORD_MODE=mock",
    "--env",
    `DISCORD_GUILD_ID=${discordGuildId}`,
    "--env",
    `WEB_ORIGIN=${webOrigin}`,
  ];
  if (adminRoleId !== null)
    options.push("--env", `DISCORD_ADMIN_ROLE_ID=${adminRoleId}`);
  if (databaseUrl !== undefined)
    options.push("--env", `DATABASE_URL=${databaseUrl}`);
  if (internalPort !== 3000) options.push("--env", `PORT=${internalPort}`);
  return { port, options };
}

async function startServer(
  suffix,
  databaseUrl,
  internalPort = 3000,
  nodeEnv = "test",
  adminRoleId = discordAdminRoleId,
) {
  const name = `${runId}-${suffix}`;
  const { port, options } = await serverOptions(
    databaseUrl,
    internalPort,
    nodeEnv,
    adminRoleId,
  );
  run(name, options, image);
  return { name, port };
}

async function waitHttp({ name, port }) {
  const response = await eventually(`${name} HTTP listener`, async () => {
    if (inspect(name, "{{.State.Running}}") !== "true") {
      throw new Error(
        `${name} exited before HTTP became available:\n${logs(name)}`,
      );
    }
    return http(port);
  });
  assert.deepEqual(response, { status: 200, body: "Hello World!" });
}

async function waitFailed({ name, port }, expectedMessage) {
  await eventually(`${name} startup failure`, async () => {
    assert.equal(
      await http(port),
      null,
      `${name} served HTTP during failed startup`,
    );
    return inspect(name, "{{.State.Running}}") === "false";
  });
  assert.notEqual(inspect(name, "{{.State.ExitCode}}"), "0");
  assert.equal(await http(port), null);
  const output = logs(name);
  assert.match(output, expectedMessage);
  assert.doesNotMatch(output, /Nest application successfully started/);
  assert.ok(
    !output.includes(password) && !output.includes(deniedPassword),
    "Credentials appeared in logs",
  );
}

function history(db = database) {
  return JSON.parse(
    query(
      'SELECT json_agg(m ORDER BY migration_name) FROM "_prisma_migrations" m',
      db,
    ),
  );
}

function assertHistory(records) {
  assert.deepEqual(
    records.map((record) => record.migration_name),
    migrations,
  );
  assert.ok(
    records.every((record) => record.finished_at && !record.rolled_back_at),
  );
}

function modelCounts(name) {
  const script = `import { PrismaClient, createPrismaAdapter } from '@flaming-darkness/database';
    const client = new PrismaClient({ adapter: createPrismaAdapter(process.env.DATABASE_URL) });
    try {
      console.log(JSON.stringify({ items: await client.albionItem.count(), releases: await client.albionCatalogRelease.count(), compositions: await client.composition.count() }));
    } finally { await client.$disconnect(); }`;
  return JSON.parse(
    docker(["exec", name, "node", "--input-type=module", "-e", script]).stdout,
  );
}

function verifyContext() {
  const context = mkdtempSync(join(tmpdir(), "backend-docker-context-"));
  const marker = `secret-seed-${randomUUID()}`;
  const files = [
    ".env",
    ".env.production",
    "apps/bot/.env",
    "apps/bot/.env.example",
    "packages/database/.env.local",
    "packages/contracts/.env",
    ".aws/credentials",
    "nested/.ssh/id_rsa",
    "nested/credentials.key",
    "nested/settings.local",
    "node_modules/example",
    "apps/bot/dist/main.js",
    "packages/database/src/generated/prisma/client.ts",
    "tools/asset-importer/target/binary",
    "nested/catalog-assets.json",
    "nested/.turbo/cache",
    "nested/debug.log",
    "nested/coverage/report",
    "nested/a.tsbuildinfo",
    ".git/config",
  ];
  try {
    copyFileSync(join(root, ".dockerignore"), join(context, ".dockerignore"));
    writeFileSync(join(context, "public.txt"), "allowed");
    for (const file of files) {
      const path = join(context, file);
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(
        path,
        `${marker}\nDISCORD_BOT_TOKEN=${syntheticDiscordToken}\nDISCORD_CLIENT_SECRET=${syntheticOAuthSecret}\n`,
      );
    }
    writeFileSync(
      join(context, "Dockerfile"),
      ["FROM scratch", "COPY . /context/", 'CMD ["unused"]', ""].join("\n"),
    );
    images.add(probeImage);
    docker(["build", "--tag", probeImage, "."], {
      cwd: context,
      timeout: 120_000,
    });
    const probe = `${runId}-context`;
    containers.add(probe);
    docker(["create", "--name", probe, probeImage]);
    const archive = docker(["cp", `${probe}:/context`, "-"]).stdout;
    assert.ok(archive.includes("public.txt") && archive.includes("allowed"));
    assert.ok(
      !archive.includes(marker) &&
        !archive.includes(syntheticDiscordToken) &&
        !archive.includes(syntheticOAuthSecret),
      "A synthetic secret entered the Docker context",
    );
    for (const file of files)
      assert.ok(
        !archive.includes(`context/${file}`),
        `Unexpected context file: ${file}`,
      );
    assert.ok(
      !docker(["history", "--no-trunc", probeImage]).stdout.includes(marker),
    );
  } finally {
    rmSync(context, { recursive: true, force: true });
  }
}

function verifyImage() {
  const config = JSON.parse(
    docker(["image", "inspect", image, "--format", "{{json .Config}}"]).stdout,
  );
  assert.equal(config.User, "node");
  assert.equal(config.WorkingDir, "/workspace/apps/bot");
  assert.deepEqual(config.Entrypoint, ["/usr/local/bin/backend-entrypoint"]);
  assert.deepEqual(config.Cmd, ["node", "dist/main.js"]);
  assert.ok(config.Env.includes("NODE_ENV=production"));
  assert.ok(config.ExposedPorts["3000/tcp"]);
  assert.ok(config.Healthcheck?.Test.includes("node"));
  assert.ok(
    config.Env.every(
      (value) =>
        !/^(?:DATABASE_URL|TEST_DATABASE_URL|DISCORD_CLIENT_SECRET|DISCORD_BOT_TOKEN|DISCORD_CLIENT_ID|DISCORD_ADMIN_ROLE_ID|WEB_ORIGIN|ASSET_S3_SECRET_ACCESS_KEY)=/.test(
          value,
        ),
    ),
  );
  const imageHistory = docker(["history", "--no-trunc", image]).stdout;
  assert.ok(
    !imageHistory.includes(password) &&
      !imageHistory.includes(deniedPassword) &&
      !imageHistory.includes(syntheticDiscordToken) &&
      !imageHistory.includes(syntheticOAuthSecret),
  );

  const script = `import assert from 'node:assert/strict';
    import { existsSync } from 'node:fs';
    import { createRequire } from 'node:module';
    import { PrismaClient, createPrismaAdapter } from '@flaming-darkness/database';
    import '@flaming-darkness/contracts';
    assert.equal(process.platform, 'linux');
    assert.match(process.version, /^v24\\./);
    assert.ok(process.getuid() > 0);
    assert.equal(typeof PrismaClient, 'function');
    assert.equal(typeof createPrismaAdapter, 'function');
    for (const path of ['dist/main.js', 'dist/auth/default-guild-permissions.json', '../../packages/contracts/dist/index.js', '../../packages/database/dist/index.js', '../../packages/database/prisma.config.ts', '../../packages/database/prisma/schema.prisma', '../../packages/database/prisma/migrations/20261223000000_albion_catalog/migration.sql', '../../packages/database/prisma/migrations/20261230000000_guild_domain/migration.sql', '../../packages/database/prisma/migrations/20261231000000_discord_oauth_access_control/migration.sql', '../../packages/database/prisma/migrations/20270101000000_composition_management_api/migration.sql']) assert.ok(existsSync(path), path);
    for (const path of ['../../apps/web', '../../tools', '../../apps/bot/src', '../../packages/database/src', '../../packages/contracts/src', '.env', '.env.example', '../../.env', '../../.aws', '../../packages/database/.env', '../../packages/contracts/.env']) assert.ok(!existsSync(path), path);
    const req = createRequire(import.meta.url);
    for (const name of ['@nestjs/cli', 'vitest']) assert.throws(() => req.resolve(name), { code: 'MODULE_NOT_FOUND' });
    const dbRequire = createRequire('/workspace/packages/database/package.json');
    assert.equal(dbRequire('prisma/package.json').version, '7.10.1');`;
  docker([
    "run",
    "--rm",
    "--entrypoint",
    "node",
    image,
    "--input-type=module",
    "-e",
    script,
  ]);
}

async function verifyMigrationWait() {
  const application = `${runId}-lock`;
  const child = spawn(
    "docker",
    [
      "exec",
      "--env",
      `PGPASSWORD=${password}`,
      "--env",
      `PGAPPNAME=${application}`,
      postgres,
      "psql",
      "-w",
      "-h",
      postgres,
      "-U",
      user,
      "-d",
      database,
      "-v",
      "ON_ERROR_STOP=1",
      "-c",
      'BEGIN; LOCK TABLE "_prisma_migrations" IN ACCESS EXCLUSIVE MODE; SELECT pg_sleep(60); COMMIT;',
    ],
    { cwd: root, env: environment, stdio: "ignore" },
  );
  const childExit = new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("exit", resolve);
  });
  let server;
  try {
    await eventually(
      "exclusive migration-history lock",
      () =>
        query(
          `SELECT count(*) FROM pg_locks l JOIN pg_stat_activity a ON a.pid=l.pid WHERE a.application_name='${application}' AND l.relation='"_prisma_migrations"'::regclass AND l.mode='AccessExclusiveLock' AND l.granted`,
        ) === "1",
    );
    server = await startServer("waiting", url());
    await eventually(
      "Prisma waiting on migration-history lock",
      () =>
        query(
          `SELECT count(*) FROM pg_stat_activity WHERE datname=current_database() AND wait_event_type='Lock' AND application_name <> '${application}'`,
        ) !== "0",
    );
    assert.equal(await http(server.port), null);
    assert.match(logs(server.name), /Applying database migrations/);
    assert.doesNotMatch(
      logs(server.name),
      /Database migrations completed|Nest application successfully started/,
    );
  } finally {
    query(
      `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE application_name='${application}'`,
    );
    await Promise.race([childExit, delay(10_000).then(() => child.kill())]);
  }
  await waitHttp(server);
}

async function verifyConcurrentStarts() {
  const db = "backend_concurrent";
  query(`CREATE DATABASE ${db}`);
  const first = {
    name: `${runId}-concurrent-first`,
    ...(await serverOptions(url(db))),
  };
  const second = {
    name: `${runId}-concurrent-second`,
    ...(await serverOptions(url(db))),
  };
  const starts = [first, second].map((server) => {
    containers.add(server.name);
    return new Promise((resolve, reject) => {
      const child = spawn(
        "docker",
        ["run", "--detach", "--name", server.name, ...server.options, image],
        {
          cwd: root,
          env: environment,
          stdio: "ignore",
        },
      );
      child.once("error", reject);
      child.once("exit", (code) =>
        code === 0
          ? resolve()
          : reject(new Error(`Could not start ${server.name}: ${code}`)),
      );
    });
  });
  await Promise.all(starts);
  const outcomes = await Promise.all(
    [first, second].map(async (server) => {
      return eventually(
        `${server.name} HTTP or migration failure`,
        async () => {
          if (inspect(server.name, "{{.State.Running}}") === "false")
            return "failed";
          const result = await http(server.port);
          if (result?.status === 200) {
            assert.equal(result.body, "Hello World!");
            return "started";
          }
          return null;
        },
      );
    }),
  );
  assert.ok(outcomes.includes("started"));
  assertHistory(history(db));
  for (const [index, server] of [first, second].entries()) {
    if (outcomes[index] === "failed") {
      await waitFailed(server, /advisory lock|P1002/i);
      docker(["start", server.name]);
      await waitHttp(server);
    }
    assert.deepEqual(modelCounts(server.name), {
      items: 0,
      releases: 0,
      compositions: 0,
    });
  }
  assertHistory(history(db));
}

function cleanup(networkCreated) {
  const failures = [];
  const remove = (args, absent) => {
    const result = docker(args, { allowFailure: true });
    if (result.status !== 0 && !absent.test(result.stderr))
      failures.push(new Error(result.stderr));
  };
  for (const name of containers)
    remove(["rm", "--force", "--volumes", name], /No such container/i);
  if (networkCreated) remove(["network", "rm", network], /not found/i);
  for (const name of images) remove(["image", "rm", name], /No such image/i);
  if (failures.length)
    throw new AggregateError(failures, "Docker smoke cleanup failed");
}

test(
  "backend Docker runtime and automatic migration contract",
  { timeout: 1_200_000 },
  async (t) => {
    let networkCreated = false;
    let primary;
    try {
      await t.test(
        "R1, R4, R14: builds runtime image without database or service credentials",
        () => {
          images.add(image);
          docker(
            [
              "build",
              "--target",
              "runtime",
              "-f",
              "apps/bot/Dockerfile",
              "-t",
              image,
              ".",
            ],
            { timeout: 900_000 },
          );
        },
      );
      await t.test(
        "R5: does not include synthetic secret files in build or runtime",
        verifyContext,
      );
      await t.test(
        "R1, R2, R3, R6, R7: packages compiled ESM, Prisma CLI and migrations without dev tooling",
        verifyImage,
      );

      docker(["network", "create", network]);
      networkCreated = true;
      run(
        postgres,
        [
          "--network",
          network,
          "--tmpfs",
          "/var/lib/postgresql/data",
          "--env",
          `POSTGRES_USER=${user}`,
          "--env",
          `POSTGRES_PASSWORD=${password}`,
          "--env",
          `POSTGRES_DB=${database}`,
        ],
        postgresImage,
      );
      await eventually(
        "authenticated PostgreSQL TCP availability",
        () => {
          const result = sql(
            "SELECT current_database(), current_user",
            database,
            user,
            password,
            true,
          );
          return (
            result.status === 0 &&
            result.stdout.trim() === `${database}|${user}`
          );
        },
        60_000,
      );

      let server;
      await t.test(
        "R7, R8, R11, R12, R13: automatically deploys migrations on first server startup with no imported data",
        async () => {
          assert.equal(
            query(
              "SELECT count(*) FROM information_schema.tables WHERE table_schema='public'",
            ),
            "0",
          );
          server = await startServer("first", url());
          await waitHttp(server);
          assertHistory(history());
          assert.deepEqual(modelCounts(server.name), {
            items: 0,
            releases: 0,
            compositions: 0,
          });
          assert.match(logs(server.name), /Database migrations completed/);
        },
      );

      await t.test(
        "R6, R10: reports healthy and runs Node as PID 1 with non-root user",
        async () => {
          await eventually(
            "healthy runtime container",
            () =>
              inspect(server.name, "{{.State.Health.Status}}") === "healthy",
          );
          const result = docker([
            "exec",
            server.name,
            "node",
            "-e",
            "const fs=require('node:fs'); console.log(JSON.stringify({ uid:process.getuid(), pid1:fs.readFileSync('/proc/1/cmdline','utf8').split('\\0').filter(Boolean) }))",
          ]);
          const { uid, pid1 } = JSON.parse(result.stdout);
          assert.ok(uid > 0);
          assert.deepEqual(pid1, ["node", "dist/main.js"]);
        },
      );

      await t.test(
        "R11, R18: restarts idempotently preserving data and migrations, including manual deployment",
        async () => {
          const originalHistory = history();
          const id = randomUUID();
          query(
            `INSERT INTO "Composition" (id, name) VALUES ('${id}', 'smoke composition')`,
          );
          const original = query(
            `SELECT row_to_json(c) FROM "Composition" c WHERE id='${id}'`,
          );
          const start = Date.now();
          docker(["stop", "--time", "10", server.name]);
          assert.ok(
            ["0", "143"].includes(inspect(server.name, "{{.State.ExitCode}}")),
          );
          assert.ok(
            Date.now() - start < 15_000,
            "Node did not stop gracefully",
          );
          docker(["start", server.name]);
          await waitHttp(server);
          assert.deepEqual(history(), originalHistory);
          assert.equal(
            query(
              `SELECT row_to_json(c) FROM "Composition" c WHERE id='${id}'`,
            ),
            original,
          );
          assert.deepEqual(modelCounts(server.name), {
            items: 0,
            releases: 0,
            compositions: 1,
          });
          assert.equal(
            (logs(server.name).match(/Database migrations completed/g) ?? [])
              .length,
            2,
          );
          const manual = docker([
            "run",
            "--rm",
            "--network",
            network,
            "--env",
            `DATABASE_URL=${url()}`,
            "--workdir",
            "/workspace/packages/database",
            "--entrypoint",
            "node",
            image,
            "node_modules/prisma/build/index.js",
            "migrate",
            "deploy",
            "--config",
            "prisma.config.ts",
          ]);
          assert.match(manual.stdout, /No pending migrations to apply/i);
          assert.deepEqual(history(), originalHistory);
        },
      );

      await t.test("R8: serves API on overridden internal port", async () => {
        await waitHttp(await startServer("custom-port", url(), 4321));
      });

      await t.test(
        "discord-bot-foundation R13, R14 and discord-oauth-access-control R29, R30, R34: mock starts without token only outside production",
        async () => {
          const mockResponse = await fetch(
            `http://127.0.0.1:${server.port}/discord/mock/interactions`,
            {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({
                command: "ping",
                guildId: discordGuildId,
              }),
              signal: AbortSignal.timeout(3000),
            },
          );
          assert.equal(mockResponse.status, 200);
          assert.deepEqual(await mockResponse.json(), {
            status: "ok",
            content: "Pong!",
            ephemeral: true,
          });
          await waitFailed(
            await startServer(
              "discord-mock-production",
              url(),
              3000,
              "production",
            ),
            /DISCORD_MODE=mock requires NODE_ENV=development or test/,
          );
        },
      );

      await t.test(
        "discord-oauth-access-control R1, R15, R34: mandatory admin role and protected auth routes in runtime",
        async () => {
          const response = await fetch(
            `http://127.0.0.1:${server.port}/api/auth/me`,
            { signal: AbortSignal.timeout(3000) },
          );
          assert.equal(response.status, 401);
          assert.deepEqual(await response.json(), {
            statusCode: 401,
            code: "UNAUTHENTICATED",
          });
          await waitFailed(
            await startServer("missing-admin-role", url(), 3000, "test", null),
            /DISCORD_ADMIN_ROLE_ID/,
          );
        },
      );

      await t.test(
        "R9: rejects missing URL, invalid URL and rejected database connection",
        async () => {
          await waitFailed(
            await startServer("missing-url", undefined),
            /DATABASE_URL is required/,
          );
          await waitFailed(
            await startServer(
              "invalid-url",
              `https://user:${password}@invalid/demo`,
            ),
            /DATABASE_URL is invalid/,
          );
          await waitFailed(
            await startServer(
              "invalid-connection",
              `postgresql://${user}:${password}@${postgres}:1/${database}`,
            ),
            /Database migration deployment failed/,
          );
        },
      );

      await t.test("R10: reports unhealthy with no listener", async () => {
        const idle = `${runId}-idle`;
        run(
          idle,
          [
            "--health-interval",
            "1s",
            "--health-start-period",
            "0s",
            "--health-retries",
            "2",
            "--entrypoint",
            "node",
          ],
          image,
          ["-e", "setInterval(() => {}, 1000)"],
        );
        await eventually(
          "unhealthy status",
          () => inspect(idle, "{{.State.Health.Status}}") === "unhealthy",
        );
      });

      await t.test(
        "R16: does not serve HTTP while migrations are blocked",
        verifyMigrationWait,
      );

      await t.test(
        "R17: aborts startup when PostgreSQL accepts login but migration lacks schema permissions",
        async () => {
          const db = "backend_denied";
          query(`CREATE ROLE ${deniedUser} LOGIN PASSWORD '${deniedPassword}'`);
          query(`CREATE DATABASE ${db}`);
          query(
            `REVOKE CREATE ON SCHEMA public FROM PUBLIC; GRANT USAGE ON SCHEMA public TO ${deniedUser}`,
            db,
          );
          assert.equal(
            sql(
              "SELECT current_user",
              db,
              deniedUser,
              deniedPassword,
            ).stdout.trim(),
            deniedUser,
          );
          assert.equal(
            query(
              `SELECT has_schema_privilege('${deniedUser}', 'public', 'CREATE')`,
              db,
            ),
            "f",
          );
          await waitFailed(
            await startServer(
              "migration-denied",
              url(db, deniedUser, deniedPassword),
            ),
            /Database migration deployment failed/,
          );
          assert.equal(
            query(
              "SELECT count(*) FROM information_schema.tables WHERE table_schema='public'",
              db,
            ),
            "0",
          );
        },
      );

      await t.test(
        "R19: coordinates concurrent server startups against an empty database",
        verifyConcurrentStarts,
      );
    } catch (error) {
      primary = error;
    } finally {
      try {
        cleanup(networkCreated);
      } catch (error) {
        throw new AggregateError(
          primary ? [primary, error] : [error],
          "Docker smoke test cleanup failed",
        );
      }
    }
    if (primary) throw primary;
  },
);
