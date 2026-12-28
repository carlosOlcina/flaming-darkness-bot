import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import {
  mkdtempSync,
  readFileSync,
  rmdirSync,
  unlinkSync,
  writeFileSync,
  existsSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  postgresQueryArgs,
  s3ConsoleUrl,
  s3HealthUrl,
  verifyConsole,
  verifyHttp,
  waitForPostgresReady,
} from "./compose-smoke-support.mjs";

const root = fileURLToPath(new URL("../../", import.meta.url));
const postgresServices = ["postgres", "postgres-test"];
const objectName = "object.bin";

function compose(args, label, timeout = 120_000) {
  const result = spawnSync("docker", ["compose", ...args], {
    cwd: root,
    encoding: "utf8",
    timeout,
  });
  if (result.error) {
    throw new Error(
      `${label}: Docker Compose could not execute (${result.error.code ?? "unknown error"})`,
    );
  }
  return result;
}

function succeeded(result, label) {
  assert.equal(
    result.status,
    0,
    `${label} failed; check the Docker daemon, service status and local credentials`,
  );
  return result.stdout.trim();
}

function postgresQuery(service, validCredentials = true) {
  return compose(
    postgresQueryArgs(service, validCredentials),
    `${service} PostgreSQL query`,
  );
}

async function verifyPostgres(service) {
  await waitForPostgresReady(service, compose);
  const expected = succeeded(
    compose(
      [
        "exec",
        "-T",
        service,
        "sh",
        "-c",
        'printf "%s|%s\\n" "$POSTGRES_DB" "$POSTGRES_USER"',
      ],
      `${service} configured database and user`,
    ),
    `${service} configured database and user`,
  );
  const actual = succeeded(
    postgresQuery(service),
    `${service} authenticated SQL query`,
  );
  assert.ok(
    expected.includes("|") && expected.split("|").every(Boolean),
    `${service} must configure a database and user`,
  );
  assert.ok(
    actual === expected,
    `${service} must return its configured database and user`,
  );
  if (service === "postgres-test") {
    assert.equal(actual, "flaming_darkness_test|prisma_test");
  }
}

function rclone(args, directory) {
  const options = ["run", "--rm", "--no-deps", "-T"];
  if (directory) options.push("--volume", `${directory}:/data`);
  return succeeded(
    compose([...options, "s3-client", ...args], `rclone ${args[0]}`),
    `rclone ${args[0]}`,
  );
}

function listBucket(bucket) {
  const result = rclone(["lsf", bucket]);
  return result ? result.split(/\r?\n/) : [];
}

test("R1: local development services respond", async () => {
  await verifyPostgres("postgres");
  await verifyHttp(s3HealthUrl);
});

test("R8: S3 health responds", async () => {
  await verifyHttp(s3HealthUrl);
});

test("R9: console responds locally", async () => {
  await verifyConsole(s3ConsoleUrl);
});

test("R10: client performs authenticated operations against rustfs", () => {
  const buckets = JSON.parse(rclone(["lsjson", "assets:", "--dirs-only"]));
  assert.ok(Array.isArray(buckets));
  assert.ok(
    buckets.every(
      (bucket) =>
        bucket.IsDir === true &&
        typeof bucket.Name === "string" &&
        bucket.Name.length > 0,
    ),
  );
});

test("R11: round trips an isolated S3 object and removes it", () => {
  const bucket = `assets:smoke-${randomUUID()}`;
  const object = `${bucket}/${objectName}`;
  const directory = mkdtempSync(join(tmpdir(), "flaming-darkness-s3-smoke-"));
  const source = join(directory, "source.bin");
  const download = join(directory, "download.bin");
  const bytes = randomBytes(128);
  let created = false;
  let error;
  const cleanupErrors = [];

  try {
    writeFileSync(source, bytes);
    rclone(["mkdir", bucket]);
    created = true;
    assert.deepEqual(listBucket(bucket), []);
    rclone(["copyto", "/data/source.bin", object], directory);
    assert.deepEqual(listBucket(bucket), [objectName]);
    rclone(["copyto", object, "/data/download.bin"], directory);
    assert.deepEqual(readFileSync(download), bytes);
    rclone(["deletefile", object]);
    assert.deepEqual(listBucket(bucket), []);
    rclone(["rmdir", bucket]);
    created = false;
  } catch (failure) {
    error = failure;
  } finally {
    if (created) {
      try {
        if (listBucket(bucket).includes(objectName))
          rclone(["deletefile", object]);
        rclone(["rmdir", bucket]);
      } catch (failure) {
        cleanupErrors.push(failure);
      }
    }
    try {
      for (const file of [source, download]) {
        if (existsSync(file)) unlinkSync(file);
      }
      rmdirSync(directory);
    } catch (failure) {
      cleanupErrors.push(failure);
    }
  }
  if (cleanupErrors.length > 0) {
    throw new AggregateError(
      error ? [error, ...cleanupErrors] : cleanupErrors,
      "S3 smoke test cleanup failed",
    );
  }
  if (error) throw error;
});

test("R12: both postgres instances accept their configured credentials", async () => {
  for (const service of postgresServices) await verifyPostgres(service);
});

test("R12: postgres rejects invalid credentials", async () => {
  for (const service of postgresServices) {
    await waitForPostgresReady(service, compose);
    const result = postgresQuery(service, false);
    assert.notEqual(
      result.status,
      0,
      `${service} must reject invalid credentials`,
    );
    assert.ok(
      /password authentication failed/i.test(result.stderr),
      `${service} must fail specifically because authentication was rejected`,
    );
  }
});
