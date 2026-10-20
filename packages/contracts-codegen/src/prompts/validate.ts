import { existsSync } from "node:fs";
import { join } from "node:path";
import type { GeneratorContext } from "../generators/types.js";
import { loadDomainSchemas } from "../schema/domain.js";
import { computeHash } from "./canonical.js";
import { loadPrompts, type LoadedPrompt } from "./load.js";

function baseName(ref: string): string {
  return ref.split("/").pop() ?? ref;
}

function hashProblem({ file, prompt }: LoadedPrompt): readonly string[] {
  const expected = computeHash(prompt);
  return prompt.templateHash === expected
    ? []
    : [`prompts/${file}: templateHash is stale (expected ${expected}); run \`pnpm contracts:hash\``];
}

function refProblems({ file, prompt }: LoadedPrompt, known: ReadonlySet<string>): readonly string[] {
  const refs = [prompt.inputSchema?.$ref, prompt.outputSchema?.$ref].filter((r): r is string => r !== undefined);
  return refs.filter((r) => !known.has(baseName(r))).map((r) => `prompts/${file}: unresolved schema ref ${r}`);
}

function includeProblems({ file, prompt }: LoadedPrompt, ids: ReadonlySet<string>): readonly string[] {
  const includes = Array.isArray(prompt.run?.["includes"]) ? (prompt.run["includes"] as unknown[]) : [];
  return includes
    .filter((inc): inc is string => typeof inc === "string" && !inc.includes("/") && !ids.has(inc))
    .map((inc) => `prompts/${file}: includes unknown prompt "${inc}"`);
}

function suiteProblems({ file, prompt }: LoadedPrompt, ctx: GeneratorContext): readonly string[] {
  const path = join(ctx.contractsDir, "evals", "suites", `${prompt.evalSuite}.yaml`);
  return existsSync(path) ? [] : [`prompts/${file}: evalSuite "${prompt.evalSuite}" has no contracts/evals/suites/${prompt.evalSuite}.yaml`];
}

/** Hash drift, unresolved schema refs / includes, and missing eval suites for every prompt. */
export function validatePrompts(ctx: GeneratorContext): readonly string[] {
  const prompts = loadPrompts(ctx);
  const known = new Set(loadDomainSchemas(ctx).map((s) => s.file));
  const ids = new Set(prompts.map((p) => p.prompt.id));
  return prompts.flatMap((p) => [...hashProblem(p), ...refProblems(p, known), ...includeProblems(p, ids), ...suiteProblems(p, ctx)]);
}
