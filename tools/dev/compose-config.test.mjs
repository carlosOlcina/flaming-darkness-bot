import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import {
  postgresQueryArgs,
  s3ConsoleUrl,
  verifyConsole,
  waitForPostgresReady,
} from "./compose-smoke-support.mjs";

const root = fileURLToPath(new URL("../../", import.meta.url));
const read = (path) =>
  readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const postgresDataPath = "/var/lib/postgresql/data";
const exampleCredentials = {
  DEV_POSTGRES_USER: "flaming_darkness_dev",
  DEV_POSTGRES_PASSWORD: "flaming_darkness_dev",
  DEV_POSTGRES_DB: "flaming_darkness_dev",
  DEV_S3_ACCESS_KEY: "flaming_darkness_local",
  DEV_S3_SECRET_KEY: "flaming_darkness_local_secret",
};
const imageTags = {
  postgres: "postgres:17.12-alpine",
  "postgres-test": "postgres:17.12-alpine",
  rustfs: "ghcr.io/rustfs/rustfs:1.1.0",
  "s3-client": "rclone/rclone:1.76.1",
};

function config(profile, overrides = {}) {
  const env = Object.fromEntries(
    Object.entries(process.env).filter(
      ([key]) => !/^(?:DEV_|COMPOSE_)/i.test(key),
    ),
  );
  const args = ["compose", "--env-file", ".env.example"];
  if (profile) args.push("--profile", profile);
  args.push("config", "--format", "json");
  const result = spawnSync("docker", args, {
    cwd: root,
    env: { ...env, ...overrides },
    encoding: "utf8",
    timeout: 15_000,
  });
  assert.ifError(result.error);
  assert.equal(
    result.status,
    0,
    `docker compose config failed: ${result.stderr}`,
  );
  return JSON.parse(result.stdout);
}

function publishedPorts(service) {
  return (service.ports ?? []).map(
    ({ host_ip, published, target, protocol }) => ({
      host_ip,
      published: Number(published),
      target,
      protocol,
    }),
  );
}

function port(published, target = published) {
  return { host_ip: "127.0.0.1", published, target, protocol: "tcp" };
}

test("R1: default services are postgres and rustfs", () => {
  const { services } = config();
  assert.deepEqual(Object.keys(services).sort(), ["postgres", "rustfs"]);
  assert.equal(services.postgres.image, imageTags.postgres);
  assert.equal(services.rustfs.image, imageTags.rustfs);
});

test("R2: all images use the approved pinned tags", () => {
  const { services } = config("*");
  assert.deepEqual(
    Object.fromEntries(
      Object.entries(services).map(([name, service]) => [name, service.image]),
    ),
    imageTags,
  );
  for (const service of Object.values(services)) {
    assert.match(service.image, /:\d/);
    assert.doesNotMatch(service.image, /:latest$/);
    assert.ok(
      !service.container_name,
      "containers must not have a fixed global name",
    );
  }
});

test("R3: publishes exclusively to IPv4 loopback", () => {
  const { services } = config("*");
  assert.deepEqual(publishedPorts(services.postgres), [port(5432)]);
  assert.deepEqual(publishedPorts(services["postgres-test"]), [
    port(55432, 5432),
  ]);
  assert.deepEqual(publishedPorts(services.rustfs), [port(9000), port(9001)]);
  assert.deepEqual(publishedPorts(services["s3-client"]), []);
});

test("R4: development services use separate named volumes", () => {
  const { services, volumes } = config("*");
  assert.deepEqual(Object.keys(volumes).sort(), [
    "postgres-data",
    "rustfs-data",
  ]);
  assert.notEqual(volumes["postgres-data"].name, volumes["rustfs-data"].name);
  for (const [service, source, target] of [
    [services.postgres, "postgres-data", postgresDataPath],
    [services.rustfs, "rustfs-data", "/data"],
  ]) {
    assert.equal(service.volumes.length, 1);
    assert.deepEqual(
      {
        type: service.volumes[0].type,
        source: service.volumes[0].source,
        target: service.volumes[0].target,
      },
      { type: "volume", source, target },
    );
  }
});

