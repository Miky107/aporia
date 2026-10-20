import { createAggregator, type Aggregator } from "../../aggregate/aggregate";
import type { EvalCase } from "../../cases/schema";
import { evaluateSuite } from "../../gates";
import type { GateCheck, GateOutcome } from "../../gates/types";
import type { CheckResult } from "../../report/types";
import type { Suite } from "../../suites/schema";
import { belongsToSuite, coverageShortfalls } from "../../suites/select";

/** One aggregator per gated suite, fed as results stream in. */
export interface SuiteLedger {
  add(evalCase: EvalCase, result: CheckResult): void;
  outcomes(): GateOutcome[];
}

const COVERAGE_BOUND = { op: ">=", value: 1, tolerance: 0 } as const;

const coverageCheck = (reason: string): GateCheck => ({ metric: "coverage", bound: COVERAGE_BOUND, actual: 0, pass: false, reason });

function outcomeOf(suite: Suite, aggregator: Aggregator, selected: readonly EvalCase[]): GateOutcome {
  const base = evaluateSuite(suite, aggregator.view);
  const shortfalls = coverageShortfalls(suite, selected).map(coverageCheck);
  return shortfalls.length === 0 ? base : { ...base, pass: false, checks: [...base.checks, ...shortfalls] };
}

export function createSuiteLedger(suites: readonly Suite[]): SuiteLedger {
  const slots = suites.map((suite) => ({ suite, aggregator: createAggregator(), selected: [] as EvalCase[] }));
  return {
    add(evalCase, result) {
      for (const slot of slots.filter((s) => belongsToSuite(s.suite, evalCase))) {
        slot.aggregator.add(result);
        slot.selected.push(evalCase);
      }
    },
    outcomes: () => slots.map((slot) => outcomeOf(slot.suite, slot.aggregator, slot.selected)),
  };
}
