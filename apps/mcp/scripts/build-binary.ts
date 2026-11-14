// Compiles the server into one executable per platform with `bun build --compile` (src/compiled.ts is the entry), gzips
// each for the GitHub release and writes dist/bin/SHA256SUMS with both the executables and the archives: the release
// carries the archives, the plugin launcher checks the archive it downloads and the executable it runs. Run `pnpm mcpb`
// first; bun must be on PATH (CI: oven-sh/setup-bun). APORIA_PLATFORMS=linux-x64,... limits the targets.
import { execFileSync } from "node:child_process";
import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { packageRoot } from "../src/guide/playbooks.js";
import {
  binaryName,
  compileArgs,
  selectTargets,
  sha256,
  sumsText,
  type Target,
} from "./binary-targets.js";
import { releaseVersion } from "./release-version.js";

const ROOT = packageRoot(fileURLToPath(import.meta.url));
const STAGE = join(ROOT, "dist", "mcpb");
export const BIN_DIR = join(ROOT, "dist", "bin");
const ENTRY = join(ROOT, "src", "compiled.ts");

/** Compiles one target and returns its executable and archive with their hashes. */
async function compile(version: string, target: Target): Promise<[string, string][]> {
  const name = binaryName(version, target);
  const outfile = join(BIN_DIR, name);
  execFileSync("bun", compileArgs(ENTRY, target, outfile), { cwd: STAGE, stdio: "inherit" });
  const bytes = await readFile(outfile);
  const archive = gzipSync(bytes, { level: 9 });
  await writeFile(`${outfile}.gz`, archive);
  console.log(
    `${name}: ${String(Math.round(bytes.length / 2 ** 20))} MB, gzip ${String(Math.round(archive.length / 2 ** 20))} MB`,
  );
  return [
    [name, sha256(bytes)],
    [`${name}.gz`, sha256(archive)],
  ];
}

async function main(): Promise<void> {
  await stat(join(STAGE, "server", "main.js")).catch(() => {
    throw new Error(`${STAGE} is missing: run pnpm mcpb first`);
  });
  const version = await releaseVersion(ROOT);
  await rm(BIN_DIR, { recursive: true, force: true });
  await mkdir(BIN_DIR, { recursive: true });
  const sums = new Map<string, string>();
  for (const target of selectTargets(process.env["APORIA_PLATFORMS"]))
    for (const [name, hash] of await compile(version, target)) sums.set(name, hash);
  await writeFile(join(BIN_DIR, "SHA256SUMS"), sumsText(sums));
  console.log(`executables written to ${BIN_DIR}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((error: unknown) => {
    console.error(`build-binary failed: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  });
}