test("R5: test postgres is opt-in and uses the existing test URL contract", () => {
  const { services } = config("test");
  assert.deepEqual(Object.keys(services).sort(), [
    "postgres",
    "postgres-test",
    "rustfs",
  ]);
  const instance = services["postgres-test"];
  assert.deepEqual(instance.profiles, ["test"]);
  assert.equal(instance.image, imageTags["postgres-test"]);
  assert.deepEqual(publishedPorts(instance), [port(55432, 5432)]);
  assert.deepEqual(instance.environment, {
    POSTGRES_USER: "prisma_test",
    POSTGRES_PASSWORD: "prisma_test",
    POSTGRES_DB: "flaming_darkness_test",
  });
  for (const [name, service] of [
    ["postgres", services.postgres],
    ["postgres-test", instance],
  ]) {
    assert.equal(service.healthcheck.test[0], "CMD-SHELL");
    assert.match(
      service.healthcheck.test[1],
      new RegExp(`^pg_isready -h ${name}\\b`),
    );
    assert.ok(service.healthcheck.retries > 0);
  }
});

test("R1: readiness checks retry a starting PostgreSQL over the Compose network", async () => {
  const statuses = [2, 1, 0];
  const pauses = [];
  await waitForPostgresReady(
    "postgres",
    (args, label, timeout) => {
      assert.deepEqual(args.slice(0, 5), [
        "exec",
        "-T",
        "postgres",
        "sh",
        "-c",
      ]);
      assert.match(args[5], /^pg_isready -h postgres -p 5432 -t 2\b/);
      assert.equal(timeout, 5_000);
      return { status: statuses.shift() };
    },
    async (duration) => pauses.push(duration),
  );
  assert.deepEqual(statuses, []);
  assert.deepEqual(pauses, [1_000, 1_000]);
});

test("R1: readiness fails after bounded attempts and stops on a daemon access error", async () => {
  let probes = 0;
  let pauses = 0;
  await assert.rejects(
    waitForPostgresReady(
      "postgres-test",
      () => {
        probes += 1;
        return { status: 2 };
      },
      async () => {
        pauses += 1;
      },
    ),
    /postgres-test is not ready after 15 probes/,
  );
  assert.equal(probes, 15);
  assert.equal(pauses, 14);
  await assert.rejects(
    waitForPostgresReady(
      "postgres",
      () => ({
        status: 1,
        stderr: "permission denied while trying to connect to the docker API",
      }),
      async () => assert.fail("must stop immediately"),
    ),
    /postgres readiness probe failed/,
  );
});

test("R12: valid and invalid password queries use the service DNS name, not loopback", () => {
  for (const service of ["postgres", "postgres-test"]) {
    const valid = postgresQueryArgs(service);
    const invalid = postgresQueryArgs(service, false);
    for (const args of [valid, invalid]) {
      assert.deepEqual(args.slice(0, 5), ["exec", "-T", service, "sh", "-c"]);
      assert.match(args[5], new RegExp(`psql -w -h ${service} -p 5432`));
      assert.doesNotMatch(args[5], /127\.0\.0\.1|localhost/);
    }
    assert.match(valid[5], /PGPASSWORD="\$POSTGRES_PASSWORD"/);
    assert.match(
      invalid[5],
      /PGPASSWORD="\$\{POSTGRES_PASSWORD\}-invalid-smoke-password"/,
    );
  }
});

test("R9: console checks the documented UI route and requires an HTML document", async () => {
  const response = new Response(
    "<!doctype html><html><script src='app.js'></script></html>",
    { headers: { "content-type": "text/html; charset=utf-8" } },
  );
  await verifyConsole(s3ConsoleUrl, async (url) => {
    assert.equal(url.href, "http://127.0.0.1:9001/rustfs/console/auth/login/");
    return response;
  });
  await assert.rejects(
    verifyConsole(
      s3ConsoleUrl,
      async () => new Response("Not found", { status: 404 }),
    ),
    /\/rustfs\/console\/auth\/login\/ returned HTTP 404/,
  );
  await assert.rejects(
    verifyConsole(s3ConsoleUrl, async () => Response.json({ status: "ok" })),
    /HTTP 200.*expected console HTML/,
  );
  await assert.rejects(
    verifyConsole(
      s3ConsoleUrl,
      async () =>
        new Response("<html>Not the UI</html>", {
          headers: { "content-type": "text/html" },
        }),
    ),
    /not a console HTML document/,
  );
});

