// Bundles apps/api into one ESM file for the release sidecar. Run with `pnpm --filter @aporia/desktop bundle-api`.
//
// Output layout (keep in sync with src-tauri/src/sidecar.rs (launch_target) and tauri.conf.json (bundle.resources)):
//   dist/server/api/main.mjs       the bundled API
//   dist/server/api/node_modules/  packages that stay external: native addon and PDF.js
//   dist/server/api/pglite.*       PGlite WASM and data, loaded relative to the bundle's own URL
//   dist/migrations/               packages/db migrations
// packages/db resolves its migrations with new URL("../../migrations", import.meta.url). The bundle therefore has to
// sit two directories below dist/ for that path to land on dist/migrations.
import { build } from "esbuild";
import { copyFileSync, cpSync, existsSync, mkdirSync, realpathSync, rmSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const desktopRoot = resolve(here, "..");
const repoRoot = resolve(desktopRoot, "..", "..");
const apiRoot = join(repoRoot, "apps", "api");
const dbRoot = join(repoRoot, "packages", "db");
const distRoot = join(desktopRoot, "dist");
const bundleDir = join(distRoot, "server", "api");
const migrationsDir = join(distRoot, "migrations");

// Native addons and packages that load files relative to their own location cannot be inlined into one file.
const EXTERNAL = ["@node-rs/argon2", "pdfjs-dist"];
const PGLITE_ASSETS = ["pglite.wasm", "pglite.data", "initdb.wasm"];
// Extension bundles load from "../<name>.tar.gz" relative to the module, so they sit one level above the bundle.
const PGLITE_EXTENSIONS = ["vector", "citext"];
// Gives bundled CommonJS code and leftover require() calls a require that resolves from the bundle's location.
const BANNER = [
  'import { createRequire as __aporiaCreateRequire } from "node:module";',
  "const require = __aporiaCreateRequire(import.meta.url);",
].join("\n");

/** The real directory of a package apps/api depends on, following pnpm's symlink into the store. */
function installedDir(name) {
  const link = join(apiRoot, "node_modules", ...name.split("/"));
  if (!existsSync(link)) throw new Error(`${name} is not installed for apps/api; run pnpm install`);
  return realpathSync(link);
}

/**
 * Stages an external package with its store siblings, dereferenced. pnpm places a package's dependencies, and its
 * optional platform packages such as @node-rs/argon2-<platform>, as symlinks next to it in the store node_modules.
 */
function stageExternal(name) {
  const dir = installedDir(name);
  const storeModules = name.startsWith("@") ? dirname(dirname(dir)) : dirname(dir);
  if (!storeModules.includes(`${sep}.pnpm${sep}`)) {
    throw new Error(`${name} is not in the pnpm store, so it cannot be staged safely`);
  }
  cpSync(storeModules, join(bundleDir, "node_modules"), { recursive: true, dereference: true });
}

function copyPgliteAssets() {
  const pgliteRoot = realpathSync(join(dbRoot, "node_modules", "@electric-sql", "pglite"));
  for (const asset of PGLITE_ASSETS) {
    copyFileSync(join(pgliteRoot, "dist", asset), join(bundleDir, asset));
  }
  for (const ext of PGLITE_EXTENSIONS) {
    copyFileSync(
      join(pgliteRoot, "dist", `${ext}.tar.gz`),
      join(dirname(bundleDir), `${ext}.tar.gz`),
    );
  }
}

async function bundleApi() {
  await build({
    entryPoints: [join(apiRoot, "src", "main.ts")],
    outfile: join(bundleDir, "main.mjs"),
    bundle: true,
    platform: "node",
    format: "esm",
    target: "node22",
    external: EXTERNAL.flatMap((name) => [name, `${name}/*`]),
    banner: { js: BANNER },
    logLevel: "warning",
  });
}

async function main() {
  rmSync(join(distRoot, "server"), { recursive: true, force: true });
  rmSync(migrationsDir, { recursive: true, force: true });
  mkdirSync(bundleDir, { recursive: true });
  await bundleApi();
  for (const name of EXTERNAL) stageExternal(name);
  copyPgliteAssets();
  cpSync(join(dbRoot, "migrations"), migrationsDir, { recursive: true });
  console.log(`bundle-api: ${join(bundleDir, "main.mjs")}`);
}

main().catch((error) => {
  console.error(`bundle-api: ${error.message}`);
  process.exitCode = 1;
});
