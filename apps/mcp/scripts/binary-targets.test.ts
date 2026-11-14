import { describe, expect, it } from "vitest";
import {
  binaryName,
  compileArgs,
  selectTargets,
  sha256,
  sumsText,
  TARGETS,
} from "./binary-targets.js";

describe("single-file executables", () => {
  it("publishes the four platforms the launcher recognizes", () => {
    expect(TARGETS.map((t) => t.platform)).toEqual([
      "darwin-arm64",
      "darwin-x64",
      "linux-x64",
      "linux-arm64",
    ]);
    for (const target of TARGETS) expect(target.bun).toBe(`bun-${target.platform}`);
  });

  it("names each executable after the version and the platform", () => {
    expect(binaryName("0.1.31", { platform: "linux-x64", bun: "bun-linux-x64" })).toBe(
      "aporia-v0.1.31-linux-x64",
    );
  });

  it("selects platforms by name and rejects unknown ones", () => {
    expect(selectTargets(undefined)).toBe(TARGETS);
    expect(selectTargets(" linux-x64 , darwin-arm64 ").map((t) => t.platform)).toEqual([
      "linux-x64",
      "darwin-arm64",
    ]);
    expect(() => selectTargets("windows-x64")).toThrow(/unknown platform windows-x64/);
  });

  it("compiles without minifying and embeds the runtime files relative to the stage", () => {
    const [target] = TARGETS;
    if (!target) throw new Error("no targets");
    const args = compileArgs("/src/compiled.ts", target, "/out/aporia");
    expect(args).toEqual([
      "build",
      "--compile",
      "--target=bun-darwin-arm64",
      "/src/compiled.ts",
      ...["package.json", "playbooks", "library", "dist"].flatMap((path) => ["--asset", path]),
      "--outfile",
      "/out/aporia",
    ]);
    expect(args.some((arg) => arg.startsWith("--minify"))).toBe(false);
  });

  it("writes sums in sha256sum format, sorted by name", () => {
    const hash = sha256(new TextEncoder().encode("abc"));
    expect(hash).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    expect(
      sumsText(
        new Map([
          ["b.gz", "2"],
          ["a", "1"],
        ]),
      ),
    ).toBe("1  a\n2  b.gz\n");
  });
});