test("R6: test postgres stores data in tmpfs", () => {
  const { services } = config("test");
  assert.deepEqual(services["postgres-test"].tmpfs, [postgresDataPath]);
  assert.deepEqual(services["postgres-test"].volumes ?? [], []);
});

test("R7: local credentials are illustrative and configurable", () => {
  const defined = Object.fromEntries(
    read(".env.example")
      .split(/\r?\n/)
      .filter((line) => line && !line.startsWith("#"))
      .map((line) => line.split("=")),
  );
  assert.deepEqual(defined, exampleCredentials);
  const custom = Object.fromEntries(
    Object.keys(exampleCredentials).map((key) => [
      key,
      `local_example_${key.toLowerCase()}`,
    ]),
  );
  for (const credentials of [exampleCredentials, custom]) {
    const { services } = config("*", credentials === custom ? custom : {});
    assert.deepEqual(services.postgres.environment, {
      POSTGRES_USER: credentials.DEV_POSTGRES_USER,
      POSTGRES_PASSWORD: credentials.DEV_POSTGRES_PASSWORD,
      POSTGRES_DB: credentials.DEV_POSTGRES_DB,
    });
    assert.equal(
      services.rustfs.environment.RUSTFS_ACCESS_KEY,
      credentials.DEV_S3_ACCESS_KEY,
    );
    assert.equal(
      services.rustfs.environment.RUSTFS_SECRET_KEY,
      credentials.DEV_S3_SECRET_KEY,
    );
    assert.equal(
      services["s3-client"].environment.RCLONE_CONFIG_ASSETS_ACCESS_KEY_ID,
      credentials.DEV_S3_ACCESS_KEY,
    );
    assert.equal(
      services["s3-client"].environment.RCLONE_CONFIG_ASSETS_SECRET_ACCESS_KEY,
      credentials.DEV_S3_SECRET_KEY,
    );
    assert.equal(
      services["postgres-test"].environment.POSTGRES_USER,
      "prisma_test",
    );
    assert.equal(
      services["postgres-test"].environment.POSTGRES_PASSWORD,
      "prisma_test",
    );
    assert.equal(
      services["postgres-test"].environment.POSTGRES_DB,
      "flaming_darkness_test",
    );
  }
  const ignore = read(".gitignore").split(/\r?\n/);
  assert.ok(ignore.includes(".env"));
  assert.ok(ignore.includes(".env.*"));
  assert.ok(ignore.includes("!.env.example"));
});

test("R8: S3 API publishes loopback port 9000", () => {
  const { rustfs } = config().services;
  assert.ok(
    publishedPorts(rustfs).some(
      (entry) =>
        entry.host_ip === "127.0.0.1" &&
        entry.published === 9000 &&
        entry.target === 9000,
    ),
  );
  assert.equal(rustfs.environment.RUSTFS_ADDRESS, ":9000");
});

test("R9: the console is enabled on loopback port 9001", () => {
  const { rustfs } = config().services;
  assert.ok(
    publishedPorts(rustfs).some(
      (entry) =>
        entry.host_ip === "127.0.0.1" &&
        entry.published === 9001 &&
        entry.target === 9001,
    ),
  );
  assert.equal(rustfs.environment.RUSTFS_CONSOLE_ADDRESS, ":9001");
  assert.equal(rustfs.environment.RUSTFS_CONSOLE_ENABLE, "true");
});

test("R10: client is opt-in with local endpoint and credentials only", () => {
  const { services } = config("tools", {
    AWS_ACCESS_KEY_ID: "ignored_personal_access_key",
    AWS_SECRET_ACCESS_KEY: "ignored_personal_secret_key",
    RCLONE_CONFIG_ASSETS_ACCESS_KEY_ID: "ignored_personal_rclone_key",
  });
  assert.deepEqual(Object.keys(services).sort(), [
    "postgres",
    "rustfs",
    "s3-client",
  ]);
  const client = services["s3-client"];
  assert.deepEqual(client.profiles, ["tools"]);
  assert.deepEqual(client.environment, {
    RCLONE_CONFIG_ASSETS_TYPE: "s3",
    RCLONE_CONFIG_ASSETS_PROVIDER: "Other",
    RCLONE_CONFIG_ASSETS_ENV_AUTH: "false",
    RCLONE_CONFIG_ASSETS_ACCESS_KEY_ID: exampleCredentials.DEV_S3_ACCESS_KEY,
    RCLONE_CONFIG_ASSETS_SECRET_ACCESS_KEY:
      exampleCredentials.DEV_S3_SECRET_KEY,
    RCLONE_CONFIG_ASSETS_ENDPOINT: "http://rustfs:9000",
    RCLONE_CONFIG_ASSETS_REGION: "us-east-1",
    RCLONE_CONFIG_ASSETS_FORCE_PATH_STYLE: "true",
  });
  assert.deepEqual(client.volumes ?? [], []);
  assert.deepEqual(client.env_file ?? [], []);
});

