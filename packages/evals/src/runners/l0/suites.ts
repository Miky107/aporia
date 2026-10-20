import { basename } from "node:path";
import type { EvalCase } from "../../cases/schema";
import { checkFromErrors } from "../../report/check-result";
import type { CheckResult } from "../../report/types";
import { coverageShortfalls, selectCases } from "../../suites/select";
import { goldenHash } from "../../suites/golden-hash";
import type { Suite } from "../../suites/schema";
import type { SuiteFile } from "../../suites/load";
import type { PromptFile, PromptRef } from "./prompts";

export interface SuiteInputs {
  readonly suites: readonly SuiteFile[];
  readonly cases: readonly EvalCase[];
  readonly prompts: readonly PromptFile[];
}

export interface SuiteChecks {
  readonly results: CheckResult[];
  readonly notes: string[];
}

/**
 * Suite governance (R-09): suites parse, select at least `minCases` cases (an empty run fails),
 * every prompt's `evalSuite` exists with a matching `promptVersion` pin, and no case is orphaned.
 */
export function checkSuites(inputs: SuiteInputs): SuiteChecks {
  const valid = inputs.suites.filter((entry): entry is Extract<SuiteFile, { suite: Suite }> => "suite" in entry);
  const selections = valid.map((entry) => ({ suite: entry.suite, selected: selectCases(entry.suite, inputs.cases) }));
  const byId = new Map(valid.map((entry) => [entry.suite.id, entry.suite]));
  return {
    results: [
      ...inputs.suites.filter((entry) => "error" in entry).map((entry) => checkFromErrors(`suite:${entry.name}`, [entry.error])),
      ...selections.map(({ suite, selected }) => checkSelection(suite, selected.length)),
      ...inputs.prompts.flatMap((file) => checkPrompt(file, byId)),
      ...orphanResults(inputs.cases, selections.flatMap(({ selected }) => selected)),
    ],
    notes: selections.flatMap(({ suite, selected }) => [
      `goldenHash ${suite.id}: ${goldenHash(selected)} (${String(selected.length)} cases)`,
      ...coverageShortfalls(suite, selected).map((shortfall) => `coverage: ${shortfall}`),
    ]),
  };
}

function checkSelection(suite: Suite, count: number): CheckResult {
  const errors = count >= suite.minCases ? [] : [`selects ${String(count)} cases, minCases is ${String(suite.minCases)}`];
  return checkFromErrors(`suite:${suite.id}`, errors);
}

function checkPrompt(file: PromptFile, suites: ReadonlyMap<string, Suite>): CheckResult[] {
  if (!file.ok) {
    return [checkFromErrors(`prompt:${basename(file.file)}`, [`unreadable prompt: ${file.error}`])];
  }
  const { prompt } = file;
  return prompt.evalSuite === undefined ? [] : [checkFromErrors(`prompt-suite:${prompt.id}`, promptErrors(prompt, suites))];
}

function promptErrors(prompt: PromptRef, suites: ReadonlyMap<string, Suite>): string[] {
  const suite = suites.get(prompt.evalSuite ?? "");
  if (suite === undefined) {
    return [`evalSuite "${prompt.evalSuite ?? ""}" has no valid contracts/evals/suites/${prompt.evalSuite ?? ""}.yaml`];
  }
  const pinned = suite.pins.promptVersion;
  return pinned === undefined || pinned === prompt.promptVersion
    ? []
    : [`suite ${suite.id} pins promptVersion ${String(pinned)} but the prompt is at ${String(prompt.promptVersion ?? "none")}`];
}

function orphanResults(cases: readonly EvalCase[], selected: readonly EvalCase[]): CheckResult[] {
  const covered = new Set(selected.map((evalCase) => evalCase.id));
  return cases
    .filter((evalCase) => !covered.has(evalCase.id))
    .map((evalCase) => checkFromErrors(`case-orphan:${evalCase.id}`, [`no suite selects task ${evalCase.task} with these tags`]));
}
