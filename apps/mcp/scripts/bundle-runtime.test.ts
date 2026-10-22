import { execFileSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "esbuild";
import { expect, it } from "vitest";
import { CJS_SHIM } from "./bundle-runtime.js";

it("supports require without colliding with a bundled createRequire import", async () => {
  const root = await mkdtemp(join(tmpdir(), "aporia-bundle-runtime-"));
  try {
    const module = join(root, "dependency.cjs");
    const entry = join(root, "main.mjs");
    const output = join(root, "bundle.mjs");
    await writeFile(module, 'module.exports = typeof require("node:fs").readFileSync;');
    await writeFile(
      entry,
      'import { createRequire } from "node:module";\n' +
        'import value from "./dependency.cjs";\n' +
        'console.log(value, typeof createRequire(import.meta.url)("node:path").join);',
    );
    await build({
      entryPoints: [entry],
      bundle: true,
      platform: "node",
      format: "esm",
      outfile: output,
      banner: { js: CJS_SHIM },
    });
    expect(execFileSync(process.execPath, [output], { encoding: "utf8" }).trim()).toBe(
      "function function",
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
