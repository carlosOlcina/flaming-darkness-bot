// @vitest-environment node

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const workspaceRoot = new URL("../../../", import.meta.url);

function readWorkspaceFile(path: string): string {
  return readFileSync(new URL(path, workspaceRoot), "utf8");
}

function readWorkspaceJson(path: string): unknown {
  return JSON.parse(readWorkspaceFile(path));
}

describe("Workspace testing infrastructure", () => {
  it("R2: runs TypeScript tests with Node APIs and no DOM", () => {
    expect("document" in globalThis).toBe(false);
    expect(readWorkspaceJson("apps/web/package.json")).toMatchObject({
      name: "web",
    });
  });

  it("R3: delegates root unit tests to the bot and web packages through Turbo", () => {
    expect(readWorkspaceJson("package.json")).toMatchObject({
      scripts: { test: "turbo run test" },
    });
    expect(readWorkspaceJson("turbo.json")).toHaveProperty("tasks.test");

    for (const app of ["bot", "web"]) {
      expect(readWorkspaceJson(`apps/${app}/package.json`)).toMatchObject({
        name: app,
        scripts: {
          test:
            app === "bot"
              ? "pnpm database:prepare && vitest run"
              : "vitest run",
        },
      });
    }
  });

  it("R4: keeps the bot unit and E2E discovery patterns separate", () => {
    expect(readWorkspaceJson("apps/bot/package.json")).toMatchObject({
      scripts: {
        "test:e2e":
          "pnpm database:prepare && vitest run --config ./vitest.config.e2e.ts",
      },
    });

    const unitConfig = readWorkspaceFile("apps/bot/vitest.config.ts");
    const e2eConfig = readWorkspaceFile("apps/bot/vitest.config.e2e.ts");

    expect(unitConfig).toMatch(
      /include:\s*\[\s*['"]\*\*\/\*\.spec\.ts['"]\s*,?\s*\]/,
    );
    expect(e2eConfig).toMatch(
      /include:\s*\[\s*['"]\*\*\/\*\.e2e-spec\.ts['"]\s*,?\s*\]/,
    );
  });

  it("R7: documents the commands for the root, web and bot E2E suites", () => {
    const verification = readWorkspaceFile("docs/verification.md");

    expect(verification).toContain("`pnpm test`");
    expect(verification).toContain("`pnpm --filter web test`");
    expect(verification).toContain("`pnpm --filter bot test:e2e`");
  });

  it("R8: documents success, edge cases, isolation and SDD traceability", () => {
    const verification = readWorkspaceFile("docs/verification.md");

    expect(verification).toContain("caso de éxito");
    expect(verification).toContain("caso de error o caso límite");
    expect(verification).toContain("sin credenciales reales de Discord");
    expect(verification).toMatch(
      /Cada requisito `R<n>`[^\n]*al menos una prueba automatizada concreta/,
    );
  });
});