test("R13: compose config is valid for default and optional profiles", () => {
  assert.deepEqual(Object.keys(config().services).sort(), [
    "postgres",
    "rustfs",
  ]);
  assert.deepEqual(Object.keys(config("test").services).sort(), [
    "postgres",
    "postgres-test",
    "rustfs",
  ]);
  assert.deepEqual(Object.keys(config("tools").services).sort(), [
    "postgres",
    "rustfs",
    "s3-client",
  ]);
  assert.deepEqual(
    Object.keys(config("*").services).sort(),
    Object.keys(imageTags).sort(),
  );
});

test("R14: infrastructure checks are opt-in scripts", () => {
  const { scripts } = JSON.parse(read("package.json"));
  assert.equal(
    scripts["dev:infra:check"],
    "node --test tools/dev/compose-config.test.mjs",
  );
  assert.equal(
    scripts["dev:infra:smoke"],
    "node --test tools/dev/compose-smoke.test.mjs",
  );
  for (const name of ["dev", "lint", "test", "build"]) {
    assert.equal(scripts[name], `turbo run ${name}`);
    for (const hook of [`pre${name}`, `post${name}`]) {
      assert.doesNotMatch(scripts[hook] ?? "", /docker|dev:infra/);
    }
  }
});

test("R15: documentation contains the reproducible local workflow", () => {
  const testProfile =
    "docker compose --profile test up -d --wait postgres-test";
  const testUrl =
    "postgresql://prisma_test:prisma_test@127.0.0.1:55432/flaming_darkness_test";
  const client =
    "docker compose run --rm s3-client mkdir assets:flaming-darkness-assets-dev";
  const stop = "docker compose --profile test --profile tools down";
  const docs = {
    "README.md": [
      "docker compose up -d --wait",
      "docker compose ps",
      "pg_isready",
      "http://127.0.0.1:9000/health",
      s3ConsoleUrl,
      "postgresql://flaming_darkness_dev:flaming_darkness_dev@127.0.0.1:5432/flaming_darkness_dev",
      testProfile,
      testUrl,
      client,
      "pnpm dev:infra:check",
      "pnpm dev:infra:smoke",
      "pnpm --filter bot test:integration",
      "pnpm --filter @flaming-darkness/game-data-importer test:integration",
      "docker compose stop postgres-test",
      "docker compose rm -f postgres-test",
      stop,
    ],
    "AGENTS.md": [
      "docker compose up -d --wait",
      testProfile,
      "pnpm dev:infra:check",
      "pnpm dev:infra:smoke",
      client,
      stop,
      "README.md",
    ],
    "docs/verification.md": [
      "pnpm dev:infra:check",
      "pnpm dev:infra:smoke",
      testProfile,
      testUrl,
      "daemon",
      "README.md",
    ],
    "apps/bot/README.md": [
      testProfile,
      testUrl,
      "docker compose stop postgres-test",
      "docker compose rm -f postgres-test",
    ],
    "tools/game-data-importer/README.md": [
      testProfile,
      testUrl,
      "pnpm --filter @flaming-darkness/game-data-importer test:integration",
    ],
    "tools/asset-importer/README.md": ["http://127.0.0.1:9000", "README.md"],
  };
  for (const [path, snippets] of Object.entries(docs)) {
    const content = read(path);
    for (const snippet of snippets)
      assert.ok(content.includes(snippet), `${path} must document ${snippet}`);
  }
  const rootReadme = read("README.md");
  assert.match(rootReadme, new RegExp(`^${stop}$`, "m"));
  assert.match(rootReadme, /--volumes[^\n]*\b(elimina|borra)\b/i);
});
