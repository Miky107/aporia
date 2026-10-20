import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { GeneratorContext } from "../generators/types.js";
import { computeHash } from "./canonical.js";
import { loadPrompts } from "./load.js";

const HASH_LINE = /^templateHash:.*$/m;
const VERSION_LINE = /^(promptVersion:.*)$/m;

/** Rewrites (or inserts after `promptVersion:`) the `templateHash:` line; returns the new source. */
export function withHash(source: string, hash: string): string {
  const line = `templateHash: "${hash}"`;
  if (HASH_LINE.test(source)) return source.replace(HASH_LINE, line);
  return source.replace(VERSION_LINE, `$1\n${line}`);
}

/** Updates every prompt file whose hash is stale; returns the files changed. */
export function fixHashes(ctx: GeneratorContext): readonly string[] {
  return loadPrompts(ctx).flatMap(({ file, prompt }) => {
    const path = join(ctx.contractsDir, "prompts", file);
    const source = readFileSync(path, "utf8");
    const next = withHash(source, computeHash(prompt));
    if (next === source) return [];
    writeFileSync(path, next);
    return [file];
  });
}
