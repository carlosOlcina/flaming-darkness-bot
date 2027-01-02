// @vitest-environment node

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = new URL("../../../", import.meta.url);
const require = createRequire(import.meta.url);
const scope = "@flaming-darkness/";
const database = scope + "database";
const albionSdk = scope + "albion-sdk";
const importer = scope + "game-data-importer";
const contracts = scope + "contracts";
const shared = ["albion-sdk", "database", "contracts", "image-renderer"];
const tools = ["asset-importer", "game-data-importer"];

function read(path: string): string {
  return readFileSync(new URL(path, root), "utf8");
}

function manifest(path: string): unknown {
  return JSON.parse(read(path + "/package.json"));
}

interface Task {
  taskId: string;
  command: string;
  dependencies: string[];
}

function plan(task: string): Task[] {
  const output = execFileSync(
    process.execPath,
    [require.resolve("turbo"), "run", task, "--dry=json"],
    {
      cwd: fileURLToPath(root),
      encoding: "utf8",
      timeout: 30_000,
    },
  );
  return (JSON.parse(output) as { tasks: Task[] }).tasks;
}

describe("Monorepo structure", () => {
  it("R1: records all directories and reserves the market ESM entry", () => {
    const paths = [
      "apps/bot/package.json",
      "apps/web/package.json",
      ...shared.map((name) => "packages/" + name + "/src/index.ts"),
      ...tools.map((name) => "tools/" + name + "/package.json"),
      ...["game-info", "market", "game-data", "render"].map(
        (name) => "packages/albion-sdk/src/" + name + "/index.ts",
      ),
      ".github/workflows/.gitkeep",
    ];
    for (const path of paths)
      expect(existsSync(new URL(path, root)), path).toBe(true);
    expect(read("packages/albion-sdk/src/market/index.ts").trim()).toBe(
      "export {};",
    );
  });

  it("R2: enumerates private packages in pnpm and declares the workspace dependency", () => {
    const pnpm = process.env.npm_execpath;
    if (!pnpm) throw new Error("Tests require pnpm");
    const isScript = /\.[cm]?js$/i.test(pnpm);
    const output = execFileSync(
      isScript ? process.execPath : pnpm,
      [...(isScript ? [pnpm] : []), "-r", "list", "--depth", "-1", "--json"],
      {
        cwd: fileURLToPath(root),
        encoding: "utf8",
        timeout: 30_000,
      },
    );
    const names = (JSON.parse(output) as { name: string }[]).map(
      (entry) => entry.name,
    );
    expect(names).toEqual(
      expect.arrayContaining([
        "bot",
        "web",
        ...[...shared, ...tools].map((name) => scope + name),
      ]),
    );
    const directories = [
      "apps/bot",
      "apps/web",
      ...shared.map((name) => "packages/" + name),
      ...tools.map((name) => "tools/" + name),
    ];
    for (const directory of directories) {
      expect(manifest(directory)).toMatchObject({ private: true });
    }
    expect(new Set(names).size).toBe(names.length);
    expect(manifest("apps/bot")).toMatchObject({
      dependencies: { [database]: "workspace:*", [contracts]: "workspace:*" },
    });
  });

  it("R3: builds four shared ESM packages with TypeScript declarations", () => {
    const tasks = plan("build");
    for (const name of shared) {
      expect(
        tasks.find((task) => task.taskId === scope + name + "#build")?.command,
      ).toBe(name === "database" ? "pnpm prisma:generate" : "tsc");
      expect(manifest("packages/" + name)).toMatchObject({
        type: "module",
        exports: {
          ".": { types: "./dist/index.d.ts", import: "./dist/index.js" },
        },
      });
      expect(
        JSON.parse(read("packages/" + name + "/tsconfig.json")),
      ).toMatchObject({
        compilerOptions: {
          declaration: true,
          module: "NodeNext",
          strict: true,
          outDir: "dist",
        },
      });
    }
  }, 30_000);

  it("R4/R15/R19: orders database before bot and excludes Cargo from general tasks", () => {
    for (const taskName of ["build", "lint", "test", "dev"]) {
      const tasks = plan(taskName);
      const bot = tasks.find((task) => task.taskId === "bot#" + taskName);
      expect(bot?.dependencies).toContain(database + "#build");
      expect(bot?.dependencies).toContain(contracts + "#build");
      if (taskName !== "dev") {
        const importTask = tasks.find(
          (task) => task.taskId === importer + "#" + taskName,
        );
        expect(importTask?.dependencies).toEqual(
          expect.arrayContaining([database + "#build", albionSdk + "#build"]),
        );
      }
      expect(tasks.some((task) => task.taskId === "web#" + taskName)).toBe(
        true,
      );
      expect(tasks.some((task) => task.command?.includes("cargo"))).toBe(false);
    }
  }, 120_000);

  it("R14/R16: provides the Rust and TypeScript CLI scaffolds", () => {
    expect(read("tools/asset-importer/Cargo.toml")).toContain(
      'name = "asset-importer"',
    );
    expect(read("tools/asset-importer/src/main.rs")).toContain("fn main()");
    expect(manifest("tools/asset-importer")).toMatchObject({
      scripts: {
        "cargo:build": "cargo build --locked",
        "cargo:test": "cargo test --locked",
        "cargo:run": "cargo run --locked --",
      },
    });
    expect(manifest("tools/game-data-importer")).toMatchObject({
      type: "module",
      scripts: { build: "tsc", start: "node dist/index.js" },
    });
    expect(read("tools/game-data-importer/src/index.ts")).toContain(
      "process.exitCode",
    );
    expect(
      plan("build").find(
        (task) => task.taskId === scope + "game-data-importer#build",
      )?.command,
    ).toBe("tsc");
  });

  it("R17/R20: declares Zod and Sharp as runtime dependencies", () => {
    expect(manifest("packages/contracts")).toMatchObject({
      type: "module",
      dependencies: { zod: expect.any(String) },
    });
    expect(manifest("packages/image-renderer")).toMatchObject({
      type: "module",
      dependencies: { sharp: expect.any(String) },
    });
    expect(read("pnpm-workspace.yaml")).toMatch(/^\s+sharp: true$/m);
    expect(
      plan("test").find((task) => task.taskId === scope + "image-renderer#test")
        ?.command,
    ).toBe("vitest run");
  }, 30_000);

  it("R18: documents responsibilities, workspace paths and commands", () => {
    const architecture = read("docs/architecture.md");
    for (const name of shared) {
      expect(architecture).toContain(name);
      expect(read("packages/" + name + "/README.md")).toContain(scope + name);
    }
    for (const name of tools) {
      expect(architecture).toContain(name);
      expect(read("tools/" + name + "/README.md")).toContain(scope + name);
    }
    expect(architecture).toContain("fuera del MVP");
    expect(read("packages/albion-sdk/README.md")).toContain("fuera del MVP");
    expect(read("docs/verification.md")).toContain("packages/database");
  });
});
