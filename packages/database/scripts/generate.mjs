import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const args = process.argv.slice(2);

function run(modulePath, argumentsToForward = []) {
  const result = spawnSync(
    process.execPath,
    [require.resolve(modulePath), ...argumentsToForward],
    {
      stdio: "inherit",
    },
  );
  if (result.error) {
    throw result.error;
  }
  return result.status ?? 1;
}

process.exitCode = run("prisma/build/index.js", ["generate", ...args]);

if (
  process.exitCode === 0 &&
  !args.some((arg) => arg === "--help" || arg === "-h")
) {
  process.exitCode = run("typescript/bin/tsc");
}
