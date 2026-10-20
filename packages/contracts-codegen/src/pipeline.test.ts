import { describe, expect, it } from "vitest";
import { sha256 } from "./io/hash.js";
import { GENERATORS, runPipeline } from "./pipeline.js";
import { FIXTURE_CTX, REAL_CTX } from "./testing/contexts.js";

describe("runPipeline", () => {
  it("emits one file per generator plus index and README, with header and a matching hash", async () => {
    const files = await runPipeline(REAL_CTX);
    expect([...files.keys()]).toEqual([...GENERATORS.map((g) => g.file), "index.ts", "README.md"].sort());
    for (const [name, content] of files) {
      if (!name.endsWith(".ts")) continue;
      const [banner, hashLine, blank, ...rest] = content.split("\n");
      expect(banner).toMatch(/^\/\/ GENERATED — do not edit/);
      expect(blank).toBe("");
      expect(hashLine).toBe(`// content-sha256: ${sha256(rest.join("\n"))}`);
    }
    expect(files.get("index.ts")).toContain('export * from "./schemas.js";');
  });

  it("is deterministic", async () => {
    expect([...(await runPipeline(REAL_CTX))]).toEqual([...(await runPipeline(REAL_CTX))]);
    expect([...(await runPipeline(FIXTURE_CTX))]).toEqual([...(await runPipeline(FIXTURE_CTX))]);
  });

  it("runs only the generators it is given", async () => {
    const files = await runPipeline(FIXTURE_CTX, [{ file: "x.ts", generate: () => "export const x = 1;\n" }]);
    expect([...files.keys()]).toEqual(["README.md", "index.ts", "x.ts"]);
  });
});
