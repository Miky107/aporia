// Packs the Claude Desktop extension into dist/aporia.mcpb: manifest.json, one self-contained server bundle, and the playbooks,
// the library scenes and the widget the server reads at runtime. The server finds those files from the nearest package.json,
// so the stage carries a minimal one. Run `pnpm build:widget` first. The archive is written with the system `zip`.
import { execFileSync } from "node:child_process";
import { cp, mkdir, readdir, rm, stat, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { packageRoot } from "../src/guide/playbooks.js";
import { releaseVersion } from "./release-version.js";
import { PRODUCT_DESCRIPTION, TOOLS } from "./guidance.js";
import { CJS_SHIM } from "./bundle-runtime.js";

const ROOT = packageRoot(fileURLToPath(import.meta.url));
const STAGE = join(ROOT, "dist", "mcpb");
const OUT = join(ROOT, "dist", "aporia.mcpb");

/**
 * zod stays outside the bundle. Bundled with the MCP SDK, zod 4 leaves ZodLazy undefined at module start ("ZodLazy is not
 * a constructor"); loaded as a package it works, and the tsup build already keeps it external.
 */
const EXTERNAL = ["zod", "zod/*", "@resvg/resvg-wasm"];

/**
 * The extension manifest. `manifest_version` 0.3 is the spec's current version (MANIFEST.md in modelcontextprotocol/mcpb,
 * "Current version: 0.3"). 0.4 only adds the experimental uv server type, and Claude Desktop documents no manifest version.
 * `npx @anthropic-ai/mcpb validate` accepts 0.2 to 0.4.
 */
function manifestOf(version: string): object {
  return {
    manifest_version: "0.3",
    name: "aporia",
    display_name: "Aporia",
    version,
    description: PRODUCT_DESCRIPTION,
    author: { name: "Miguel Cárdenas" },
    server: {
      type: "node",
      entry_point: "server/main.js",
      mcp_config: { command: "node", args: ["${__dirname}/server/main.js"] },
    },
    tools: TOOLS.map(([name, description]) => ({ name, description })),
  };
}

/** Copies the installed zod package to node_modules/zod in the stage, where the external import resolves. */
async function copyZod(): Promise<void> {
  const entry = createRequire(join(ROOT, "package.json")).resolve("zod");
  await cp(dirname(entry), join(STAGE, "node_modules", "zod"), {
    recursive: true,
    dereference: true,
  });
}

/** Copies only the top-level library scenes: loadLibrary reads those and nothing below them (pending/ is not a scene). */
async function copyLibrary(): Promise<void> {
  const dir = join(ROOT, "library");
  await mkdir(join(STAGE, "library"), { recursive: true });
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.isFile() && entry.name.endsWith(".json"))
      await cp(join(dir, entry.name), join(STAGE, "library", entry.name));
  }
}

async function main(): Promise<void> {
  const widget = join(ROOT, "dist", "widget");
  await stat(join(widget, "assets")).catch(() => {
    throw new Error("dist/widget is missing: run pnpm build:widget first");
  });
  const version = await releaseVersion(ROOT);

  await rm(STAGE, { recursive: true, force: true });
  await mkdir(join(STAGE, "server"), { recursive: true });
  await build({
    entryPoints: [join(ROOT, "src", "main.ts")],
    bundle: true,
    platform: "node",
    format: "esm",
    target: "node22",
    outfile: join(STAGE, "server", "main.js"),
    banner: { js: CJS_SHIM },
    external: EXTERNAL,
    logLevel: "warning",
  });
  await cp(join(ROOT, "assets", "licenses"), join(STAGE, "licenses"), { recursive: true });
  await copyZod();
  const resvg = createRequire(join(ROOT, "package.json")).resolve("@resvg/resvg-wasm");
  await cp(dirname(resvg), join(STAGE, "node_modules", "@resvg", "resvg-wasm"), {
    recursive: true,
    dereference: true,
  });
  await writeFile(
    join(STAGE, "package.json"),
    `${JSON.stringify({ name: "aporia", version, private: true, type: "module" }, null, 2)}\n`,
  );
  await cp(join(ROOT, "playbooks"), join(STAGE, "playbooks"), { recursive: true });
  await copyLibrary();
  await mkdir(join(STAGE, "dist"), { recursive: true });
  await cp(join(ROOT, "dist", "guidance.json"), join(STAGE, "dist", "guidance.json"));
  await cp(widget, join(STAGE, "dist", "widget"), { recursive: true });
  await writeFile(
    join(STAGE, "manifest.json"),
    `${JSON.stringify(manifestOf(version), null, 2)}\n`,
  );

  // Execute the staged server before publishing archives: syntax checks miss missing dependencies.
  execFileSync(process.execPath, [join(STAGE, "server", "main.js")], {
    input: "",
    timeout: 15_000,
  });

  await rm(OUT, { force: true });
  execFileSync("zip", ["-qrX", OUT, "."], { cwd: STAGE });
  const { size } = await stat(OUT);
  console.log(`mcpb written to ${OUT} (${String(Math.round(size / 1024))} KB)`);
}

main().catch((error: unknown) => {
  console.error(`build-mcpb failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
