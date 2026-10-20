import { existsSync } from "node:fs";
import { join } from "node:path";
import { createContext } from "@aporia/contracts-codegen/src/generators/types";
import { validatePrompts } from "@aporia/contracts-codegen/src/prompts/validate";
import { checkFromErrors } from "../../report/check-result";
import type { CheckResult } from "../../report/types";

const PROMPT_FILE = /^prompts\/([^:]+):/;

/** Groups the codegen validator's problems by prompt file; no problems yields one passing result. */
export function groupPromptProblems(problems: readonly string[]): CheckResult[] {
  if (problems.length === 0) {
    return [checkFromErrors("prompts:validate", [])];
  }
  const byFile = new Map<string, string[]>();
  for (const problem of problems) {
    const file = PROMPT_FILE.exec(problem)?.[1] ?? "prompts";
    byFile.set(file, [...(byFile.get(file) ?? []), problem]);
  }
  return [...byFile].map(([file, list]) => ({ ...checkFromErrors(`prompts:${file}`, list), ruleIds: ["prompt.validate"] }));
}

/**
 * Every prompt goes through the codegen validator (hash drift, unresolved refs and includes, missing eval suites).
 * A contracts folder without `prompts/` has nothing to validate and passes vacuously.
 */
export function checkPromptsWithCodegen(contractsDir: string): CheckResult[] {
  if (!existsSync(join(contractsDir, "prompts"))) {
    return groupPromptProblems([]);
  }
  try {
    return groupPromptProblems(validatePrompts(createContext(contractsDir)));
  } catch (error) {
    return [{ ...checkFromErrors("prompts:validate", [`validator failed: ${error instanceof Error ? error.message : String(error)}`]), ruleIds: ["prompt.validate"] }];
  }
}
