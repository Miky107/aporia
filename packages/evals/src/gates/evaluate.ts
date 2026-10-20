import type { Aggregate } from "../aggregate/aggregate";
import type { Suite } from "../suites/schema";
import { describeBound, satisfies, toBound } from "./bound";
import { measure, specFor } from "./metrics";
import type { Bound, GateCheck, GateOutcome } from "./types";

const COUNT_BOUND: Bound = { op: ">=", value: 1, tolerance: 0 };

/** Evaluates one suite against what its selected cases measured. An empty or unmeasurable suite fails. */
export function evaluateSuite(suite: Suite, aggregate: Aggregate): GateOutcome {
  const checks = [
    casesCheck(suite, aggregate),
    ...Object.entries(suite.threshold).map(([metric, spec]) => thresholdCheck(metric, toBound(metric, spec), aggregate)),
    ...suite.requiredGraders.map((grader) => requiredCheck(grader, aggregate)),
  ];
  return { suiteId: suite.id, pass: checks.every((check) => check.pass), cases: aggregate.n, checks };
}

function casesCheck(suite: Suite, aggregate: Aggregate): GateCheck {
  const bound: Bound = { ...COUNT_BOUND, value: Math.max(1, suite.minCases) };
  const pass = aggregate.n >= bound.value;
  return { metric: "cases", bound, actual: aggregate.n, pass, reason: pass ? "ok" : `ran ${String(aggregate.n)} cases, need ${String(bound.value)}` };
}

function thresholdCheck(metric: string, bound: Bound, aggregate: Aggregate): GateCheck {
  const spec = specFor(metric);
  if (spec === undefined) {
    return { metric, bound, actual: undefined, pass: false, reason: `unknown metric ${metric}` };
  }
  const actual = measure(spec, aggregate);
  if (actual === undefined) {
    return { metric, bound, actual, pass: false, reason: "no case measured this metric" };
  }
  const pass = satisfies(actual, bound);
  return { metric, bound, actual, pass, reason: pass ? "ok" : `${format(actual)} is not ${describeBound(bound)}` };
}

function requiredCheck(grader: string, aggregate: Aggregate): GateCheck {
  const tally = aggregate.graders.get(grader);
  const ran = tally === undefined ? 0 : tally.pass + tally.fail;
  const pass = ran > 0;
  return { metric: `required:${grader}`, bound: COUNT_BOUND, actual: ran, pass, reason: pass ? "ok" : `required grader ${grader} never ran` };
}

function format(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(4);
}
