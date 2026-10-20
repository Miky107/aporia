import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { runPipeline } from "./pipeline.js";
import { REAL_CTX } from "./testing/contexts.js";
import { materialize } from "./testing/materialize.js";

const PACKAGE = join(dirname(fileURLToPath(import.meta.url)), "..");

describe("generated output", () => {
  it("compiles under the root strict tsconfig", async () => {
    const m = materialize(await runPipeline(REAL_CTX));
    try {
      const base = join(PACKAGE, "..", "..", "tsconfig.base.json");
      writeFileSync(join(m.dir, "tsconfig.json"), JSON.stringify({ extends: base, compilerOptions: { noEmit: true, types: [], lib: ["ES2023"] }, include: ["*.ts"] }));
      const tsc = join(PACKAGE, "node_modules", "typescript", "bin", "tsc");
      expect(() => execFileSync(process.execPath, [tsc, "-p", join(m.dir, "tsconfig.json")], { stdio: "pipe" })).not.toThrow();
    } finally {
      m.dispose();
    }
  });
});
