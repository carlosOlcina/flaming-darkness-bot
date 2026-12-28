import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";

export const s3HealthUrl = "http://127.0.0.1:9000/health";
export const s3ConsoleUrl = "http://127.0.0.1:9001/rustfs/console/auth/login/";

const readinessAttempts = 15;
const readinessIntervalMs = 1_000;
const readinessTimeoutMs = 5_000;

function postgresHost(service) {
  assert.ok(["postgres", "postgres-test"].includes(service));
  return service;
}

export function postgresQueryArgs(service, validCredentials = true) {
  const host = postgresHost(service);
  const password = validCredentials
    ? '"$POSTGRES_PASSWORD"'
    : '"${POSTGRES_PASSWORD}-invalid-smoke-password"';
  const query = "SELECT current_database(), current_user";
  const command = `PGCONNECT_TIMEOUT=3 PGPASSWORD=${password} psql -w -h ${host} -p 5432 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -A -t -F '|' -c "${query}"`;
  return ["exec", "-T", service, "sh", "-c", command];
}

export async function waitForPostgresReady(service, execute, pause = delay) {
  const host = postgresHost(service);
  const command = `pg_isready -h ${host} -p 5432 -t 2 -U "$POSTGRES_USER" -d "$POSTGRES_DB"`;
  let status;
  for (let attempt = 1; attempt <= readinessAttempts; attempt += 1) {
    const result = execute(
      ["exec", "-T", service, "sh", "-c", command],
      `${service} readiness probe`,
      readinessTimeoutMs,
    );
    status = result.status;
    if (status === 0) return;
    if (
      ![1, 2].includes(status) ||
      /permission denied.*docker API/i.test(result.stderr ?? "")
    ) {
      throw new Error(`${service} readiness probe failed (exit ${status})`);
    }
    if (attempt < readinessAttempts) await pause(readinessIntervalMs);
  }
  throw new Error(
    `${service} is not ready after ${readinessAttempts} probes (last exit ${status})`,
  );
}

async function localHttpResponse(address, request) {
  let url = new URL(address);
  const port = url.port;
  for (let redirects = 0; redirects < 5; redirects += 1) {
    const response = await request(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(10_000),
    });
    if (response.status < 300 || response.status >= 400)
      return { response, url };
    const location = response.headers.get("location");
    await response.body?.cancel();
    assert.ok(
      location,
      `${url} returned HTTP ${response.status} without a redirect location`,
    );
    url = new URL(location, url);
    assert.ok(
      url.protocol === "http:" &&
        ["127.0.0.1", "localhost"].includes(url.hostname) &&
        url.port === port,
      "redirect must stay on the same local service",
    );
  }
  throw new Error(`${address} exceeded the redirect limit`);
}

export async function verifyHttp(address, request = fetch) {
  const { response, url } = await localHttpResponse(address, request);
  await response.body?.cancel();
  assert.ok(
    response.ok,
    `${url} returned HTTP ${response.status}; expected success`,
  );
}

export async function verifyConsole(address, request = fetch) {
  const { response, url } = await localHttpResponse(address, request);
  if (!response.ok) {
    await response.body?.cancel();
    assert.fail(
      `${url} returned HTTP ${response.status}; expected console HTML`,
    );
  }
  const contentType = response.headers.get("content-type") ?? "";
  if (!/^text\/html(?:;|$)/i.test(contentType)) {
    await response.body?.cancel();
    assert.fail(
      `${url} returned HTTP ${response.status} with content type ${contentType || "missing"}; expected console HTML`,
    );
  }
  const document = await response.text();
  assert.ok(
    /<!doctype html|<html[\s>]/i.test(document) && /<script\b/i.test(document),
    `${url} returned HTTP ${response.status} but not a console HTML document`,
  );
}
