import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build, check, hash, type Paths } from "./commands.js";

const PACKAGE_DIR = join(dirname(fileURLToPath(import.meta.url)), "..");
const ROOT = join(PACKAGE_DIR, "..", "..");

const PATHS: Paths = {
  contractsDir: join(ROOT, "contracts"),
  outDir: join(ROOT, "packages", "core", "generated"),
  scratchRoot: join(PACKAGE_DIR, ".tmp"),
};

const COMMANDS: Readonly<Record<string, (paths: Paths) => Promise<number>>> = { build, check, hash };

async function main(argv: readonly string[]): Promise<number> {
  const run = COMMANDS[argv[0] ?? ""];
  if (run === undefined) {
    console.error(`usage: cli <${Object.keys(COMMANDS).join("|")}>`);
    return 2;
  }
  return run(PATHS);
}

main(process.argv.slice(2)).then(
  (code) => {
    process.exitCode = code;
  },
  (error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  },
);
