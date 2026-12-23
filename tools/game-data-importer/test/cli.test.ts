import { describe, expect, it } from "vitest";
import { run } from "../src/cli.js";

describe("game-data-importer CLI", () => {
  it("shows help for default and explicit help arguments", () => {
    expect(run([])).toEqual(run(["--help"]));
    expect(run(["--help"])).toEqual({
      message: expect.stringContaining("static Albion game data"),
      exitCode: 0,
    });
  });
  it("rejects unsupported arguments", () => {
    expect(run(["import"])).toEqual({
      message: "Unsupported arguments. Use --help.",
      exitCode: 1,
    });
  });
});
