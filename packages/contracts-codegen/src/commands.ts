import { mkdtempSync, mkdirSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { diffFiles } from "./check/diff.js";
import { missingExamples, validateExamples, type GeneratedRegistries } from "./check/examples.js";
import { createContext } from "./generators/types.js";
import { clearGenerated, readGenerated, writeFiles } from "./io/files.js";
import { fixHashes } from "./prompts/fix.js";
import { validatePrompts } from "./prompts/validate.js";
import { runPipeline } from "./pipeline.js";

export interface Paths {
  readonly contractsDir: string;
  readonly outDir: string;
  /** Scratch dir for `check`; must sit inside this package so `zod` resolves. */
  readonly scratchRoot: string;
}

export async function build(paths: Paths): Promise<number> {
  const files = await runPipeline(createContext(paths.contractsDir));
  clearGenerated(paths.outDir);
  writeFiles(paths.outDir, files);
  console.log(`contracts:build wrote ${String(files.size)} files to ${paths.outDir}`);
  return 0;
}

/** Rewrites stale `templateHash` lines in contracts/prompts. */
export function hash(paths: Paths): Promise<number> {
  const changed = fixHashes(createContext(paths.contractsDir));
  console.log(changed.length === 0 ? "contracts:hash nothing to update" : `contracts:hash updated ${changed.join(", ")}`);
  return Promise.resolve(0);
}

async function importRegistries(dir: string): Promise<GeneratedRegistries> {
  const load = async (file: string): Promise<Record<string, unknown>> =>
    (await import(pathToFileURL(join(dir, file)).href)) as Record<string, unknown>;
  const [schemas, primitives] = await Promise.all([load("schemas.ts"), load("primitives.ts")]);
  return { SCHEMAS: schemas["SCHEMAS"], PRIMITIVE_PROPS_SCHEMAS: primitives["PRIMITIVE_PROPS_SCHEMAS"] } as GeneratedRegistries;
}

function report(title: string, lines: readonly string[]): void {
  console.error(`\n${title}\n${lines.join("\n")}`);
}

/** Regenerates into a temp dir, diffs against `outDir`, then validates the contract examples. Returns the exit code. */
export async function check(paths: Paths): Promise<number> {
  const ctx = createContext(paths.contractsDir);
  mkdirSync(paths.scratchRoot, { recursive: true });
  const scratch = mkdtempSync(join(paths.scratchRoot, "check-"));
  try {
    const expected = await runPipeline(ctx);
    writeFiles(scratch, expected);
    const drift = diffFiles(expected, readGenerated(paths.outDir));
    const problems = [...validateExamples(ctx, await importRegistries(scratch)), ...validatePrompts(ctx)];
    const warnings = missingExamples(ctx);
    if (warnings.length > 0) report("contracts:check warnings:", warnings.map((w) => `- ${w}`));
    if (drift.length > 0) report(`contracts:check DRIFT in ${resolve(paths.outDir)} — run \`pnpm contracts:build\`:`, drift);
    if (problems.length > 0) report("contracts:check INVALID EXAMPLES:", problems.map((p) => `- ${p}`));
    if (drift.length + problems.length === 0) console.log("contracts:check ok");
    return drift.length + problems.length === 0 ? 0 : 1;
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}
