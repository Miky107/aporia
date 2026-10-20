import type { EvalCase } from "../../cases/schema";
import type { ExecOutcome } from "../../domain/exec";
import { sceneFacets } from "../../graders/scene";
import type { CheckResult } from "../../report/types";

/** Top-level boolean fields of an output: the raw material of rate metrics (for example `needsClarification`). */
export function observedOf(output: unknown): Record<string, boolean> {
  if (typeof output !== "object" || output === null || Array.isArray(output)) {
    return {};
  }
  const booleans = Object.entries(output).filter((entry): entry is [string, boolean] => typeof entry[1] === "boolean");
  return Object.fromEntries(booleans);
}

/** Adds what suites and reports need to a graded result: case identity, expectation keys, observations, meta, facets. */
export function decorate(result: CheckResult, evalCase: EvalCase, outcome: ExecOutcome | undefined): CheckResult {
  const facets = outcome === undefined ? undefined : sceneFacets(outcome.output);
  const hasFacets = facets !== undefined && (facets.primitives.length > 0 || facets.interactions.length > 0);
  return {
    ...result,
    task: evalCase.task,
    tags: evalCase.tags,
    expectKeys: Object.keys(evalCase.expect),
    ...(outcome === undefined ? {} : { observed: observedOf(outcome.output), meta: outcome.meta }),
    ...(hasFacets ? { facets } : {}),
  };
}
